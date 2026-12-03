import { DataSource } from 'typeorm';
import { ENTIDADES } from './entidades';
import { MIGRACIONES } from './migraciones';

/**
 * DataSource fuera de Nest, para los comandos de migraciones (npm run db:migrar / db:revertir)
 * y sus pruebas. Lee la misma configuración que la API: DATABASE_URL o DB_HOST, DB_PORT...
 */
export function crearDataSource(env = process.env, extra = {}) {
  const conexion = env.DATABASE_URL
    ? { url: env.DATABASE_URL }
    : {
        host: env.DB_HOST ?? 'localhost',
        port: Number(env.DB_PORT ?? 5432),
        username: env.DB_USER ?? 'trackorder',
        password: env.DB_PASSWORD ?? 'trackorder',
        database: env.DB_NAME ?? 'trackorder',
      };
  return new DataSource({
    type: 'postgres',
    ...conexion,
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    entities: ENTIDADES,
    migrations: MIGRACIONES,
    logging: false,
    ...extra,
  });
}
