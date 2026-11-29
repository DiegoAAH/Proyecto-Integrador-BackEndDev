/**
 * Integración de lo que usa el cliente (responsable: Diego Alvarez).
 * Direcciones (CRUD), reseñas (CRUD), login con Google y conversión de moneda (API externa).
 */
import { UnauthorizedException } from '@nestjs/common';
import { GoogleTokenVerifier } from '../src/auth/google-token.verifier';
import { DivisasService } from '../src/divisas/divisas.service';
import { crearApp } from './utils/app';

/** Google simulado: acepta "token-valido-<sub>" y rechaza lo demás. */
const googleFalso = {
  async verificar(idToken) {
    const [, sub] = idToken.match(/^token-valido-(.+)$/) ?? [];
    if (!sub) throw new UnauthorizedException('Token de Google inválido');
    return { googleId: sub, email: `${sub}@gmail.com`, nombre: `Usuario ${sub}`, avatarUrl: 'https://foto/1.png' };
  },
};

describe('Clientes: direcciones, reseñas, Google y divisas (integración)', () => {
  let api;
  let cliente;

  beforeAll(async () => {
    // fetch simulado solo para Frankfurter: la prueba no depende de internet.
    const fetchReal = global.fetch;
    global.fetch = jest.fn(async (url, opciones) => {
      if (!String(url).includes('frankfurter')) return fetchReal(url, opciones);
      return new Response(JSON.stringify({ base: 'MXN', date: '2026-11-27', rates: { USD: 0.05 } }), { status: 200 });
    });
    api = await crearApp([{ proveedor: GoogleTokenVerifier, valor: googleFalso }]);
    cliente = await api.usuario('cliente', 'Ana López');
  });

  afterAll(() => api.cerrar());

  describe('direcciones (CRUD)', () => {
    let casa;
    let oficina;

    test('la primera dirección queda como principal y solo hay una principal', async () => {
      casa = (
        await api
          .como(cliente)
          .post('/api/direcciones')
          .send({ alias: 'Casa', calle: 'Av. Vallarta 1234', ciudad: 'Guadalajara', codigoPostal: '44130' })
          .expect(201)
      ).body;
      expect(casa.principal).toBe(true);

      oficina = (
        await api
          .como(cliente)
          .post('/api/direcciones')
          .send({ alias: 'Oficina', calle: 'Periférico 5000', ciudad: 'Zapopan', codigoPostal: '45010', principal: true })
          .expect(201)
      ).body;
      const lista = (await api.como(cliente).get('/api/direcciones').expect(200)).body;
      expect(lista.filter((d) => d.principal).map((d) => d.id)).toEqual([oficina.id]);
    });

    test('editar, consultar y eliminar (la principal pasa a otra)', async () => {
      await api.como(cliente).patch(`/api/direcciones/${casa.id}`).send({ referencias: 'Portón negro' }).expect(200);
      expect((await api.como(cliente).get(`/api/direcciones/${casa.id}`).expect(200)).body.referencias).toBe('Portón negro');
      await api.como(cliente).delete(`/api/direcciones/${oficina.id}`).expect(200);
      const lista = (await api.como(cliente).get('/api/direcciones')).body;
      expect(lista).toHaveLength(1);
      expect(lista[0]).toMatchObject({ id: casa.id, principal: true });
    });

    test('valida el código postal y no deja ver direcciones ajenas', async () => {
      await api
        .como(cliente)
        .post('/api/direcciones')
        .send({ alias: 'Mal', calle: 'X', ciudad: 'Y', codigoPostal: '4413' })
        .expect(400);
      const otro = await api.usuario('cliente');
      await api.como(otro).get(`/api/direcciones/${casa.id}`).expect(403);
      const vendedor = await api.usuario('vendedor');
      await api.como(vendedor).get('/api/direcciones').expect(403);
    });

    test('el checkout copia la dirección guardada al pedido', async () => {
      const { tienda, concha } = await api.tiendaConProductos();
      const pedido = (
        await api
          .como(cliente)
          .post('/api/pedidos')
          .send({ tiendaId: tienda.id, items: [{ productoId: concha.id, cantidad: 1 }], direccionId: casa.id })
          .expect(201)
      ).body;
      expect(pedido.direccionEntrega).toBe('Av. Vallarta 1234, Guadalajara, C.P. 44130, Ref: Portón negro');
    });
  });

  describe('reseñas (CRUD)', () => {
    let pedido;
    let resena;
    let ctx;

    beforeAll(async () => {
      ctx = await api.tiendaConProductos();
      const repartidor = await api.usuario('repartidor');
      pedido = (
        await api
          .como(cliente)
          .post('/api/pedidos')
          .send({ tiendaId: ctx.tienda.id, items: [{ productoId: ctx.cafe.id, cantidad: 2 }], direccionEntrega: 'Casa' })
      ).body;
      const mover = (u, estado) => api.como(u).patch(`/api/pedidos/${pedido.id}/estado`).send({ estado }).expect(200);
      await mover(ctx.vendedor, 'confirmado');
      await api.como(ctx.vendedor).patch(`/api/pedidos/${pedido.id}/repartidor`).send({ repartidorId: repartidor.id });
      await mover(ctx.vendedor, 'en_preparacion');
      await mover(ctx.vendedor, 'listo');
      await mover(repartidor, 'en_camino');
      // Todavía no está entregado: no se puede calificar.
      await api.como(cliente).post('/api/resenas').send({ pedidoId: pedido.id, calificacion: 5 }).expect(400);
      await mover(repartidor, 'entregado');
    });

    test('crear una vez por pedido, ver promedio público, editar y borrar', async () => {
      resena = (
        await api
          .como(cliente)
          .post('/api/resenas')
          .send({ pedidoId: pedido.id, calificacion: 4, comentario: 'Rico café' })
          .expect(201)
      ).body;
      await api.como(cliente).post('/api/resenas').send({ pedidoId: pedido.id, calificacion: 5 }).expect(409);

      const publico = (await api.http().get(`/api/tiendas/${ctx.tienda.id}/resenas`).expect(200)).body;
      expect(publico).toMatchObject({ total: 1, promedio: 4 });
      expect(publico.resenas[0].cliente).toEqual({ id: cliente.id, nombre: 'Ana López' });

      await api.como(cliente).patch(`/api/resenas/${resena.id}`).send({ calificacion: 5 }).expect(200);
      expect((await api.http().get(`/api/resenas/${resena.id}`)).body.calificacion).toBe(5);
      expect((await api.como(cliente).get('/api/resenas/mias')).body).toHaveLength(1);
    });

    test('calificación fuera de 1..5 → 400; otro cliente no edita ni califica pedidos ajenos', async () => {
      await api.como(cliente).patch(`/api/resenas/${resena.id}`).send({ calificacion: 6 }).expect(400);
      const otro = await api.usuario('cliente');
      await api.como(otro).patch(`/api/resenas/${resena.id}`).send({ calificacion: 1 }).expect(403);
      await api.como(otro).post('/api/resenas').send({ pedidoId: pedido.id, calificacion: 1 }).expect(403);
      await api.como(api.admin).delete(`/api/resenas/${resena.id}`).expect(200);
      await api.http().get(`/api/resenas/${resena.id}`).expect(404);
    });
  });

  describe('login con Google', () => {
    test('crea un cliente nuevo la primera vez y devuelve nuestro JWT', async () => {
      const res = await api.http().post('/api/auth/google').send({ idToken: 'token-valido-g123' }).expect(200);
      expect(res.body.usuario).toMatchObject({ email: 'g123@gmail.com', rol: 'cliente' });
      const perfil = await api.como({ token: res.body.accessToken }).get('/api/usuarios/me').expect(200);
      expect(perfil.body.googleId).toBe('g123');

      const otraVez = await api.http().post('/api/auth/google').send({ idToken: 'token-valido-g123' }).expect(200);
      expect(otraVez.body.usuario.id).toBe(res.body.usuario.id);
    });

    test('vincula Google a una cuenta existente con el mismo email', async () => {
      await api
        .http()
        .post('/api/auth/registro')
        .send({ nombre: 'Luis', email: 'luis77@gmail.com', password: 'Secreta123' })
        .expect(201);
      const res = await api.http().post('/api/auth/google').send({ idToken: 'token-valido-luis77' }).expect(200);
      expect(res.body.usuario.nombre).toBe('Luis');
    });

    test('token inválido → 401; sin token → 400; una cuenta de Google no entra con contraseña', async () => {
      await api.http().post('/api/auth/google').send({ idToken: 'falso' }).expect(401);
      await api.http().post('/api/auth/google').send({}).expect(400);
      await api.http().post('/api/auth/login').send({ email: 'g123@gmail.com', password: 'cualquiera' }).expect(401);
    });

    test('expone el client ID público para el botón de Google', async () => {
      const res = await api.http().get('/api/auth/google/config').expect(200);
      expect(res.body.clientId).toBe(process.env.GOOGLE_CLIENT_ID);
    });
  });

  describe('divisas (API externa)', () => {
    test('convierte montos y el total de un pedido', async () => {
      const res = await api.http().get('/api/divisas/convertir?monto=250&de=MXN&a=USD').expect(200);
      expect(res.body).toMatchObject({ de: 'MXN', a: 'USD', tasa: 0.05, montoConvertido: 12.5 });

      const { tienda, concha } = await api.tiendaConProductos();
      const pedido = (
        await api
          .como(cliente)
          .post('/api/pedidos')
          .send({ tiendaId: tienda.id, items: [{ productoId: concha.id, cantidad: 2 }], direccionEntrega: 'Casa' })
      ).body;
      const total = await api.como(cliente).get(`/api/pedidos/${pedido.id}/total?moneda=usd`).expect(200);
      expect(total.body).toMatchObject({ pedidoId: pedido.id, montoOriginal: 37, montoConvertido: 1.85 });
      expect(api.app.get(DivisasService)).toBeDefined();
    });

    test('moneda inválida → 400', async () => {
      await api.http().get('/api/divisas/convertir?monto=10&a=DOLARES').expect(400);
      await api.http().get('/api/divisas/convertir?monto=-5&a=USD').expect(400);
    });
  });
});
