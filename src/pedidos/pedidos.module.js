import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { DireccionesModule } from '../direcciones/direcciones.module';
import { DivisasModule } from '../divisas/divisas.module';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { IncidenciasController } from './incidencias.controller';
import { IncidenciasService } from './incidencias.service';
import { DetallePedido, EventoPedido, Incidencia, Pedido } from './pedido.entity';
import { PedidosController } from './pedidos.controller';
import { PedidosService } from './pedidos.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Pedido, DetallePedido, EventoPedido, Incidencia]),
    CatalogoModule,
    UsuariosModule,
    DireccionesModule,
    DivisasModule,
  ],
  controllers: [PedidosController, IncidenciasController],
  providers: [PedidosService, IncidenciasService],
  exports: [PedidosService],
})
export class PedidosModule {}
