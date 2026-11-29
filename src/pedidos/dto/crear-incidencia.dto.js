import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CrearIncidenciaDto {
  @ApiProperty({ type: String, example: 'El cliente no responde en el domicilio' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  descripcion;
}
