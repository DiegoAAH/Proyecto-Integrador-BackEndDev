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
    return { googleId: payload.sub, email: payload.email, nombre: payload.name, avatarUrl: payload.picture };
  }
}
