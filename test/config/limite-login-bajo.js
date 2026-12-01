/**
 * Se importa ANTES que ./utils/app en test/salud.e2e-spec.js: el límite de login se lee al crear
 * el módulo. Cada archivo de Jest tiene su propio process.env, así que no afecta a los demás.
 */
process.env.AUTH_RATE_LIMIT = '5';
