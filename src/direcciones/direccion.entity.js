import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Usuario } from '../usuarios/usuario.entity';

/** Direcciones de entrega guardadas por un cliente para reutilizarlas en el checkout. */
@Entity('direccion')
export class Direccion {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ name: 'usuario_id', type: 'uuid' })
  usuarioId;

  @ManyToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario;

  /** Nombre corto para reconocerla: "Casa", "Oficina"... */
  @Column({ type: 'varchar' })
  alias;

  @Column({ type: 'varchar' })
  calle;

  @Column({ type: 'varchar', nullable: true })
  colonia;

  @Column({ type: 'varchar' })
  ciudad;

  @Column({ name: 'codigo_postal', type: 'varchar', length: 5 })
  codigoPostal;

  @Column({ type: 'text', nullable: true })
  referencias;

  /** Solo una dirección por usuario puede ser la principal. */
  @Column({ type: 'boolean', default: false })
  principal;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn;

  @UpdateDateColumn({ name: 'actualizado_en' })
  actualizadoEn;
}

/** Texto con el que la dirección se copia al pedido. */
export function formatearDireccion(d) {
  return [d.calle, d.colonia, `${d.ciudad}, C.P. ${d.codigoPostal}`, d.referencias && `Ref: ${d.referencias}`]
    .filter(Boolean)
    .join(', ');
}
