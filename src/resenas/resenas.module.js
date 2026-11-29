import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { PedidosModule } from '../pedidos/pedidos.module';
import { Resena } from './resena.entity';
import { ResenasController } from './resenas.controller';
import { ResenasService } from './resenas.service';

@Module({
  imports: [TypeOrmModule.forFeature([Resena]), PedidosModule, CatalogoModule],
  controllers: [ResenasController],
  providers: [ResenasService],
})
export class ResenasModule {}
