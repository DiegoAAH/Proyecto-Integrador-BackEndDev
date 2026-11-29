import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Rol } from './rol.enum';

@Entity('usuario')
export class Usuario {
  @PrimaryGeneratedColumn('uuid')
  id;

  @Column({ type: 'varchar' })
  nombre;

  @Column({ type: 'varchar', unique: true })
  email;

  /** Puede ser null en cuentas creadas con Google. */
  @Column({ name: 'password_hash', type: 'varchar', nullable: true, select: false })
  passwordHash;

  /** Identificador "sub" de Google para las cuentas que inician sesión con Google. */
  @Column({ name: 'google_id', type: 'varchar', nullable: true, unique: true })
  googleId;

  @Column({ name: 'avatar_url', type: 'varchar', nullable: true })
  avatarUrl;

  @Column({ type: 'enum', enum: Rol, default: Rol.CLIENTE })
  rol;

  @Column({ type: 'boolean', default: true })
  activo;

  @CreateDateColumn({ name: 'creado_en' })
  creadoEn;
}
