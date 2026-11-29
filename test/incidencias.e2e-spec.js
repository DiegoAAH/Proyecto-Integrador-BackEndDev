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

  describe('socket', () => {
    test('rechaza conexiones sin token válido', async () => {
      await expect(api.socket({ token: 'no-es-un-jwt' })).rejects.toThrow();
    });
  });
});
