/**
 * Credenciales reales para test/integraciones-reales.e2e-spec.js. Se importa ANTES que la app:
 * reemplaza los valores de prueba de test/config/entorno.js por los de .env o del entorno.
 * Cada archivo de Jest tiene su propio process.env, así que no afecta a las demás suites.
 */
const { existsSync, readFileSync } = require('node:fs');
const { parseEnv } = require('node:util');

const desdeArchivo = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};
const CLAVES = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'CLOUDINARY_FOLDER', 'GOOGLE_CLIENT_ID', 'GOOGLE_ID_TOKEN'];
const real = Object.fromEntries(CLAVES.map((c) => [c, desdeArchivo[c] || process.env[c] || '']));
// entorno.js define un GOOGLE_CLIENT_ID falso; ese no cuenta como credencial real.
if (real.GOOGLE_CLIENT_ID.startsWith('cliente-de-pruebas')) real.GOOGLE_CLIENT_ID = '';

const hayCloudinary = Boolean(real.CLOUDINARY_CLOUD_NAME && real.CLOUDINARY_API_KEY && real.CLOUDINARY_API_SECRET);
const hayGoogle = Boolean(real.GOOGLE_CLIENT_ID && real.GOOGLE_ID_TOKEN);

if (hayCloudinary) {
  for (const c of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[c] = real[c];
  process.env.CLOUDINARY_FOLDER = real.CLOUDINARY_FOLDER || 'trackorder-pruebas';
  delete process.env.STORAGE_DRIVER;
}
if (real.GOOGLE_CLIENT_ID) process.env.GOOGLE_CLIENT_ID = real.GOOGLE_CLIENT_ID;

module.exports = { hayCloudinary, hayGoogle, googleIdToken: real.GOOGLE_ID_TOKEN };
