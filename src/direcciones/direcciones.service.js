import { BadRequestException, Dependencies, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Direccion } from './direccion.entity';

export const MAX_DIRECCIONES = 10;

@Injectable()
@Dependencies(getRepositoryToken(Direccion))
export class DireccionesService {
  constructor(direcciones) {
    this.direcciones = direcciones;
  }

  listar(usuarioId) {
    return this.direcciones.find({ where: { usuarioId }, order: { principal: 'DESC', creadoEn: 'ASC' } });
  }

  /** Solo el dueño puede ver o modificar una dirección. */
  async buscarPropia(id, usuarioId) {
    const direccion = await this.direcciones.findOneBy({ id });
    if (!direccion) throw new NotFoundException('Dirección no encontrada');
    if (direccion.usuarioId !== usuarioId) throw new ForbiddenException('La dirección no es tuya');
    return direccion;
  }

  async crear(dto, usuarioId) {
    const total = await this.direcciones.countBy({ usuarioId });
    if (total >= MAX_DIRECCIONES) {
      throw new BadRequestException(`Solo puedes guardar ${MAX_DIRECCIONES} direcciones`);
    }
    // La primera dirección siempre queda como principal.
    const principal = total === 0 ? true : Boolean(dto.principal);
    if (principal) await this.quitarPrincipal(usuarioId);
    return this.direcciones.save(this.direcciones.create({ ...dto, principal, usuarioId }));
  }

  async actualizar(id, dto, usuarioId) {
    const direccion = await this.buscarPropia(id, usuarioId);
    if (dto.principal === true) await this.quitarPrincipal(usuarioId);
    Object.assign(direccion, dto);
    return this.direcciones.save(direccion);
  }

  /** Borrado físico: el pedido guarda su propia copia del texto de la dirección. */
  async eliminar(id, usuarioId) {
    const direccion = await this.buscarPropia(id, usuarioId);
    await this.direcciones.remove(direccion);
    if (direccion.principal) {
      const siguiente = await this.direcciones.findOne({ where: { usuarioId }, order: { creadoEn: 'ASC' } });
      if (siguiente) await this.direcciones.update(siguiente.id, { principal: true });
    }
    return { eliminado: true };
  }

  quitarPrincipal(usuarioId) {
    return this.direcciones.update({ usuarioId, principal: true }, { principal: false });
  }
}
