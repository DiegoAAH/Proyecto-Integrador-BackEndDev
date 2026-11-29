import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { EstadoIncidencia } from '../estado-pedido.enum';

export class ActualizarIncidenciaDto {
  @ApiPropertyOptional({ type: String, description: 'Solo quien la reportó, mientras siga abierta' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  descripcion;

  @ApiPropertyOptional({ enum: EstadoIncidencia, description: 'Vendedor dueño o admin' })
  @IsOptional()
  @IsEnum(EstadoIncidencia)
  estado;

  @ApiPropertyOptional({ type: String, description: 'Cómo se resolvió (vendedor dueño o admin)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolucion;
}
