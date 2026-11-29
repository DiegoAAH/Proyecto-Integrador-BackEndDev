import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ActualizarTiendaDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  nombre;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  descripcion;

  @ApiPropertyOptional({ type: Boolean, description: 'false da de baja la tienda (baja lógica)' })
  @IsOptional()
  @IsBoolean()
  activa;
}
