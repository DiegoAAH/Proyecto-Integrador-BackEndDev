/**
 * Integración del módulo de pedidos (responsable: Diego Alvarez).
 * Checkout, máquina de estados, repartidor, incidencias, historial y notificaciones por socket.
 */
import { crearApp, esperarEvento } from './utils/app';

describe('Pedidos (integración)', () => {
  let api;
  let vendedor;
  let tienda;
  let concha;
  let cafe;
  let cliente;
  let repartidor;

  beforeAll(async () => {
    api = await crearApp();
    ({ vendedor, tienda, concha, cafe } = await api.tiendaConProductos());
    cliente = await api.usuario('cliente', 'Cliente Prueba');
    repartidor = await api.usuario('repartidor', 'Repartidor Prueba');
  });

  afterAll(() => api.cerrar());

  const nuevoPedido = (items = [{ productoId: concha.id, cantidad: 2 }]) =>
    api
      .como(cliente)
      .post('/api/pedidos')
      .send({ tiendaId: tienda.id, items, direccionEntrega: 'Av. Siempre Viva 742, Guadalajara' });

  const mover = (usuario, id, estado) => api.como(usuario).patch(`/api/pedidos/${id}/estado`).send({ estado });

  describe('checkout', () => {
    test('calcula el total en centavos y junta productos repetidos', async () => {
      const res = await nuevoPedido([
        { productoId: concha.id, cantidad: 2 },
        { productoId: cafe.id, cantidad: 1 },
        { productoId: concha.id, cantidad: 1 },
      ]).expect(201);

      expect(res.body.estado).toBe('creado');
      expect(res.body.total).toBe(87.6); // 3 × 18.50 + 32.10
      expect(res.body.detalles).toHaveLength(2);
      const detalleConcha = res.body.detalles.find((d) => d.productoId === concha.id);
      expect(detalleConcha).toMatchObject({ cantidad: 3, precioUnitario: 18.5, subtotal: 55.5, nombreProducto: 'Concha' });
    });

    test('guarda una copia del precio: editar el producto no cambia el pedido', async () => {
      const pedido = (await nuevoPedido().expect(201)).body;
      await api.como(vendedor).patch(`/api/productos/${concha.id}`).send({ precio: 25 }).expect(200);
      const res = await api.como(cliente).get(`/api/pedidos/${pedido.id}`).expect(200);
      expect(res.body.detalles[0].precioUnitario).toBe(18.5);
      await api.como(vendedor).patch(`/api/productos/${concha.id}`).send({ precio: 18.5 }).expect(200);
    });

    test('rechaza productos de otra tienda, sin productos o sin dirección', async () => {
      const otra = await api.tiendaConProductos();
      const res = await nuevoPedido([{ productoId: otra.concha.id, cantidad: 1 }]).expect(400);
      expect(res.body.message).toMatch(/no pertenece/);

      await nuevoPedido([]).expect(400);
      await api
        .como(cliente)
        .post('/api/pedidos')
        .send({ tiendaId: tienda.id, items: [{ productoId: concha.id, cantidad: 1 }] })
        .expect(400);
    });

    test('rechaza productos dados de baja', async () => {
      const temporal = (
        await api.como(vendedor).post(`/api/tiendas/${tienda.id}/productos`).send({ nombre: 'Temporada', precio: 10 })
      ).body;
      await api.como(vendedor).delete(`/api/productos/${temporal.id}`).expect(200);
      const res = await nuevoPedido([{ productoId: temporal.id, cantidad: 1 }]).expect(400);
      expect(res.body.message).toMatch(/ya no está disponible/);
    });

    test('solo un cliente puede hacer checkout', async () => {
      await api
        .como(vendedor)
        .post('/api/pedidos')
        .send({ tiendaId: tienda.id, items: [{ productoId: concha.id, cantidad: 1 }], direccionEntrega: 'x' })
        .expect(403);
    });
  });

  // ---- Casos de prueba de la entrega (feature: cambio de estado del pedido) ----
  describe('máquina de estados: casos QA', () => {
    test('CP-01 Happy path: de creado a entregado, con historial y notificaciones en tiempo real', async () => {
      const socketCliente = await api.socket(cliente);
      const socketVendedor = await api.socket(vendedor);

      const avisoVendedor = esperarEvento(socketVendedor, 'pedido.creado');
      const pedido = (await nuevoPedido().expect(201)).body;
      expect((await avisoVendedor).pedidoId).toBe(pedido.id);

      await mover(vendedor, pedido.id, 'confirmado').expect(200);
      await mover(vendedor, pedido.id, 'en_preparacion').expect(200);

      const avisoAsignado = (async () => {
        const socketRepartidor = await api.socket(repartidor);
        return esperarEvento(socketRepartidor, 'pedido.asignado');
      })();
      await new Promise((r) => setTimeout(r, 150));
      await api
        .como(vendedor)
        .patch(`/api/pedidos/${pedido.id}/repartidor`)
        .send({ repartidorId: repartidor.id })
        .expect(200);
      expect((await avisoAsignado).pedidoId).toBe(pedido.id);

      await mover(vendedor, pedido.id, 'listo').expect(200);
      await mover(repartidor, pedido.id, 'en_camino').expect(200);

      const avisoEntregado = esperarEvento(socketCliente, 'pedido.estado_cambiado');
      const final = await mover(repartidor, pedido.id, 'entregado').expect(200);
      expect(final.body.estado).toBe('entregado');
      expect(final.body.transicionesDisponibles).toEqual([]);
      expect(await avisoEntregado).toMatchObject({ pedidoId: pedido.id, estadoAnterior: 'en_camino', estadoNuevo: 'entregado' });

      const historial = (await api.como(cliente).get(`/api/pedidos/${pedido.id}/eventos`).expect(200)).body;
      expect(historial.map((e) => e.estadoNuevo ?? e.tipo)).toEqual([
        'creado',
        'confirmado',
        'en_preparacion',
        'asignado',
        'listo',
        'en_camino',
        'entregado',
      ]);
    });

    test('CP-02 Error: transición fuera de la tabla (de creado a entregado) responde 400', async () => {
      const pedido = (await nuevoPedido().expect(201)).body;
      const res = await mover(vendedor, pedido.id, 'entregado').expect(400);
      expect(res.body.message).toBe('Transición inválida de creado a entregado');
    });

    test('CP-03 Error: rol sin permiso responde 403 (cliente confirma, vendedor ajeno, repartidor no asignado)', async () => {
      const pedido = (await nuevoPedido().expect(201)).body;
      await mover(cliente, pedido.id, 'confirmado').expect(403);

      const ajeno = await api.usuario('vendedor', 'Otro vendedor');
      await mover(ajeno, pedido.id, 'confirmado').expect(403);

      const otroRepartidor = await api.usuario('repartidor');
      await mover(otroRepartidor, pedido.id, 'en_camino').expect(403);

      const sigue = await api.como(cliente).get(`/api/pedidos/${pedido.id}`).expect(200);
      expect(sigue.body.estado).toBe('creado');
    });

    test('CP-04 Edge: un pedido cerrado no admite más cambios ni cancelación', async () => {
      const pedido = (await nuevoPedido().expect(201)).body;
      await mover(cliente, pedido.id, 'cancelado').expect(200);
      await mover(cliente, pedido.id, 'cancelado').expect(400);
      await mover(vendedor, pedido.id, 'confirmado').expect(400);
      await api.como(api.admin).patch(`/api/pedidos/${pedido.id}/estado`).send({ estado: 'cancelado' }).expect(400);
    });

    test('CP-05 Edge: dos confirmaciones simultáneas solo aplican una vez', async () => {
      const pedido = (await nuevoPedido().expect(201)).body;
      const respuestas = await Promise.all([
        mover(vendedor, pedido.id, 'confirmado'),
        mover(vendedor, pedido.id, 'confirmado'),
      ]);
      const codigos = respuestas.map((r) => r.status).sort();
      expect(codigos[0]).toBe(200);
      expect([400, 409]).toContain(codigos[1]);

      const historial = (await api.como(vendedor).get(`/api/pedidos/${pedido.id}/eventos`)).body;
      expect(historial.filter((e) => e.estadoNuevo === 'confirmado')).toHaveLength(1);
    });
  });

  describe('repartidor', () => {
    test('no se puede marcar en camino sin repartidor ni asignar a quien no es repartidor', async () => {
      const pedido = (await nuevoPedido().expect(201)).body;
      await api
        .como(vendedor)
        .patch(`/api/pedidos/${pedido.id}/repartidor`)
        .send({ repartidorId: repartidor.id })
        .expect(400); // todavía está "creado"
      await mover(vendedor, pedido.id, 'confirmado').expect(200);
      await api
        .como(vendedor)
        .patch(`/api/pedidos/${pedido.id}/repartidor`)
        .send({ repartidorId: cliente.id })
        .expect(400);
    });
  });

  describe('listados por rol', () => {
    test('cada rol ve solo sus pedidos', async () => {
      const otroCliente = await api.usuario('cliente');
      const deCliente = (await api.como(cliente).get('/api/pedidos').expect(200)).body;
      expect(deCliente.length).toBeGreaterThan(0);
      expect(deCliente.every((p) => p.clienteId === cliente.id)).toBe(true);
      expect((await api.como(otroCliente).get('/api/pedidos').expect(200)).body).toEqual([]);

      const activos = (await api.como(vendedor).get('/api/pedidos?activos=true').expect(200)).body;
      expect(activos.every((p) => !['entregado', 'cancelado'].includes(p.estado))).toBe(true);

      await api.como(cliente).get('/api/pedidos?estado=volando').expect(400);
      await api.como(otroCliente).get(`/api/pedidos/${deCliente[0].id}`).expect(403);
    });
  });

  describe('incidencias (CRUD)', () => {
    let pedido;
    let incidencia;

    beforeAll(async () => {
      pedido = (await nuevoPedido().expect(201)).body;
      await mover(vendedor, pedido.id, 'confirmado').expect(200);
      await api.como(vendedor).patch(`/api/pedidos/${pedido.id}/repartidor`).send({ repartidorId: repartidor.id });
    });

    test('el repartidor asignado reporta, edita y el vendedor la resuelve', async () => {
      const socketVendedor = await api.socket(vendedor);
      const aviso = esperarEvento(socketVendedor, 'pedido.incidencia');
      incidencia = (
        await api
          .como(repartidor)
          .post(`/api/pedidos/${pedido.id}/incidencias`)
          .send({ descripcion: 'No encuentro el número exterior' })
          .expect(201)
      ).body;
      expect((await aviso).accion).toBe('reportada');

      await api
        .como(repartidor)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ descripcion: 'No encuentro el número exterior 742' })
        .expect(200);
      await api.como(repartidor).patch(`/api/incidencias/${incidencia.id}`).send({ estado: 'resuelta' }).expect(403);
      await api.como(vendedor).patch(`/api/incidencias/${incidencia.id}`).send({ estado: 'resuelta' }).expect(400);
      const resuelta = await api
        .como(vendedor)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ estado: 'resuelta', resolucion: 'Se llamó al cliente' })
        .expect(200);
      expect(resuelta.body.estado).toBe('resuelta');

      const bandeja = (await api.como(vendedor).get('/api/incidencias?estado=resuelta').expect(200)).body;
      expect(bandeja.map((i) => i.id)).toContain(incidencia.id);
      const delPedido = (await api.como(cliente).get(`/api/pedidos/${pedido.id}/incidencias`).expect(200)).body;
      expect(delPedido).toHaveLength(1);
    });

    test('solo el admin elimina una incidencia resuelta; un cliente no puede reportar', async () => {
      await api.como(cliente).post(`/api/pedidos/${pedido.id}/incidencias`).send({ descripcion: 'x' }).expect(403);
      await api.como(repartidor).delete(`/api/incidencias/${incidencia.id}`).expect(403);
      await api.como(api.admin).delete(`/api/incidencias/${incidencia.id}`).expect(200);
      await api.como(api.admin).get(`/api/incidencias/${incidencia.id}`).expect(404);
    });
  });

  describe('socket', () => {
    test('rechaza conexiones sin token válido', async () => {
      await expect(api.socket({ token: 'no-es-un-jwt' })).rejects.toThrow();
    });
  });
});
