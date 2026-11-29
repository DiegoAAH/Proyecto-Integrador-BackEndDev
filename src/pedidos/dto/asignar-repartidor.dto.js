import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AsignarRepartidorDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  repartidorId;
}
