import { ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { GoogleTokenVerifier } from './google-token.verifier';

const config = (valores) => ({ get: (clave) => valores[clave] });

describe('Login con Google (unitarias)', () => {
  describe('GoogleTokenVerifier', () => {
    test('sin GOOGLE_CLIENT_ID responde 503', async () => {
      await expect(new GoogleTokenVerifier(config({})).verificar('x')).rejects.toThrow(ServiceUnavailableException);
    });

    test('pasa el client ID como audience y mapea el perfil', async () => {
      const verificador = new GoogleTokenVerifier(config({ GOOGLE_CLIENT_ID: 'mi-app' }));
      verificador.cliente.verifyIdToken = jest.fn().mockResolvedValue({
        getPayload: () => ({ sub: '123', email: 'ana@gmail.com', email_verified: true, name: 'Ana', picture: 'p.png' }),
      });
      await expect(verificador.verificar('tok')).resolves.toEqual({
        googleId: '123',
        email: 'ana@gmail.com',
        nombre: 'Ana',
        avatarUrl: 'p.png',
      });
      expect(verificador.cliente.verifyIdToken).toHaveBeenCalledWith({ idToken: 'tok', audience: 'mi-app' });
    });

    test('token rechazado por Google o email sin verificar → 401', async () => {
      const verificador = new GoogleTokenVerifier(config({ GOOGLE_CLIENT_ID: 'mi-app' }));
      verificador.cliente.verifyIdToken = jest.fn().mockRejectedValue(new Error('Wrong recipient'));
      await expect(verificador.verificar('tok')).rejects.toThrow(UnauthorizedException);

      verificador.cliente.verifyIdToken = jest.fn().mockResolvedValue({
        getPayload: () => ({ sub: '1', email: 'a@gmail.com', email_verified: false }),
      });
      await expect(verificador.verificar('tok')).rejects.toThrow(/email verificado/);
    });
  });

  describe('AuthService.loginConGoogle', () => {
    const jwt = { sign: jest.fn(() => 'jwt-propio') };
    const perfil = { googleId: '1', email: 'a@gmail.com', nombre: 'A' };

    test('emite nuestro JWT con el rol del usuario', async () => {
      const usuarios = { buscarOCrearConGoogle: jest.fn().mockResolvedValue({ id: 'u1', email: 'a@gmail.com', rol: 'cliente', activo: true }) };
      const servicio = new AuthService(usuarios, jwt, { verificar: jest.fn().mockResolvedValue(perfil) });
      const res = await servicio.loginConGoogle({ idToken: 'x' });
      expect(res.accessToken).toBe('jwt-propio');
      expect(jwt.sign).toHaveBeenCalledWith({ sub: 'u1', email: 'a@gmail.com', rol: 'cliente' });
    });

    test('una cuenta desactivada no entra aunque Google la valide', async () => {
      const usuarios = { buscarOCrearConGoogle: jest.fn().mockResolvedValue({ id: 'u1', activo: false }) };
      const servicio = new AuthService(usuarios, jwt, { verificar: jest.fn().mockResolvedValue(perfil) });
      await expect(servicio.loginConGoogle({ idToken: 'x' })).rejects.toThrow(ForbiddenException);
    });
  });
});
