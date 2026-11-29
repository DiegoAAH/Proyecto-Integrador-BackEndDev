import { NotificacionesGateway } from './notificaciones.gateway';

describe('NotificacionesGateway (unitarias)', () => {
  test('envía cada evento solo a las salas involucradas', () => {
    const salas = NotificacionesGateway.salasPara({
      destinatarios: { clienteId: 'c1', tiendaId: 't1', propietarioId: 'v1', repartidorId: null },
      anteriorRepartidorId: 'r0',
    });
    expect(salas).toEqual(['admins', 'usuario:c1', 'tienda:t1', 'usuario:v1', 'usuario:r0']);
  });

  test('lee el token de auth, del encabezado Authorization o de la query', () => {
    expect(NotificacionesGateway.extraerToken({ handshake: { auth: { token: 'a' } } })).toBe('a');
    expect(NotificacionesGateway.extraerToken({ handshake: { headers: { authorization: 'Bearer b' } } })).toBe('b');
    expect(NotificacionesGateway.extraerToken({ handshake: { query: { token: 'c' } } })).toBe('c');
    expect(NotificacionesGateway.extraerToken({ handshake: {} })).toBeUndefined();
  });

  test('desconecta sockets con token inválido', async () => {
    const auth = { verificarToken: () => { throw new Error('jwt malformed'); } };
    const gateway = new NotificacionesGateway(auth, {});
    const cliente = { handshake: { auth: { token: 'x' } }, emit: jest.fn(), disconnect: jest.fn(), join: jest.fn() };
    await gateway.handleConnection(cliente);
    expect(cliente.emit).toHaveBeenCalledWith('error', { mensaje: 'Token inválido o ausente' });
    expect(cliente.disconnect).toHaveBeenCalledWith(true);
    expect(cliente.join).not.toHaveBeenCalled();
  });

  test('un vendedor entra a su sala de usuario y a las de sus tiendas', async () => {
    const auth = { verificarToken: () => ({ sub: 'v1', rol: 'vendedor', email: 'v@x.com' }) };
    const catalogo = { tiendasDeVendedor: jest.fn().mockResolvedValue(['t1', 't2']) };
    const gateway = new NotificacionesGateway(auth, catalogo);
    const cliente = { id: 's', handshake: { auth: { token: 'ok' } }, data: {}, emit: jest.fn(), join: jest.fn() };
    await gateway.handleConnection(cliente);
    expect(cliente.join).toHaveBeenCalledWith(['usuario:v1', 'tienda:t1', 'tienda:t2']);
  });
});
