import { Bind, Body, Controller, Dependencies, Get, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { validar } from '../common/pipes/validar';
import { AuthService } from './auth.service';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginDto } from './dto/login.dto';
import { RegistroDto } from './dto/registro.dto';

@ApiTags('auth')
@Controller('auth')
@Dependencies(AuthService, ConfigService)
export class AuthController {
  constructor(authService, config) {
    this.authService = authService;
    this.config = config;
  }

  @Post('registro')
  @ApiBody({ type: RegistroDto })
  @Bind(Body(validar(RegistroDto)))
  registrar(dto) {
    return this.authService.registrar(dto);
  }

  @Post('login')
  @HttpCode(200)
  @ApiBody({ type: LoginDto })
  @Bind(Body(validar(LoginDto)))
  login(dto) {
    return this.authService.login(dto);
  }

  @Post('google')
  @HttpCode(200)
  @ApiBody({ type: GoogleLoginDto })
  @Bind(Body(validar(GoogleLoginDto)))
  loginConGoogle(dto) {
    return this.authService.loginConGoogle(dto);
  }

  /** El client ID es público; el front lo necesita para mostrar el botón de Google. */
  @Get('google/config')
  configuracionGoogle() {
    return { clientId: this.config.get('GOOGLE_CLIENT_ID') ?? null };
  }
}
