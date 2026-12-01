import { BadRequestException, Dependencies, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CatalogoService } from '../catalogo/catalogo.service';
import { Rol } from '../usuarios/rol.enum';
import { ESTADOS_CERRADOS, EstadoIncidencia, EventosDominio, TipoEvento } from './estado-pedido.enum';
import { EventoPedido, Incidencia } from './pedido.entity';
import { PedidosService } from './pedidos.service';

/**
 * Incidencias de entrega. Las reporta el repartidor asignado (o un admin), las resuelve
 * el vendedor dueño de la tienda o un admin. Cada cambio queda también en el historial del pedido.
 */
@Injectable()
@Dependencies(DataSource, getRepositoryToken(Incidencia), PedidosService, CatalogoService)
export class IncidenciasService {
  constructor(dataSource, incidencias, pedidos, catalogo) {
    this.dataSource = dataSource;
    this.incidencias = incidencias;
    this.pedidos = pedidos;
    this.catalogo = catalogo;
  }

  async crear(pedidoId, dto, usuario) {
    const pedido = await this.pedidos.buscarConAcceso(pedidoId, usuario);
    if (ESTADOS_CERRADOS.includes(pedido.estado)) {
      throw new BadRequestException(`No se pueden reportar incidencias de un pedido ${pedido.estado}`);
    }
    const { incidencia, evento } = await this.dataSource.transaction(async (manager) => {
      const incidencia = await manager.save(
        manager.create(Incidencia, { pedidoId, reportadoPor: usuario.id, descripcion: dto.descripcion }),
      );
      const evento = await manager.save(
        manager.create(EventoPedido, {
          pedidoId,
          tipo: TipoEvento.INCIDENCIA,
          detalle: `Incidencia reportada: ${dto.descripcion}`,
          usuarioId: usuario.id,
        }),
      );
      return { incidencia, evento };
    });
    this.pedidos.publicar(EventosDominio.INCIDENCIA, pedido, evento, {
      incidenciaId: incidencia.id,
      accion: 'reportada',
    });
    return incidencia;
  }

  async listarDePedido(pedidoId, usuario) {
    await this.pedidos.buscarConAcceso(pedidoId, usuario);
    return this.incidencias.find({ where: { pedidoId }, order: { creadoEn: 'DESC' } });
  }

  /** Bandeja de incidencias: admin todas, vendedor las de sus tiendas, repartidor las que reportó. */
  async listar(estado, usuario) {
    const consulta = this.incidencias
      .createQueryBuilder('i')
      .innerJoin('i.pedido', 'p')
      .orderBy('i.creado_en', 'DESC');
    if (estado) consulta.andWhere('i.estado = :estado', { estado });
    if (usuario.rol === Rol.REPARTIDOR) consulta.andWhere('i.reportado_por = :id', { id: usuario.id });
    if (usuario.rol === Rol.VENDEDOR) {
      const tiendas = await this.catalogo.tiendasDeVendedor(usuario.id);
      if (!tiendas.length) return [];
      consulta.andWhere('p.tienda_id IN (:...tiendas)', { tiendas });
    }
    return consulta.getMany();
  }

  async buscar(id, usuario) {
    const incidencia = await this.incidencias.findOneBy({ id });
    if (!incidencia) throw new NotFoundException('Incidencia no encontrada');
    const pedido = await this.pedidos.buscarConAcceso(incidencia.pedidoId, usuario);
    return { incidencia, pedido };
  }

  async actualizar(id, dto, usuario) {
    const { incidencia, pedido } = await this.buscar(id, usuario);
    const esAutor = incidencia.reportadoPor === usuario.id;
    const puedeResolver = usuario.rol === Rol.ADMIN || usuario.rol === Rol.VENDEDOR;

    if (dto.descripcion !== undefined) {
      if (!esAutor) throw new ForbiddenException('Solo quien reportó la incidencia puede editar la descripción');
      if (incidencia.estado !== EstadoIncidencia.ABIERTA) {
        throw new BadRequestException('La incidencia ya está resuelta');
      }
      incidencia.descripcion = dto.descripcion;
    }
    const estadoAnterior = incidencia.estado;
    if (dto.estado !== undefined || dto.resolucion !== undefined) {
      if (!puedeResolver) throw new ForbiddenException('Solo el vendedor o un administrador resuelven incidencias');
      if (dto.resolucion !== undefined) incidencia.resolucion = dto.resolucion;
      if (dto.estado !== undefined) incidencia.estado = dto.estado;
      if (incidencia.estado === EstadoIncidencia.RESUELTA && !incidencia.resolucion?.trim()) {
        throw new BadRequestException('Indica la resolución para cerrar la incidencia');
      }
    }

    // Solo el paso abierta → resuelta deja evento y avisa; repetir "resuelta" no duplica el historial.
    const seResolvio = estadoAnterior !== EstadoIncidencia.RESUELTA && incidencia.estado === EstadoIncidencia.RESUELTA;
    const { guardada, evento } = await this.dataSource.transaction(async (manager) => {
      const guardada = await manager.save(incidencia);
      const evento = seResolvio
        ? await manager.save(
            manager.create(EventoPedido, {
              pedidoId: incidencia.pedidoId,
              tipo: TipoEvento.INCIDENCIA,
              detalle: `Incidencia resuelta: ${incidencia.resolucion}`,
              usuarioId: usuario.id,
            }),
          )
        : null;
      return { guardada, evento };
    });
    if (evento) {
      this.pedidos.publicar(EventosDominio.INCIDENCIA, pedido, evento, { incidenciaId: id, accion: 'resuelta' });
    }
    return guardada;
  }

  /** Quien la reportó puede retirarla mientras siga abierta; el admin siempre. */
  async eliminar(id, usuario) {
    const { incidencia } = await this.buscar(id, usuario);
    const esAutor = incidencia.reportadoPor === usuario.id;
    if (usuario.rol !== Rol.ADMIN && !(esAutor && incidencia.estado === EstadoIncidencia.ABIERTA)) {
      throw new ForbiddenException('No puedes eliminar esta incidencia');
    }
    await this.incidencias.remove(incidencia);
    return { eliminado: true };
  }
}
