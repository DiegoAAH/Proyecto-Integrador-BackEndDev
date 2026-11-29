import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { EstadoPedido } from '../estado-pedido.enum';

export class CambiarEstadoDto {
  @ApiProperty({ enum: EstadoPedido })
  @IsEnum(EstadoPedido)
  estado;

  @ApiPropertyOptional({ type: String, description: 'Motivo o comentario (se guarda en el historial)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  detalle;
}
