import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Tienda } from '../catalogo/tienda.entity';
import { Pedido } from '../pedidos/pedido.entity';
import { Usuario } from '../usuarios/usuario.entity';

/** Calificación que deja un cliente a la tienda después de recibir su pedido (una por pedido). */
@Entity('resena')
export class Resena {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ name: 'pedido_id', type: 'uuid', unique: true })
  pedidoId;

  @ManyToOne(() => Pedido, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pedido_id' })
  pedido;

  @Column({ name: 'tienda_id', type: 'uuid' })
  tiendaId;

  @ManyToOne(() => Tienda, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tienda_id' })
  tienda;

  @Column({ name: 'cliente_id', type: 'uuid' })
  clienteId;

  @ManyToOne(() => Usuario)
  @JoinColumn({ name: 'cliente_id' })
  cliente;

  @Column({ type: 'smallint' })
  calificacion;

  @Column({ type: 'text', nullable: true })
  comentario;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn;
}
