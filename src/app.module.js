import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { DireccionesModule } from './direcciones/direcciones.module';
import { DivisasModule } from './divisas/divisas.module';
import { HealthController } from './health.controller';
import { NotificacionesModule } from './notificaciones/notificaciones.module';
import { PedidosModule } from './pedidos/pedidos.module';
import { ResenasModule } from './resenas/resenas.module';
import { UsuariosModule } from './usuarios/usuarios.module';

/** Opciones de PostgreSQL. DATABASE_URL (Render, RDS...) tiene prioridad sobre DB_HOST/DB_PORT/... */
export function opcionesBaseDeDatos(config) {
  const url = config.get('DATABASE_URL');
  const conexion = url
    ? { url }
    : {
        host: config.get('DB_HOST', 'localhost'),
        port: Number(config.get('DB_PORT', 5432)),
        username: config.get('DB_USER', 'trackorder'),
        password: config.get('DB_PASSWORD', 'trackorder'),
        database: config.get('DB_NAME', 'trackorder'),
      };
  return {
    type: 'postgres',
    ...conexion,
    ssl: config.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
    autoLoadEntities: true,
    synchronize: config.get('DB_SYNC') === 'true',
    // Solo en pruebas de integración: borra el esquema al arrancar para empezar limpio.
    dropSchema: config.get('DB_DROP_SCHEMA') === 'true',
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: opcionesBaseDeDatos }),
    EventEmitterModule.forRoot(),
    UsuariosModule,
    AuthModule,
    CatalogoModule,
    DireccionesModule,
    DivisasModule,
    PedidosModule,
    ResenasModule,
    NotificacionesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
