/**
 * Variables de entorno de las pruebas de integración. Las del sistema (por ejemplo las del
 * workflow de CI) tienen prioridad; .env no las sobrescribe.
 */
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const valores = {
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USER: 'trackorder',
  DB_PASSWORD: 'trackorder',
  DB_NAME: 'trackorder_test',
  DB_SYNC: 'true',
  DB_DROP_SCHEMA: 'true',
  JWT_SECRET: 'secreto-de-pruebas',
  JWT_EXPIRES_IN: '1h',
  ADMIN_EMAIL: 'admin@trackorder.test',
  ADMIN_PASSWORD: 'Admin12345',
  STORAGE_DRIVER: 'local',
  UPLOADS_DIR: join(tmpdir(), 'trackorder-uploads-test'),
  GOOGLE_CLIENT_ID: 'cliente-de-pruebas.apps.googleusercontent.com',
  // Las pruebas registran muchos usuarios desde la misma IP.
  AUTH_RATE_LIMIT: '100000',
};
for (const [clave, valor] of Object.entries(valores)) {
  if (process.env[clave] === undefined) process.env[clave] = valor;
}
// Cada archivo de pruebas empieza con el esquema vacío, por eso se usa una base aparte.
process.env.DB_DROP_SCHEMA = 'true';
if (!process.env.DATABASE_URL && !/test/.test(process.env.DB_NAME)) {
  throw new Error(`Las pruebas de integración borran la base; usa una base de pruebas (DB_NAME=${process.env.DB_NAME})`);
}
