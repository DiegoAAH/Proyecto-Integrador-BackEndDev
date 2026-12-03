import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Rol } from '../usuarios/rol.enum';
import { EstadoPedido as E } from './estado-pedido.enum';

/**
 * Tabla de transiciones del pedido: para cada estado, a qué estados puede pasar
 * y qué roles pueden hacerlo. Cualquier transición fuera de esta tabla se rechaza.
 *
 * La pertenencia (que el vendedor sea dueño de la tienda o que el repartidor sea el
 * asignado) la verifica PedidosService; aquí solo se valida estado + rol.
 */
export const TRANSICIONES = Object.freeze({
  [E.CREADO]: {
    [E.CONFIRMADO]: [Rol.VENDEDOR],
    [E.CANCELADO]: [Rol.CLIENTE, Rol.VENDEDOR, Rol.ADMIN],
  },
  [E.CONFIRMADO]: {
    [E.EN_PREPARACION]: [Rol.VENDEDOR],
    [E.CANCELADO]: [Rol.VENDEDOR, Rol.ADMIN],
  },
  [E.EN_PREPARACION]: {
    [E.LISTO]: [Rol.VENDEDOR],
    [E.CANCELADO]: [Rol.VENDEDOR, Rol.ADMIN],
  },
  [E.LISTO]: {
    [E.EN_CAMINO]: [Rol.REPARTIDOR],
    [E.CANCELADO]: [Rol.VENDEDOR, Rol.ADMIN],
  },
  [E.EN_CAMINO]: {
    [E.ENTREGADO]: [Rol.REPARTIDOR],
    [E.CANCELADO]: [Rol.ADMIN],
  },
  [E.ENTREGADO]: {},
  [E.CANCELADO]: {},
});

/** Estados a los que un rol puede mover un pedido que está en `actual`. */
export function estadosSiguientes(actual, rol) {
  const destinos = TRANSICIONES[actual] ?? {};
  return Object.keys(destinos).filter((destino) => destinos[destino].includes(rol));
}

/**
 * Lanza 400 si la transición no existe en la tabla (o es al mismo estado)
 * y 403 si existe pero el rol no tiene permiso para hacerla.
 */
export function validarTransicion(actual, nuevo, rol) {
  if (!(nuevo in TRANSICIONES)) {
    throw new BadRequestException(`Estado desconocido: ${nuevo}`);
  }
  const roles = TRANSICIONES[actual]?.[nuevo];
  if (!roles) {
    throw new BadRequestException(`Transición inválida de ${actual} a ${nuevo}`);
  }
  if (!roles.includes(rol)) {
    throw new ForbiddenException(`El rol ${rol} no puede mover un pedido de ${actual} a ${nuevo}`);
  }
}
