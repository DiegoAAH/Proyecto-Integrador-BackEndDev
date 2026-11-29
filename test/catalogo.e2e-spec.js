/**
 * Integración del catálogo (responsable: Angel Barbarin).
 * CRUD de tiendas y productos, control de propietario y carga de imágenes.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { crearApp } from './utils/app';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Catálogo (integración)', () => {
  let api;
  let vendedor;
  let tienda;

  beforeAll(async () => {
    api = await crearApp();
    vendedor = await api.usuario('vendedor', 'Vendedora Catálogo');
  });

  afterAll(() => api.cerrar());

  describe('tiendas (CRUD)', () => {
    test('crear, consultar, listar y editar', async () => {
      tienda = (
        await api.como(vendedor).post('/api/tiendas').send({ nombre: 'Tacos Don Beto', descripcion: 'Al pastor' }).expect(201)
      ).body;
      expect(tienda).toMatchObject({ nombre: 'Tacos Don Beto', propietarioId: vendedor.id, activa: true });

      await api.http().get(`/api/tiendas/${tienda.id}`).expect(200);
      const publicas = (await api.http().get('/api/tiendas').expect(200)).body;
      expect(publicas.map((t) => t.id)).toContain(tienda.id);

      const editada = await api.como(vendedor).patch(`/api/tiendas/${tienda.id}`).send({ nombre: 'Tacos Beto' }).expect(200);
      expect(editada.body.nombre).toBe('Tacos Beto');

      const mias = (await api.como(vendedor).get('/api/tiendas/mias').expect(200)).body;
      expect(mias).toHaveLength(1);
    });

    test('un cliente no crea tiendas y un vendedor no edita tiendas ajenas', async () => {
      const cliente = await api.usuario('cliente');
      await api.como(cliente).post('/api/tiendas').send({ nombre: 'X' }).expect(403);
      const otro = await api.usuario('vendedor');
      const res = await api.como(otro).patch(`/api/tiendas/${tienda.id}`).send({ nombre: 'Mía' }).expect(403);
      expect(res.body.message).toBe('No administras esta tienda');
      await api.http().post('/api/tiendas').send({ nombre: 'Sin token' }).expect(401);
    });

    test('valida el body y rechaza campos desconocidos', async () => {
      await api.como(vendedor).post('/api/tiendas').send({}).expect(400);
      await api.como(vendedor).post('/api/tiendas').send({ nombre: 'Ok', hackeo: true }).expect(400);
      await api.http().get('/api/tiendas/no-es-uuid').expect(400);
      await api.http().get('/api/tiendas/00000000-0000-4000-8000-000000000000').expect(404);
    });

    test('la baja lógica oculta la tienda y bloquea pedidos nuevos', async () => {
      const temporal = (await api.como(vendedor).post('/api/tiendas').send({ nombre: 'Pop-up' }).expect(201)).body;
      const producto = (
        await api.como(vendedor).post(`/api/tiendas/${temporal.id}/productos`).send({ nombre: 'Agua', precio: 15 })
      ).body;
      await api.como(vendedor).delete(`/api/tiendas/${temporal.id}`).expect(200);

      const publicas = (await api.http().get('/api/tiendas')).body;
      expect(publicas.map((t) => t.id)).not.toContain(temporal.id);

      const cliente = await api.usuario('cliente');
      const res = await api
        .como(cliente)
        .post('/api/pedidos')
        .send({ tiendaId: temporal.id, items: [{ productoId: producto.id, cantidad: 1 }], direccionEntrega: 'x' })
        .expect(400);
      expect(res.body.message).toMatch(/no está recibiendo pedidos/);
    });
  });

  describe('productos (CRUD)', () => {
    let producto;

    test('crear, editar, baja lógica y ver con ?todos=true', async () => {
      producto = (
        await api
          .como(vendedor)
          .post(`/api/tiendas/${tienda.id}/productos`)
          .send({ nombre: 'Taco al pastor', precio: 22.5 })
          .expect(201)
      ).body;
      expect(producto.precio).toBe(22.5);

      await api.como(vendedor).patch(`/api/productos/${producto.id}`).send({ precio: 24 }).expect(200);
      await api.como(vendedor).delete(`/api/productos/${producto.id}`).expect(200);

      const visibles = (await api.http().get(`/api/tiendas/${tienda.id}/productos`)).body;
      expect(visibles.map((p) => p.id)).not.toContain(producto.id);
      const todos = (await api.http().get(`/api/tiendas/${tienda.id}/productos?todos=true`)).body;
      expect(todos.find((p) => p.id === producto.id)).toMatchObject({ disponible: false, precio: 24 });

      await api.como(vendedor).patch(`/api/productos/${producto.id}`).send({ disponible: true }).expect(200);
    });

    test('precio negativo o con más de 2 decimales responde 400', async () => {
      await api.como(vendedor).post(`/api/tiendas/${tienda.id}/productos`).send({ nombre: 'X', precio: -1 }).expect(400);
      await api.como(vendedor).post(`/api/tiendas/${tienda.id}/productos`).send({ nombre: 'X', precio: 1.234 }).expect(400);
    });

    test('sube la imagen del producto, guarda la URL y se puede descargar', async () => {
      const res = await api
        .como(vendedor)
        .post(`/api/productos/${producto.id}/imagen`)
        .attach('imagen', PNG_1X1, { filename: 'taco.png', contentType: 'image/png' })
        .expect(201);
      expect(res.body.imagenUrl).toMatch(/^\/uploads\/.+\.png$/);

      const guardado = (await api.http().get(`/api/productos/${producto.id}`)).body;
      expect(guardado.imagenUrl).toBe(res.body.imagenUrl);
      expect(existsSync(join(process.env.UPLOADS_DIR, guardado.imagenUrl.split('/').pop()))).toBe(true);
      const descarga = await api.http().get(guardado.imagenUrl).expect(200);
      expect(descarga.headers['content-type']).toMatch(/image\/png/);
    });

    test('rechaza archivos que no son imagen o sin archivo', async () => {
      await api
        .como(vendedor)
        .post(`/api/productos/${producto.id}/imagen`)
        .attach('imagen', Buffer.from('hola'), { filename: 'nota.txt', contentType: 'text/plain' })
        .expect(400);
      await api.como(vendedor).post(`/api/productos/${producto.id}/imagen`).expect(400);
    });
  });
});
