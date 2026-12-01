/**
 * Integraciones REALES (sin mocks): Cloudinary, Google y Frankfurter contra sus servidores.
 *
 *   npm run test:integraciones
 *
 * Toma las credenciales de las variables de entorno o de .env:
 *   - Cloudinary: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 *   - Google:     GOOGLE_CLIENT_ID y GOOGLE_ID_TOKEN (un ID token real de menos de 1 h;
 *                 ver docs/integraciones.md para obtenerlo desde la página de demostración)
 *
 * Si faltan credenciales, ese bloque se marca como omitido (skipped) y lo dice en consola:
 * nunca pasa en verde algo que no se probó.
 */
// Debe importarse antes que la app: pone las credenciales reales en process.env.
import { googleIdToken, hayCloudinary, hayGoogle } from './config/credenciales-reales';
import { AlmacenamientoService } from '../src/archivos/almacenamiento.service';
import { crearApp } from './utils/app';

// PNG de 1x1 válido.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Integraciones reales (sin mocks)', () => {
  let api;

  beforeAll(async () => {
    if (!hayCloudinary) console.warn('[integraciones-reales] OMITIDO Cloudinary: faltan CLOUDINARY_* en el entorno o en .env');
    if (!hayGoogle) console.warn('[integraciones-reales] OMITIDO Google: faltan GOOGLE_CLIENT_ID y/o GOOGLE_ID_TOKEN');
    api = await crearApp();
  });

  afterAll(() => api?.cerrar());

  (hayCloudinary ? describe : describe.skip)('Cloudinary', () => {
    test('las credenciales son válidas (Admin API /ping)', async () => {
      const { body } = await api.como(api.admin).get('/api/health/integraciones?verificar=true').expect(200);
      expect(body.integraciones.cloudinary).toMatchObject({ modo: 'cloudinary', real: true, verificacion: { ok: true } });
    });

    test('flujo completo: el vendedor sube la imagen, queda en res.cloudinary.com, se descarga y se borra', async () => {
      const { vendedor, concha } = await api.tiendaConProductos();
      const res = await api
        .como(vendedor)
        .post(`/api/productos/${concha.id}/imagen`)
        .attach('imagen', PNG_1X1, { filename: 'prueba-real.png', contentType: 'image/png' })
        .expect(201);
      const url = res.body.imagenUrl;
      expect(url).toMatch(new RegExp(`^https://res\\.cloudinary\\.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`));

      // La imagen existe de verdad en la CDN de Cloudinary.
      const descarga = await fetch(url);
      expect(descarga.status).toBe(200);
      expect(descarga.headers.get('content-type')).toMatch(/^image\//);

      // El endpoint de estado registra la subida real.
      const { body } = await api.como(api.admin).get('/api/health/integraciones').expect(200);
      expect(body.integraciones.cloudinary.ultimaSubida).toMatchObject({ referencia: expect.stringContaining('/') });

      // Limpieza: borra la imagen de prueba de la cuenta.
      const almacenamiento = api.app.get(AlmacenamientoService);
      const borrado = await almacenamiento.eliminarImagen(body.integraciones.cloudinary.ultimaSubida.referencia);
      expect(borrado).toMatchObject({ eliminado: true });
    });

    test('credenciales incorrectas → 502 controlado, sin exponer el error de Cloudinary', async () => {
      const mal = new AlmacenamientoService({
        get: (k, d) => ({ ...process.env, CLOUDINARY_API_SECRET: 'secreto-incorrecto' })[k] ?? d,
      });
      await expect(
        mal.subirImagen({ buffer: PNG_1X1, mimetype: 'image/png', size: PNG_1X1.length, originalname: 'x.png' }),
      ).rejects.toThrow('No se pudo subir la imagen al almacenamiento en la nube');
    });
  });

  (hayGoogle ? describe : describe.skip)('Google', () => {
    test('las llaves públicas de Google se descargan', async () => {
      const { body } = await api.como(api.admin).get('/api/health/integraciones?verificar=true').expect(200);
      expect(body.integraciones.google).toMatchObject({ modo: 'google', real: true, verificacion: { ok: true } });
    });

    test('un ID token real inicia sesión y el backend emite su propio JWT', async () => {
      const res = await api.http().post('/api/auth/google').send({ idToken: googleIdToken });
      if (res.status === 401) {
        throw new Error('Google rechazó GOOGLE_ID_TOKEN: probablemente expiró (dura 1 h) o es de otro Client ID. Obtén uno nuevo.');
      }
      expect(res.status).toBe(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.usuario).toMatchObject({ rol: 'cliente', email: expect.stringContaining('@') });
      // El JWT propio sirve en rutas protegidas.
      await api.como({ token: res.body.accessToken }).get('/api/pedidos').expect(200);
    });

    test('un token alterado se rechaza con 401', async () => {
      const [h, p, firma] = googleIdToken.split('.');
      const alterado = `${h}.${p}.${firma.slice(0, -4)}AAAA`;
      await api.http().post('/api/auth/google').send({ idToken: alterado }).expect(401);
    });
  });

  describe('Frankfurter (API pública, no requiere credenciales)', () => {
    test('consulta la tasa real MXN → USD', async () => {
      const { body } = await api.como(api.admin).get('/api/health/integraciones?verificar=true').expect(200);
      expect(body.integraciones.frankfurter.verificacion).toMatchObject({ ok: true, http: 200 });
    });
  });
});
