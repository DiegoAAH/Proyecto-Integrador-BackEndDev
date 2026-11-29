import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({ type: String, description: 'ID token (credential) que devuelve Google Identity Services' })
  @IsString()
  @IsNotEmpty()
  idToken;
}
