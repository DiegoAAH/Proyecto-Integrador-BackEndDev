import {
  BadRequestException,
  ConflictException,
  Dependencies,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CatalogoService } from '../catalogo/catalogo.service';
import { EstadoPedido } from '../pedidos/estado-pedido.enum';
import { PedidosService } from '../pedidos/pedidos.service';
import { Rol } from '../usuarios/rol.enum';
import { Resena } from './resena.entity';

@Injectable()
@Dependencies(getRepositoryToken(Resena), PedidosService, CatalogoService)
export class ResenasService {
  constructor(resenas, pedidos, catalogo) {
    this.resenas = resenas;
    this.pedidos = pedidos;
    this.catalogo = catalogo;
  }

  /** Solo el cliente del pedido, una vez entregado y una sola vez por pedido. */
  async crear(dto, usuario) {
    const pedido = await this.pedidos.buscarConAcceso(dto.pedidoId, usuario);
    if (pedido.estado !== EstadoPedido.ENTREGADO) {
      throw new BadRequestException('Solo se pueden calificar pedidos entregados');
    }
    if (await this.resenas.existsBy({ pedidoId: pedido.id })) {
      throw new ConflictException('Ya calificaste este pedido');
    }
    return this.resenas.save(
      this.resenas.create({
        pedidoId: pedido.id,
        tiendaId: pedido.tiendaId,
        clienteId: usuario.id,
        calificacion: dto.calificacion,
        comentario: dto.comentario ?? null,
      }),
    );
  }

  /** Reseñas públicas de una tienda con su promedio. */
  async deTienda(tiendaId) {
    await this.catalogo.buscarTienda(tiendaId);
    const resenas = await this.resenas.find({
      where: { tiendaId },
      relations: { cliente: true },
      order: { creadoEn: 'DESC' },
    });
    const promedio = resenas.length
      ? Math.round((resenas.reduce((s, r) => s + r.calificacion, 0) / resenas.length) * 10) / 10
      : null;
    return {
      tiendaId,
      total: resenas.length,
      promedio,
      resenas: resenas.map(({ cliente, ...r }) => ({ ...r, cliente: { id: cliente.id, nombre: cliente.nombre } })),
    };
  }

  misResenas(usuario) {
    return this.resenas.find({ where: { clienteId: usuario.id }, order: { creadoEn: 'DESC' } });
  }

  async buscar(id) {
    const resena = await this.resenas.findOneBy({ id });
    if (!resena) throw new NotFoundException('Reseña no encontrada');
    return resena;
  }

  async actualizar(id, dto, usuario) {
    const resena = await this.buscar(id);
    if (resena.clienteId !== usuario.id) throw new ForbiddenException('Solo el autor puede editar su reseña');
    Object.assign(resena, dto);
    return this.resenas.save(resena);
  }

  /** El autor o un admin (moderación). */
  async eliminar(id, usuario) {
    const resena = await this.buscar(id);
    if (resena.clienteId !== usuario.id && usuario.rol !== Rol.ADMIN) {
      throw new ForbiddenException('No puedes eliminar esta reseña');
    }
    await this.resenas.remove(resena);
    return { eliminado: true };
  }
}
