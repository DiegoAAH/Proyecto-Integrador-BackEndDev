import { Bind, Controller, Dependencies, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { AlmacenamientoService } from './archivos/almacenamiento.service';
import { GoogleTokenVerifier } from './auth/google-token.verifier';
import { Roles } from './common/decorators/roles.decorator';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { DivisasService } from './divisas/divisas.service';
import { Rol } from './usuarios/rol.enum';

@ApiTags('salud')
@Controller('health')
@Dependencies(DataSource, AlmacenamientoService, GoogleTokenVerifier, DivisasService)
export class HealthController {
  constructor(dataSource, almacenamiento, google, divisas) {
    this.dataSource = dataSource;
    this.almacenamiento = almacenamiento;
    this.google = google;
    this.divisas = divisas;
  }

  /** Público y ligero (lo usa el health check de Render y Docker): 503 si la base de datos no responde. */
  @Get()
  @Bind(Res({ passthrough: true }))
  async estado(res) {
    const baseDeDatos = await this.dataSource
      .query('SELECT 1')
      .then(() => 'ok')
      .catch(() => 'sin_conexion');
    if (baseDeDatos !== 'ok') res.status(503);
    return {
      estado: baseDeDatos === 'ok' ? 'ok' : 'degradado',
      baseDeDatos,
      entorno: process.env.NODE_ENV ?? 'development',
      uptimeSegundos: Math.round(process.uptime()),
      fecha: new Date().toISOString(),
    };
  }

  /**
   * Qué integraciones externas están conectadas a un servicio real y cuáles están en modo local.
   * Con ?verificar=true hace una llamada real a cada servicio externo configurado.
   * Solo para administradores: revela qué proveedores usa el despliegue.
   */
  @Get('integraciones')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.ADMIN)
  @ApiQuery({ name: 'verificar', required: false, type: Boolean })
  @Bind(Query('verificar'))
  async integraciones(verificar) {
    const opciones = { verificar: verificar === 'true' };
    const [cloudinary, google, frankfurter] = await Promise.all([
      this.almacenamiento.diagnostico(opciones),
      this.google.diagnostico(opciones),
      this.divisas.diagnostico(opciones),
    ]);
    return {
      fecha: new Date().toISOString(),
      entorno: process.env.NODE_ENV ?? 'development',
      verificado: opciones.verificar,
      integraciones: { cloudinary, google, frankfurter },
    };
  }
}
