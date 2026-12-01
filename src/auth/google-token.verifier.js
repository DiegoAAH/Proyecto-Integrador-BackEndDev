import { Dependencies, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

/**
 * Verifica en el backend el ID token que entrega Google Identity Services al navegador.
 * Comprueba firma, expiración, emisor y que el token se haya emitido para nuestro
 * GOOGLE_CLIENT_ID; nunca se confía en los datos del usuario que envíe el cliente.
 *
 * Está separado de AuthService para poder sustituirlo en las pruebas.
 */
@Injectable()
@Dependencies(ConfigService)
export class GoogleTokenVerifier {
  constructor(config) {
    this.clientId = config.get('GOOGLE_CLIENT_ID');
    this.cliente = new OAuth2Client(this.clientId);
    /** Último ID token real verificado desde que arrancó el proceso (evidencia en /api/health/integraciones). */
    this.ultimaVerificacion = null;
  }

  /** Devuelve { googleId, email, nombre, avatarUrl } o lanza 401. */
  async verificar(idToken) {
    if (!this.clientId) {
      throw new ServiceUnavailableException('El inicio de sesión con Google no está configurado (GOOGLE_CLIENT_ID)');
    }
    let payload;
    try {
      const ticket = await this.cliente.verifyIdToken({ idToken, audience: this.clientId });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Token de Google inválido');
    }
    if (!payload?.sub || !payload.email || payload.email_verified === false) {
      throw new UnauthorizedException('La cuenta de Google no tiene un email verificado');
    }
    this.ultimaVerificacion = { fecha: new Date().toISOString(), emisor: payload.iss, dominio: payload.email.split('@')[1] };
    return { googleId: payload.sub, email: payload.email, nombre: payload.name, avatarUrl: payload.picture };
  }

  /**
   * Estado de la integración. Con verificar=true descarga las llaves públicas de Google con las
   * que se valida la firma de los ID tokens (la misma llamada que hace verifyIdToken).
   * Validar un login completo requiere un ID token real: ver docs/integraciones.md.
   */
  async diagnostico({ verificar = false } = {}) {
    if (!this.clientId) {
      return { modo: 'deshabilitado', real: false, detalle: 'Sin GOOGLE_CLIENT_ID: POST /api/auth/google responde 503' };
    }
    const base = { modo: 'google', real: true, clientId: this.clientId, ultimaVerificacion: this.ultimaVerificacion };
    if (!verificar) return base;
    const inicio = Date.now();
    try {
      const { certs } = await this.cliente.getFederatedSignonCertsAsync();
      const llaves = Object.keys(certs ?? {}).length;
      return { ...base, verificacion: { ok: llaves > 0, ms: Date.now() - inicio, detalle: `${llaves} llaves públicas de Google` } };
    } catch (error) {
      return { ...base, verificacion: { ok: false, ms: Date.now() - inicio, detalle: error.message } };
    }
  }
}
