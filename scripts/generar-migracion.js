/**
 * Genera una migración con la diferencia entre las entidades y la base: npm run db:generar -- <nombre>
 *
 * Primero aplica las migraciones existentes sobre una base de trabajo que se BORRA
 * (DB_NAME_MIGRACIONES, por defecto trackorder_migraciones; créala una vez con
 * docker compose exec db createdb -U trackorder trackorder_migraciones), luego compara contra
 * las entidades y escribe el SQL que falta en src/database/migraciones/<timestamp>-<nombre>.js.
 * Si no hay diferencias no escribe nada.
 */
import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crearDataSource } from '../src/database/data-source';

try {
  process.loadEnvFile('.env');
} catch {}

const nombre = (process.argv[2] ?? 'cambio').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const timestamp = Date.now();
const clase = `${nombre.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())}${timestamp}`;

const baseDeTrabajo = process.env.DB_NAME_MIGRACIONES ?? 'trackorder_migraciones';
const fuente = crearDataSource(
  { ...process.env, DATABASE_URL: undefined, DB_NAME: baseDeTrabajo },
  { dropSchema: true },
);

const llamada = ({ query, parameters }) =>
  `    await queryRunner.query(${JSON.stringify(query)}${parameters?.length ? `, ${JSON.stringify(parameters)}` : ''});`;

async function main() {
  await fuente.initialize();
  await fuente.runMigrations();
  const { upQueries, downQueries } = await fuente.driver.createSchemaBuilder().log();
  await fuente.destroy();
  if (!upQueries.length) {
    console.log('Las entidades y las migraciones coinciden: no hay nada que generar.');
    return;
  }
  const archivo = join('src', 'database', 'migraciones', `${timestamp}-${nombre}.js`);
  writeFileSync(
    archivo,
    [
      `/** Generada con npm run db:generar -- ${nombre}. Revisar el SQL antes de confirmarla. */`,
      `export class ${clase} {`,
      `  name = '${clase}';`,
      '',
      '  async up(queryRunner) {',
      ...upQueries.map(llamada),
      '  }',
      '',
      '  async down(queryRunner) {',
      ...[...downQueries].reverse().map(llamada),
      '  }',
      '}',
      '',
    ].join('\n'),
  );
  console.log(`Migración creada: ${archivo} (${upQueries.length} sentencias). Regístrala en src/database/migraciones/index.js.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
