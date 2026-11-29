import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CrearDireccionDto {
  @ApiProperty({ type: String, example: 'Casa' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  alias;

  @ApiProperty({ type: String, example: 'Av. Vallarta 1234' })
  @IsString()
  @IsNotEmpty()
  calle;

  @ApiPropertyOptional({ type: String, example: 'Arcos Vallarta' })
  @IsOptional()
  @IsString()
  colonia;

  @ApiProperty({ type: String, example: 'Guadalajara' })
  @IsString()
  @IsNotEmpty()
  ciudad;

  @ApiProperty({ type: String, example: '44130', description: '5 dígitos' })
  @Matches(/^\d{5}$/, { message: 'codigoPostal debe tener 5 dígitos' })
  codigoPostal;

  @ApiPropertyOptional({ type: String, example: 'Portón negro' })
  @IsOptional()
  @IsString()
  referencias;

  @ApiPropertyOptional({ type: Boolean, default: false })
  @IsOptional()
  @IsBoolean()
  principal;
}
