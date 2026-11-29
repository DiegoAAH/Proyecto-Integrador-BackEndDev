import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ItemPedidoDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  productoId;

  @ApiProperty({ type: Number, example: 2, minimum: 1, maximum: 99 })
  @IsInt()
  @Min(1)
  @Max(99)
  cantidad;
}

export class CrearPedidoDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  tiendaId;

  @ApiProperty({ type: [ItemPedidoDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'El pedido debe tener al menos un producto' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ItemPedidoDto)
  items;

  @ApiPropertyOptional({ type: String, format: 'uuid', description: 'Dirección guardada del cliente' })
  @IsOptional()
  @IsUUID()
  direccionId;

  @ApiPropertyOptional({ type: String, description: 'Dirección escrita a mano (si no se usa direccionId)' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  direccionEntrega;

  @ApiPropertyOptional({ type: String, example: 'Sin cebolla' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notas;
}
