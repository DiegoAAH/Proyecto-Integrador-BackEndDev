import { validarEntorno } from './validar-entorno';

const CLOUDINARY = { CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 'abc' };
const PRODUCCION = {
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(40),
  DATABASE_URL: 'postgres://u:p@h:5432/db',
  ADMIN_PASSWORD: 'Una-Contrasena-Larga-1',
  ...CLOUDINARY,
};

describe('validarEntorno (unitarias)', () => {
  test('en desarrollo basta con lo mínimo y devuelve las mismas variables', () => {
    const env = { JWT_SECRET: 'cambia-este-secreto' };
    expect(validarEntorno(env)).toBe(env);
  });

  test('una configuración de producción completa es válida', () => {
    expect(() => validarEntorno(PRODUCCION)).not.toThrow();
  });

  test('Cloudinary a medias falla en cualquier entorno y dice qué falta', () => {
    expect(() => validarEntorno({ CLOUDINARY_CLOUD_NAME: 'demo' })).toThrow(
      /faltan CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET/,
    );
  });

  test('STORAGE_DRIVER inválido o cloudinary sin credenciales', () => {
    expect(() => validarEntorno({ STORAGE_DRIVER: 's3' })).toThrow(/"cloudinary" o "local"/);
    expect(() => validarEntorno({ STORAGE_DRIVER: 'cloudinary' })).toThrow(/requiere CLOUDINARY/);
  });

  test('GOOGLE_CLIENT_ID con formato incorrecto', () => {
    expect(() => validarEntorno({ GOOGLE_CLIENT_ID: 'mi-app' })).toThrow(/apps\.googleusercontent\.com/);
    expect(() => validarEntorno({ GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com' })).not.toThrow();
  });

  test.each([
    [{ JWT_SECRET: 'corto' }, /JWT_SECRET/],
    [{ JWT_SECRET: 'cambia-este-secreto' }, /JWT_SECRET/],
    [{ DATABASE_URL: undefined, DB_HOST: undefined }, /DATABASE_URL/],
    [{ ADMIN_PASSWORD: 'Admin12345' }, /ADMIN_PASSWORD/],
    [{ DB_DROP_SCHEMA: 'true' }, /DB_DROP_SCHEMA/],
    [{ DB_SYNC: 'true' }, /DB_MIGRATE/],
    [{ CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' }, /Cloudinary/],
  ])('en producción rechaza %p', (cambio, error) => {
    expect(() => validarEntorno({ ...PRODUCCION, ...cambio })).toThrow(error);
  });

  test('en producción permite disco local solo con ALLOW_LOCAL_STORAGE=true', () => {
    const sinNube = { ...PRODUCCION, CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' };
    expect(() => validarEntorno({ ...sinNube, ALLOW_LOCAL_STORAGE: 'true' })).not.toThrow();
  });

  test('junta todos los errores en un solo mensaje', () => {
    expect(() => validarEntorno({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET[\s\S]*DATABASE_URL[\s\S]*Cloudinary/);
  });
});
