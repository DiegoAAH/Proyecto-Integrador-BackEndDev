import { Test } from '@nestjs/testing';
import request from 'supertest';
import { io } from 'socket.io-client';
import { AppModule } from '../../src/app.module';
import { configurarApp } from '../../src/configurar-app';

/**
 * Levanta la API completa (los mismos módulos que producción) en un puerto libre.
 * `sustituir` permite reemplazar proveedores externos, p. ej. { proveedor: GoogleTokenVerifier, valor: {...} }.
 */
export async function crearApp(sustituir = []) {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  for (const { proveedor, valor } of sustituir) builder = builder.overrideProvider(proveedor).useValue(valor);
  const modulo = await builder.compile();
  const app = modulo.createNestApplication({ logger: false });
  configurarApp(app);
  await app.listen(0);
  const { port } = app.getHttpServer().address();
  const api = new ClienteApi(app, `http://127.0.0.1:${port}`);
  await api.iniciarAdmin();
  return api;
}

let contador = 0;

/** Atajos para las pruebas: registrar usuarios con un rol, hacer peticiones autenticadas, abrir sockets. */
export class ClienteApi {
  constructor(app, url) {
    this.app = app;
    this.url = url;
    this.sockets = [];
  }

  http() {
    return request(this.app.getHttpServer());
  }

  async iniciarAdmin() {
    const res = await this.http()
      .post('/api/auth/login')
      .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
      .expect(200);
    this.admin = { token: res.body.accessToken, ...res.body.usuario };
  }

  /** Registra un usuario y, si se pide otro rol, el admin se lo asigna. Devuelve { id, token, ... }. */
  async usuario(rol = 'cliente', nombre = `Usuario ${rol}`) {
    contador += 1;
    const email = `${rol}${contador}.${Date.now()}@prueba.com`;
    const password = 'Secreta123';
    const reg = await this.http().post('/api/auth/registro').send({ nombre, email, password }).expect(201);
    if (rol !== 'cliente') {
      await this.como(this.admin).patch(`/api/usuarios/${reg.body.usuario.id}`).send({ rol }).expect(200);
    }
    const login = await this.http().post('/api/auth/login').send({ email, password }).expect(200);
    return { token: login.body.accessToken, ...login.body.usuario };
  }

  /** Peticiones con el token del usuario: api.como(cliente).get('/api/pedidos') */
  como(usuario) {
    const agente = this.http();
    const auth = (req) => req.set('Authorization', `Bearer ${usuario.token}`);
    return {
      get: (url) => auth(agente.get(url)),
      post: (url) => auth(agente.post(url)),
      patch: (url) => auth(agente.patch(url)),
      delete: (url) => auth(agente.delete(url)),
    };
  }

  /** Vendedor con una tienda y dos productos listos para vender. */
  async tiendaConProductos() {
    const vendedor = await this.usuario('vendedor', 'Vendedora Prueba');
    const tienda = (await this.como(vendedor).post('/api/tiendas').send({ nombre: 'Panadería Prueba' }).expect(201))
      .body;
    const concha = (
      await this.como(vendedor)
        .post(`/api/tiendas/${tienda.id}/productos`)
        .send({ nombre: 'Concha', precio: 18.5 })
        .expect(201)
    ).body;
    const cafe = (
      await this.como(vendedor)
        .post(`/api/tiendas/${tienda.id}/productos`)
        .send({ nombre: 'Café americano', precio: 32.1 })
        .expect(201)
    ).body;
    return { vendedor, tienda, concha, cafe };
  }

  /** Abre un socket autenticado y espera el evento "conectado". */
  async socket(usuario) {
    const socket = io(`${this.url}/tiempo-real`, {
      auth: { token: usuario?.token },
      transports: ['websocket'],
      reconnection: false,
    });
    this.sockets.push(socket);
    await new Promise((resolve, reject) => {
      socket.once('conectado', resolve);
      socket.once('connect_error', reject);
      socket.once('disconnect', () => reject(new Error('socket desconectado')));
    });
    return socket;
  }

  async cerrar() {
    this.sockets.forEach((s) => s.close());
    await this.app.close();
  }
}

/** Promesa que se resuelve con el siguiente evento `nombre` que reciba el socket. */
export function esperarEvento(socket, nombre, ms = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No llegó el evento ${nombre}`)), ms);
    socket.once(nombre, (datos) => {
      clearTimeout(timer);
      resolve(datos);
    });
  });
}
