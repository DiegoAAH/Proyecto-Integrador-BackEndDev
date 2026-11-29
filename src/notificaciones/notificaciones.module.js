import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { NotificacionesGateway } from './notificaciones.gateway';

@Module({
  imports: [AuthModule, CatalogoModule],
  providers: [NotificacionesGateway],
})
export class NotificacionesModule {}
