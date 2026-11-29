import {
  BadRequestException,
  ConflictException,
  Dependencies,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, In, Not } from 'typeorm';
import { CatalogoService } from '../catalogo/catalogo.service';
import { formatearDireccion } from '../direcciones/direccion.entity';
import { DireccionesService } from '../direcciones/direcciones.service';
import { DivisasService } from '../divisas/divisas.service';
import { Rol } from '../usuarios/rol.enum';
import { UsuariosService } from '../usuarios/usuarios.service';
import {
  ESTADOS_ASIGNABLES,
  ESTADOS_CERRADOS,
  EstadoPedido,
  EventosDominio,
  TipoEvento,
} from './estado-pedido.enum';
import { estadosSiguientes, validarTransicion } from './maquina-estados';
import { EventoPedido, Pedido } from './pedido.entity';

export const CANTIDAD_MAXIMA_POR_PRODUCTO = 99;

/**
 * Checkout, máquina de estados, asignación de repartidor e historial.
 *
 * Regla del monolito modular: cada cambio se guarda junto con su EventoPedido en una sola
 * transacción y, solo después de confirmarla, se publica un evento de dominio. Este módulo
 * no conoce al de notificaciones; solo publica eventos.
 */
@Injectable()
@Dependencies(
  DataSource,
  getRepositoryToken(Pedido),
  getRepositoryToken(EventoPedido),
  CatalogoService,
  UsuariosService,
  DireccionesService,
  DivisasService,
  EventEmitter2,
)
export class PedidosService {
  constructor(dataSource, pedidos, eventos, catalogo, usuarios, direcciones, divisas, bus) {
    this.dataSource = dataSource;
    this.pedidos = pedidos;
    this.eventos = eventos;
    this.catalogo = catalogo;
    this.usuarios = usuarios;
    this.direcciones = direcciones;
    this.divisas = divisas;
    this.bus = bus;
  }

  // ---- Checkout ----

  async crear(dto, usuario) {
    const tienda = await this.catalogo.buscarTienda(dto.tiendaId);
    if (!tienda.activa) throw new BadRequestException('La tienda no está recibiendo pedidos');

    const direccionEntrega = await this.resolverDireccion(dto, usuario);
    const detalles = await this.armarDetalles(dto.items, tienda.id);
    const totalCentavos = detalles.reduce((suma, d) => suma + d.subtotalCentavos, 0);

    const pedido = await this.dataSource.transaction(async (manager) => {
      const guardado = await manager.save(
        manager.create(Pedido, {
          clienteId: usuario.id,
          tiendaId: tienda.id,
          estado: EstadoPedido.CREADO,
          total: totalCentavos / 100,
          direccionEntrega,
          notas: dto.notas ?? null,
          detalles: detalles.map(({ subtotalCentavos, ...d }) => d),
        }),
      );
      const evento = await manager.save(
        manager.create(EventoPedido, {
          pedidoId: guardado.id,
          tipo: TipoEvento.CREADO,
          estadoNuevo: EstadoPedido.CREADO,
          detalle: `Pedido creado con ${detalles.length} producto(s)`,
          usuarioId: usuario.id,
        }),
      );
      return { guardado, evento };
    });

    this.publicar(EventosDominio.CREADO, { ...pedido.guardado, tienda }, pedido.evento);
    return this.detalle(pedido.guardado.id, usuario);
  }

  async resolverDireccion(dto, usuario) {
    if (dto.direccionId) {
      return formatearDireccion(await this.direcciones.buscarPropia(dto.direccionId, usuario.id));
    }
    if (dto.direccionEntrega?.trim()) return dto.direccionEntrega.trim();
    throw new BadRequestException('Indica direccionId o direccionEntrega');
  }

  /**
   * Junta productos repetidos, valida que existan, sean de la tienda y estén disponibles,
   * y copia nombre y precio. Los importes se calculan en centavos para evitar errores de redondeo.
   */
  async armarDetalles(items, tiendaId) {
    const cantidades = new Map();
    for (const { productoId, cantidad } of items) {
      cantidades.set(productoId, (cantidades.get(productoId) ?? 0) + cantidad);
    }
    const productos = await this.catalogo.buscarProductosPorIds([...cantidades.keys()]);
    const porId = new Map(productos.map((p) => [p.id, p]));

    return [...cantidades].map(([productoId, cantidad]) => {
      const producto = porId.get(productoId);
      if (!producto) throw new NotFoundException(`Producto no encontrado: ${productoId}`);
      if (producto.tiendaId !== tiendaId) {
        throw new BadRequestException(`"${producto.nombre}" no pertenece a esta tienda`);
      }
      if (!producto.disponible) throw new BadRequestException(`"${producto.nombre}" ya no está disponible`);
      if (cantidad > CANTIDAD_MAXIMA_POR_PRODUCTO) {
        throw new BadRequestException(`Máximo ${CANTIDAD_MAXIMA_POR_PRODUCTO} piezas de "${producto.nombre}"`);
      }
      const precioCentavos = Math.round(producto.precio * 100);
      return {
        productoId,
        nombreProducto: producto.nombre,
        precioUnitario: precioCentavos / 100,
        cantidad,
        subtotal: (precioCentavos * cantidad) / 100,
        subtotalCentavos: precioCentavos * cantidad,
      };
    });
  }

  // ---- Consulta ----

  /** Pedidos visibles según el rol: cliente los suyos, vendedor los de sus tiendas, repartidor los asignados. */
  async listar(filtro, usuario) {
    const where = {};
    if (usuario.rol === Rol.CLIENTE) where.clienteId = usuario.id;
    if (usuario.rol === Rol.REPARTIDOR) where.repartidorId = usuario.id;
    if (usuario.rol === Rol.VENDEDOR) {
      const tiendas = await this.catalogo.tiendasDeVendedor(usuario.id);
      if (!tiendas.length) return [];
      where.tiendaId = In(tiendas);
    }
    if (filtro.estado) where.estado = filtro.estado;
    else if (filtro.activos === 'true') where.estado = Not(In(ESTADOS_CERRADOS));

    return this.pedidos.find({
      where,
      relations: { tienda: true, detalles: true },
      order: { creadoEn: 'DESC' },
    });
  }

  /** Busca el pedido y lanza 404/403 si no existe o el usuario no tiene acceso. */
  async buscarConAcceso(id, usuario) {
    const pedido = await this.pedidos.findOne({ where: { id }, relations: { tienda: true, detalles: true } });
    if (!pedido) throw new NotFoundException('Pedido no encontrado');
    if (!PedidosService.tieneAcceso(pedido, usuario)) {
      throw new ForbiddenException('No tienes acceso a este pedido');
    }
    return pedido;
  }

  static tieneAcceso(pedido, usuario) {
    switch (usuario.rol) {
      case Rol.ADMIN:
        return true;
      case Rol.CLIENTE:
        return pedido.clienteId === usuario.id;
      case Rol.VENDEDOR:
        return pedido.tienda?.propietarioId === usuario.id;
      case Rol.REPARTIDOR:
        return pedido.repartidorId === usuario.id;
      default:
        return false;
    }
  }

  /** Detalle del pedido más los estados a los que este usuario puede moverlo. */
  async detalle(id, usuario) {
    const pedido = await this.buscarConAcceso(id, usuario);
    return { ...pedido, transicionesDisponibles: estadosSiguientes(pedido.estado, usuario.rol) };
  }

  async historial(id, usuario) {
    await this.buscarConAcceso(id, usuario);
    return this.eventos.find({ where: { pedidoId: id }, order: { fecha: 'ASC' } });
  }

  /** Total del pedido convertido a otra moneda con el tipo de cambio del día (API externa). */
  async totalEnMoneda(id, moneda, usuario) {
    const pedido = await this.buscarConAcceso(id, usuario);
    const conversion = await this.divisas.convertir(pedido.total, 'MXN', moneda);
    return { pedidoId: pedido.id, ...conversion };
  }

  // ---- Cambios ----

  async cambiarEstado(id, dto, usuario) {
    const pedido = await this.buscarConAcceso(id, usuario);
    const anterior = pedido.estado;
    validarTransicion(anterior, dto.estado, usuario.rol);
    if (dto.estado === EstadoPedido.EN_CAMINO && !pedido.repartidorId) {
      throw new BadRequestException('El pedido no tiene repartidor asignado');
    }

    const evento = await this.dataSource.transaction(async (manager) => {
      // Solo actualiza si nadie lo cambió entre la lectura y la escritura.
      const resultado = await manager.update(Pedido, { id, estado: anterior }, { estado: dto.estado });
      if (!resultado.affected) {
        throw new ConflictException('El pedido cambió de estado mientras tanto; vuelve a consultarlo');
      }
      return manager.save(
        manager.create(EventoPedido, {
          pedidoId: id,
          tipo: TipoEvento.ESTADO_CAMBIADO,
          estadoAnterior: anterior,
          estadoNuevo: dto.estado,
          detalle: dto.detalle ?? null,
          usuarioId: usuario.id,
        }),
      );
    });

    pedido.estado = dto.estado;
    this.publicar(EventosDominio.ESTADO_CAMBIADO, pedido, evento);
    return this.detalle(id, usuario);
  }

  async asignarRepartidor(id, dto, usuario) {
    const pedido = await this.buscarConAcceso(id, usuario);
    if (!ESTADOS_ASIGNABLES.includes(pedido.estado)) {
      throw new BadRequestException(`No se puede asignar repartidor a un pedido ${pedido.estado}`);
    }
    const repartidor = await this.usuarios.buscarActivoConRol(dto.repartidorId, Rol.REPARTIDOR);
    const anteriorRepartidorId = pedido.repartidorId;

    const evento = await this.dataSource.transaction(async (manager) => {
      await manager.update(Pedido, { id }, { repartidorId: repartidor.id });
      return manager.save(
        manager.create(EventoPedido, {
          pedidoId: id,
          tipo: TipoEvento.ASIGNADO,
          detalle: `Repartidor asignado: ${repartidor.nombre}`,
          usuarioId: usuario.id,
        }),
      );
    });

    pedido.repartidorId = repartidor.id;
    this.publicar(EventosDominio.ASIGNADO, pedido, evento, { anteriorRepartidorId });
    return this.detalle(id, usuario);
  }

  // ---- Eventos de dominio ----

  /**
   * Publica un evento en el bus interno. El payload incluye los destinatarios para que
   * el módulo de notificaciones sepa a qué salas enviarlo sin consultar la base de datos.
   */
  publicar(nombre, pedido, evento, extra = {}) {
    this.bus.emit(nombre, {
      evento: nombre,
      eventoId: evento.id,
      pedidoId: pedido.id,
      estado: pedido.estado,
      estadoAnterior: evento.estadoAnterior ?? null,
      estadoNuevo: evento.estadoNuevo ?? null,
      detalle: evento.detalle ?? null,
      usuarioId: evento.usuarioId,
      fecha: evento.fecha,
      destinatarios: {
        clienteId: pedido.clienteId,
        tiendaId: pedido.tiendaId,
        propietarioId: pedido.tienda?.propietarioId ?? null,
        repartidorId: pedido.repartidorId ?? null,
      },
      ...extra,
    });
  }
}
