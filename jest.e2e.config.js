/** Pruebas de integración: levantan la API completa contra PostgreSQL (npm run test:e2e). */
const base = require('./jest.config');

module.exports = {
  ...base,
  roots: ['<rootDir>/test'],
  testRegex: '.*\\.e2e-spec\\.js$',
  setupFiles: ['<rootDir>/test/config/entorno.js'],
  testTimeout: 30000,
};
