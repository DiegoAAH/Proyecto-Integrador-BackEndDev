import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Producto } from '../catalogo/producto.entity';
import { Tienda } from '../catalogo/tienda.entity';
import { numericTransformer } from '../common/utils/numeric.transformer';
import { Usuario } from '../usuarios/usuario.entity';
import { EstadoIncidencia, EstadoPedido, TipoEvento } from './estado-pedido.enum';

@Entity('pedido')
export class Pedido {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ name: 'cliente_id', type: 'uuid' })
  clienteId;

  @ManyToOne(() => Usuario)
  @JoinColumn({ name: 'cliente_id' })
  cliente;

  @Column({ name: 'tienda_id', type: 'uuid' })
  tiendaId;

  @ManyToOne(() => Tienda)
  @JoinColumn({ name: 'tienda_id' })
  tienda;

  @Column({ name: 'repartidor_id', type: 'uuid', nullable: true })
  repartidorId;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'repartidor_id' })
  repartidor;

  @Column({ type: 'enum', enum: EstadoPedido, enumName: 'estado_pedido', default: EstadoPedido.CREADO })
  estado;

  @Column({ type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer })
  total;

  @Column({ name: 'direccion_entrega', type: 'varchar' })
  direccionEntrega;

  @Column({ type: 'text', nullable: true })
  notas;

  @OneToMany(() => DetallePedido, (detalle) => detalle.pedido, { cascade: ['insert'] })
  detalles;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn;
}

/** Copia del producto al momento de la compra, para que el pedido no cambie si se edita el producto. */
@Entity('detalle_pedido')
export class DetallePedido {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ name: 'pedido_id', type: 'uuid' })
  pedidoId;

  @ManyToOne(() => Pedido, (pedido) => pedido.detalles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pedido_id' })
  pedido;

  @Column({ name: 'producto_id', type: 'uuid' })
  productoId;

  @ManyToOne(() => Producto)
  @JoinColumn({ name: 'producto_id' })
  producto;

  @Column({ name: 'nombre_producto', type: 'varchar' })
  nombreProducto;

  @Column({ name: 'precio_unitario', type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer })
  precioUnitario;

  @Column({ type: 'int' })
  cantidad;

  @Column({ type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer })
  subtotal;
}

/** Historial auditable del pedido. Se inserta en la misma transacción que el cambio. */
@Entity('evento_pedido')
export class EventoPedido {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ name: 'pedido_id', type: 'uuid' })
  pedidoId;

  @ManyToOne(() => Pedido, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pedido_id' })
  pedido;

  @Column({ type: 'enum', enum: TipoEvento, enumName: 'tipo_evento' })
  tipo;

  @Column({ name: 'estado_anterior', type: 'enum', enum: EstadoPedido, enumName: 'estado_pedido', nullable: true })
  estadoAnterior;

  @Column({ name: 'estado_nuevo', type: 'enum', enum: EstadoPedido, enumName: 'estado_pedido', nullable: true })
  estadoNuevo;

  @Column({ type: 'text', nullable: true })
  detalle;

  @Column({ name: 'usuario_id', type: 'uuid', nullable: true })
  usuarioId;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'usuario_id' })
  usuario;

  @CreateDateColumn({ type: 'timestamptz' })
  fecha;
}

/** Problema reportado durante la entrega (dirección incorrecta, cliente ausente...). */
@Entity('incidencia')
export class Incidencia {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ name: 'pedido_id', type: 'uuid' })
  pedidoId;

  @ManyToOne(() => Pedido, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pedido_id' })
  pedido;

  @Column({ name: 'reportado_por', type: 'uuid' })
  reportadoPor;

  @ManyToOne(() => Usuario)
  @JoinColumn({ name: 'reportado_por' })
  autor;

  @Column({ type: 'text' })
  descripcion;

  @Column({ type: 'enum', enum: EstadoIncidencia, enumName: 'estado_incidencia', default: EstadoIncidencia.ABIERTA })
  estado;

  @Column({ type: 'text', nullable: true })
  resolucion;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn;
}
