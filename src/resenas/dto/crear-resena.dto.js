import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CrearResenaDto {
  @ApiProperty({ type: String, format: 'uuid', description: 'Pedido entregado que se califica' })
  @IsUUID()
  pedidoId;

  @ApiProperty({ type: Number, minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  calificacion;

  @ApiPropertyOptional({ type: String, example: 'Llegó a tiempo y calientito' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comentario;
}
