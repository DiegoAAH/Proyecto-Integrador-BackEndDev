/**
 * Pruebas unitarias: src/**\/*.spec.js (npm test).
 * Las de integración usan jest.e2e.config.js (npm run test:e2e).
 *
 * NestJS 12 se publica como ESM; Jest lo carga como CommonJS, así que esos paquetes
 * pasan por un Babel mínimo (test/config/babel-esm-jest.cjs). El código del proyecto
 * usa la configuración normal de babel.config.json.
 */
// [\\/] acepta tanto "/" (Linux/macOS) como "\\" (Windows) en las rutas.
const ESM_EN_NODE_MODULES = ['@nestjs', 'uid', 'load-esm', 'file-type', 'strtok3', 'token-types', '@tokenizer', 'uint8array-extras', '@borewit'];

module.exports = {
  rootDir: __dirname,
  roots: ['<rootDir>/src'],
  testRegex: '.*\\.spec\\.js$',
  testEnvironment: 'node',
  transform: {
    '[\\\\/]node_modules[\\\\/].+\\.js$': [
      'babel-jest',
      {
        configFile: false,
        babelrc: false,
        plugins: [require.resolve('./test/config/babel-esm-jest.cjs'), '@babel/plugin-transform-modules-commonjs'],
      },
    ],
    '\\.js$': 'babel-jest',
  },
  transformIgnorePatterns: [`[\\\\/]node_modules[\\\\/](?!(${ESM_EN_NODE_MODULES.join('|')})[\\\\/])`],
  collectCoverageFrom: ['src/**/*.js', '!src/main.js', '!src/**/*.spec.js'],
};
