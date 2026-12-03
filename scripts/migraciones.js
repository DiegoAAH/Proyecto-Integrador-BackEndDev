/**
 * npm run db:migrar     aplica las migraciones pendientes
 * npm run db:revertir   deshace la última migración aplicada
 *
 * Usa DATABASE_URL o DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME (y .env si existe).
 */
import 'reflect-metadata';
import { crearDataSource } from '../src/database/data-source';

try {
  process.loadEnvFile('.env');
} catch {}

async function main() {
  const accion = process.argv[2] ?? 'migrar';
  const fuente = await crearDataSource().initialize();
  try {
    if (accion === 'revertir') {
      await fuente.undoLastMigration();
      console.log('Última migración revertida.');
    } else {
      const aplicadas = await fuente.runMigrations({ transaction: 'each' });
      console.log(aplicadas.length ? `Aplicadas: ${aplicadas.map((m) => m.name).join(', ')}` : 'No hay migraciones pendientes.');
    }
  } finally {
    await fuente.destroy();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
