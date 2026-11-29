import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { EstadoPedido } from '../estado-pedido.enum';

export class FiltroPedidosDto {
  @ApiPropertyOptional({ enum: EstadoPedido })
  @IsOptional()
  @IsEnum(EstadoPedido)
  estado;

  @ApiPropertyOptional({ type: String, enum: ['true', 'false'], description: 'true: solo pedidos no cerrados' })
  @IsOptional()
  @IsIn(['true', 'false'])
  activos;
}
