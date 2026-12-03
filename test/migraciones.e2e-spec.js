/**
 * Integración: las migraciones crean exactamente el esquema de las entidades, se pueden
 * revertir y la base resultante respeta llaves foráneas y enums.
 */
import { crearDataSource } from '../src/database/data-source';
import { MIGRACIONES } from '../src/database/migraciones';

const TABLAS = ['usuario', 'tienda', 'producto', 'direccion', 'pedido', 'detalle_pedido', 'evento_pedido', 'incidencia', 'resena'];

describe('Migraciones (integración)', () => {
  let fuente;

  beforeAll(async () => {
    fuente = await crearDataSource(process.env, { dropSchema: true }).initialize();
  });

  afterAll(() => fuente?.destroy());

  const tablas = async () =>
    (await fuente.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")).map(
      (f) => f.table_name,
    );

  test('sobre una base vacía aplican todas las migraciones y crean las 9 tablas', async () => {
    const aplicadas = await fuente.runMigrations({ transaction: 'each' });
    expect(aplicadas.map((m) => m.name)).toEqual(MIGRACIONES.map((M) => new M().name));
    expect(await tablas()).toEqual(expect.arrayContaining([...TABLAS, 'migrations']));
  });

  test('el esquema resultante coincide con las entidades (no queda nada por sincronizar)', async () => {
    const { upQueries } = await fuente.driver.createSchemaBuilder().log();
    expect(upQueries.map((q) => q.query)).toEqual([]);
  });

  test('correrlas de nuevo no hace nada', async () => {
    await expect(fuente.runMigrations()).resolves.toEqual([]);
  });

  test('revertir deja la base sin tablas del sistema y se pueden volver a aplicar', async () => {
    for (let i = 0; i < MIGRACIONES.length; i += 1) await fuente.undoLastMigration({ transaction: 'each' });
    const restantes = await tablas();
    expect(restantes.filter((t) => TABLAS.includes(t))).toEqual([]);
    await fuente.runMigrations({ transaction: 'each' });
    expect(await tablas()).toEqual(expect.arrayContaining(TABLAS));
  });

  test('la base migrada guarda datos con sus llaves foráneas y enums', async () => {
    const [usuario] = await fuente.query(
      "INSERT INTO usuario (nombre, email, password_hash, rol) VALUES ('Ana', 'ana@migracion.test', 'x', 'vendedor') RETURNING id",
    );
    const [tienda] = await fuente.query("INSERT INTO tienda (nombre, propietario_id) VALUES ('Panadería', $1) RETURNING id", [
      usuario.id,
    ]);
    expect(tienda.id).toEqual(expect.any(String));
    await expect(
      fuente.query("INSERT INTO tienda (nombre, propietario_id) VALUES ('Huérfana', '00000000-0000-4000-8000-000000000000')"),
    ).rejects.toThrow(/foreign key/);
    await expect(fuente.query("UPDATE usuario SET rol = 'superusuario' WHERE id = $1", [usuario.id])).rejects.toThrow(
      /enum/,
    );
  });
});
