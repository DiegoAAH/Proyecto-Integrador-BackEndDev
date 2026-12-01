/**
 * Integración de incidencias y del canal en tiempo real (responsable: Angel Barbarin).
 */
import { crearApp, esperarEvento } from './utils/app';

describe('Incidencias y tiempo real (integración)', () => {
  let api;
  let vendedor;
  let tienda;
  let concha;
  let cliente;
  let repartidor;

  beforeAll(async () => {
    api = await crearApp();
    ({ vendedor, tienda, concha } = await api.tiendaConProductos());
    cliente = await api.usuario('cliente', 'Cliente Prueba');
    repartidor = await api.usuario('repartidor', 'Repartidor Prueba');
  });

  afterAll(() => api.cerrar());

  const nuevoPedido = () =>
    api
      .como(cliente)
      .post('/api/pedidos')
      .send({ tiendaId: tienda.id, items: [{ productoId: concha.id, cantidad: 1 }], direccionEntrega: 'Av. Siempre Viva 742' });

  const mover = (usuario, id, estado) => api.como(usuario).patch(`/api/pedidos/${id}/estado`).send({ estado });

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

  describe('permisos, validación y reglas de negocio', () => {
    let pedido;
    let otroVendedor;
    let otroRepartidor;
    let incidencia;
    const reportar = (usuario, id, descripcion = 'Portón cerrado') =>
      api.como(usuario).post(`/api/pedidos/${id}/incidencias`).send({ descripcion });

    beforeAll(async () => {
      ({ vendedor: otroVendedor } = await api.tiendaConProductos());
      otroRepartidor = await api.usuario('repartidor', 'Otro Repartidor');
      pedido = (await nuevoPedido().expect(201)).body;
      await mover(vendedor, pedido.id, 'confirmado').expect(200);
      await api.como(vendedor).patch(`/api/pedidos/${pedido.id}/repartidor`).send({ repartidorId: repartidor.id }).expect(200);
      incidencia = (await reportar(repartidor, pedido.id).expect(201)).body;
    });

    test('sin token 401; cliente fuera de la bandeja 403', async () => {
      await api.http().get('/api/incidencias').expect(401);
      await api.http().post(`/api/pedidos/${pedido.id}/incidencias`).send({ descripcion: 'x' }).expect(401);
      await api.como(cliente).get('/api/incidencias').expect(403);
      await api.como(cliente).get(`/api/incidencias/${incidencia.id}`).expect(403);
    });

    test('un repartidor no asignado no reporta ni ve la incidencia', async () => {
      await reportar(otroRepartidor, pedido.id).expect(403);
      await api.como(otroRepartidor).get(`/api/incidencias/${incidencia.id}`).expect(403);
      await api.como(otroRepartidor).get(`/api/pedidos/${pedido.id}/incidencias`).expect(403);
    });

    test('el vendedor de otra tienda no la ve, no la resuelve y su bandeja no la incluye', async () => {
      await api.como(otroVendedor).get(`/api/incidencias/${incidencia.id}`).expect(403);
      await api
        .como(otroVendedor)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ estado: 'resuelta', resolucion: 'No es mío' })
        .expect(403);
      const bandeja = (await api.como(otroVendedor).get('/api/incidencias').expect(200)).body;
      expect(bandeja.map((i) => i.id)).not.toContain(incidencia.id);
    });

    test('valida el cuerpo, los parámetros y el filtro', async () => {
      await reportar(repartidor, pedido.id, '').expect(400);
      await reportar(repartidor, pedido.id, 'x'.repeat(501)).expect(400);
      await api.como(repartidor).post(`/api/pedidos/${pedido.id}/incidencias`).send({}).expect(400);
      await reportar(repartidor, 'no-es-uuid').expect(400);
      await reportar(repartidor, '00000000-0000-4000-8000-000000000000').expect(404);
      await api.como(vendedor).get('/api/incidencias?estado=perdida').expect(400);
      await api.como(vendedor).get('/api/incidencias/no-es-uuid').expect(400);
      await api.como(vendedor).get('/api/incidencias/00000000-0000-4000-8000-000000000000').expect(404);
      await api.como(vendedor).patch(`/api/incidencias/${incidencia.id}`).send({ estado: 'cerrada' }).expect(400);
    });

    test('la bandeja del repartidor solo trae lo que él reportó y filtra por estado', async () => {
      const propia = (await api.como(repartidor).get('/api/incidencias?estado=abierta').expect(200)).body;
      expect(propia.map((i) => i.id)).toContain(incidencia.id);
      expect(propia.every((i) => i.reportadoPor === repartidor.id && i.estado === 'abierta')).toBe(true);
      const ajena = (await api.como(otroRepartidor).get('/api/incidencias').expect(200)).body;
      expect(ajena).toEqual([]);
    });

    test('el cliente recibe el aviso en tiempo real; el vendedor de otra tienda no', async () => {
      const socketCliente = await api.socket(cliente);
      const socketAjeno = await api.socket(otroVendedor);
      const avisoCliente = esperarEvento(socketCliente, 'pedido.incidencia');
      const avisoAjeno = esperarEvento(socketAjeno, 'pedido.incidencia', 1000);
      const nueva = (await reportar(repartidor, pedido.id, 'Calle cerrada por obras').expect(201)).body;
      expect(await avisoCliente).toMatchObject({ pedidoId: pedido.id, incidenciaId: nueva.id, accion: 'reportada' });
      await expect(avisoAjeno).rejects.toThrow(/No llegó/);
    });

    test('resuelta: el autor ya no la edita ni la borra, y re-resolver no duplica el historial', async () => {
      await api
        .como(vendedor)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ estado: 'resuelta', resolucion: 'El cliente abrió el portón' })
        .expect(200);
      await api.como(repartidor).patch(`/api/incidencias/${incidencia.id}`).send({ descripcion: 'otra' }).expect(400);
      await api.como(repartidor).delete(`/api/incidencias/${incidencia.id}`).expect(403);
      await api.como(vendedor).delete(`/api/incidencias/${incidencia.id}`).expect(403);

      await api
        .como(api.admin)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ estado: 'resuelta', resolucion: 'El cliente abrió el portón (corregido)' })
        .expect(200);
      const eventos = (await api.como(cliente).get(`/api/pedidos/${pedido.id}/eventos`).expect(200)).body;
      const resueltas = eventos.filter((e) => e.tipo === 'incidencia' && e.detalle.startsWith('Incidencia resuelta'));
      expect(resueltas).toHaveLength(1);
      expect(eventos.some((e) => e.detalle === 'Incidencia reportada: Portón cerrado')).toBe(true);
    });

    test('el autor retira una incidencia abierta', async () => {
      const retirable = (await reportar(repartidor, pedido.id, 'Me equivoqué de pedido').expect(201)).body;
      await api.como(repartidor).delete(`/api/incidencias/${retirable.id}`).expect(200);
      await api.como(repartidor).get(`/api/incidencias/${retirable.id}`).expect(404);
    });

    test('no se reportan incidencias en pedidos entregados ni cancelados', async () => {
      const entregado = (await nuevoPedido().expect(201)).body;
      for (const estado of ['confirmado', 'en_preparacion', 'listo']) await mover(vendedor, entregado.id, estado).expect(200);
      await api.como(vendedor).patch(`/api/pedidos/${entregado.id}/repartidor`).send({ repartidorId: repartidor.id }).expect(200);
      await mover(repartidor, entregado.id, 'en_camino').expect(200);
      await reportar(repartidor, entregado.id, 'Tráfico').expect(201);
      await mover(repartidor, entregado.id, 'entregado').expect(200);
      await reportar(repartidor, entregado.id).expect(400);

      const cancelado = (await nuevoPedido().expect(201)).body;
      await mover(cliente, cancelado.id, 'cancelado').expect(200);
      await reportar(api.admin, cancelado.id).expect(400);
    });
  });

  describe('socket', () => {
    test('rechaza conexiones sin token válido', async () => {
      await expect(api.socket({ token: 'no-es-un-jwt' })).rejects.toThrow();
    });
  });
});
