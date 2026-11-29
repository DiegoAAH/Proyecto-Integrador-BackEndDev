import { Dependencies, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { AuthService } from '../auth/auth.service';
import { CatalogoService } from '../catalogo/catalogo.service';
import { EventosDominio } from '../pedidos/estado-pedido.enum';
import { Rol } from '../usuarios/rol.enum';

export const SALA_ADMINS = 'admins';
export const salaUsuario = (id) => `usuario:${id}`;
export const salaTienda = (id) => `tienda:${id}`;

/**
 * Canal en tiempo real (Socket.IO, namespace /tiempo-real).
 *
 * Al conectarse, el cliente manda su JWT en `auth.token` (o en el encabezado Authorization).
 * El gateway lo valida y mete el socket en sus salas: usuario:{id}, tienda:{id} de cada tienda
 * del vendedor, y "admins". Después escucha los eventos de dominio del módulo de pedidos y
 * reenvía cada uno solo a las salas que les corresponden.
 */
@WebSocketGateway({ namespace: '/tiempo-real', cors: { origin: '*' } })
@Dependencies(AuthService, CatalogoService)
export class NotificacionesGateway {
  logger = new Logger(NotificacionesGateway.name);

  @WebSocketServer()
  server;

  constructor(auth, catalogo) {
    this.auth = auth;
    this.catalogo = catalogo;
  }

  static extraerToken(cliente) {
    const { auth = {}, headers = {}, query = {} } = cliente.handshake ?? {};
    const bearer = headers.authorization?.startsWith('Bearer ') ? headers.authorization.slice(7) : undefined;
    return auth.token ?? bearer ?? query.token;
  }

  async handleConnection(cliente) {
    let usuario;
    try {
      const payload = this.auth.verificarToken(NotificacionesGateway.extraerToken(cliente));
      usuario = { id: payload.sub, rol: payload.rol, email: payload.email };
    } catch {
      cliente.emit('error', { mensaje: 'Token inválido o ausente' });
      cliente.disconnect(true);
      return;
    }

    const salas = [salaUsuario(usuario.id)];
    if (usuario.rol === Rol.ADMIN) salas.push(SALA_ADMINS);
    if (usuario.rol === Rol.VENDEDOR) {
      const tiendas = await this.catalogo.tiendasDeVendedor(usuario.id);
      salas.push(...tiendas.map(salaTienda));
    }
    cliente.data.usuario = usuario;
    await cliente.join(salas);
    cliente.emit('conectado', { usuarioId: usuario.id, rol: usuario.rol, salas });
    this.logger.log(`Socket ${cliente.id} conectado como ${usuario.email} (${salas.join(', ')})`);
  }

  /** Salas que deben recibir un evento de pedido. */
  static salasPara(evento) {
    const d = evento.destinatarios ?? {};
    return [
      SALA_ADMINS,
      d.clienteId && salaUsuario(d.clienteId),
      d.tiendaId && salaTienda(d.tiendaId),
      d.propietarioId && salaUsuario(d.propietarioId),
      d.repartidorId && salaUsuario(d.repartidorId),
      evento.anteriorRepartidorId && salaUsuario(evento.anteriorRepartidorId),
    ].filter(Boolean);
  }

  /** Socket.IO no repite el mensaje a un socket que esté en varias de las salas. */
  reenviar(evento) {
    if (!this.server) return;
    const { destinatarios, ...publico } = evento;
    this.server.to(NotificacionesGateway.salasPara(evento)).emit(evento.evento, publico);
  }

  @OnEvent(EventosDominio.CREADO)
  alCrear(evento) {
    this.reenviar(evento);
  }

  @OnEvent(EventosDominio.ESTADO_CAMBIADO)
  alCambiarEstado(evento) {
    this.reenviar(evento);
  }

  @OnEvent(EventosDominio.ASIGNADO)
  alAsignar(evento) {
    this.reenviar(evento);
  }

  @OnEvent(EventosDominio.INCIDENCIA)
  alReportarIncidencia(evento) {
    this.reenviar(evento);
  }
}
