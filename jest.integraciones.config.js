/**
 * Integraciones reales contra Cloudinary, Google y Frankfurter (npm run test:integraciones).
 * Necesita PostgreSQL de pruebas y credenciales reales; ver docs/integraciones.md.
 */
const e2e = require('./jest.e2e.config');

module.exports = {
  ...e2e,
  testRegex: 'integraciones-reales\.e2e-spec\.js$',
  testPathIgnorePatterns: ['/node_modules/'],
  testTimeout: 60000,
};
