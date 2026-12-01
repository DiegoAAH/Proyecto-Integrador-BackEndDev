/**
 * Integración: salud, estado de las integraciones y endurecimiento para producción
 * (cabeceras de seguridad y límite de intentos de login).
 */
// Límite de login bajo (5 por minuto) solo para este archivo; debe importarse antes que la app.
import './config/limite-login-bajo';
import { crearApp } from './utils/app';

describe('Salud, integraciones y endurecimiento (integración)', () => {
  let api;
  let cliente;

  beforeAll(async () => {
    api = await crearApp();
    cliente = await api.usuario('cliente', 'Cliente Salud');
  });

  afterAll(() => api.cerrar());

  test('GET /api/health confirma la conexión a la base de datos', async () => {
    const res = await api.http().get('/api/health').expect(200);
    expect(res.body).toMatchObject({ estado: 'ok', baseDeDatos: 'ok', entorno: 'test' });
  });

  test('responde con cabeceras de seguridad (helmet) compatibles con el login de Google', async () => {
    const res = await api.http().get('/api/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('el estado de las integraciones es solo para administradores', async () => {
    await api.http().get('/api/health/integraciones').expect(401);
    await api.como(cliente).get('/api/health/integraciones').expect(403);
  });

  test('distingue integraciones reales de las que corren en modo local', async () => {
    const { body } = await api.como(api.admin).get('/api/health/integraciones').expect(200);
    // En las pruebas STORAGE_DRIVER=local: las imágenes NO van a Cloudinary y el endpoint lo dice.
    expect(body.integraciones.cloudinary).toMatchObject({ modo: 'local', real: false });
    expect(body.integraciones.google).toMatchObject({ modo: 'google', real: true, ultimaVerificacion: null });
    expect(body.integraciones.frankfurter).toMatchObject({ modo: 'frankfurter', real: true });
    expect(body.verificado).toBe(false);
    // Nunca expone secretos.
    expect(JSON.stringify(body)).not.toMatch(/api_?secret|apiSecret|CLOUDINARY_API/i);
  });

  test('limita los intentos de login por IP (429 tras AUTH_RATE_LIMIT por minuto)', async () => {
    const estados = [];
    for (let i = 0; i < 6; i += 1) {
      const res = await api.http().post('/api/auth/login').send({ email: 'nadie@prueba.com', password: 'Incorrecta1' });
      estados.push(res.status);
    }
    expect(estados[0]).toBe(401);
    expect(estados.at(-1)).toBe(429);
    expect(new Set(estados)).toEqual(new Set([401, 429]));
  });
});
