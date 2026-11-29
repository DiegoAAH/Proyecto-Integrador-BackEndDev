/**
 * Plugin de Babel que solo usa Jest para los paquetes de NestJS 12 (publicados como ESM).
 * Jest los carga como CommonJS, así que:
 *  - `import.meta.url/dirname/filename` se reemplazan por sus equivalentes en CommonJS;
 *  - `const require = createRequire(import.meta.url)` se elimina, porque en CommonJS
 *    `require` ya existe y volver a declararlo rompe el módulo;
 *  - `import(x)` se convierte en `Promise.resolve().then(() => require(x))`, porque Jest
 *    (sin --experimental-vm-modules) no soporta import() dinámico.
 */
module.exports = function importMeta({ types: t, template }) {
  return {
    visitor: {
      VariableDeclarator(path) {
        const { id, init } = path.node;
        if (
          t.isIdentifier(id, { name: 'require' }) &&
          t.isCallExpression(init) &&
          t.isIdentifier(init.callee, { name: 'createRequire' })
        ) {
          if (path.parentPath.node.declarations.length === 1) path.parentPath.remove();
          else path.remove();
        }
      },
      CallExpression(path) {
        if (path.node.callee.type !== 'Import') return;
        path.replaceWith(template.expression.ast`Promise.resolve().then(() => require(${path.node.arguments[0]}))`);
      },
      MetaProperty(path) {
        const { parentPath } = path;
        if (!parentPath.isMemberExpression()) return;
        const prop = parentPath.node.property.name;
        if (prop === 'url') parentPath.replaceWith(template.expression.ast`require('url').pathToFileURL(__filename).href`);
        else if (prop === 'dirname') parentPath.replaceWith(t.identifier('__dirname'));
        else if (prop === 'filename') parentPath.replaceWith(t.identifier('__filename'));
      },
    },
  };
};
