export const EstadoPedido = Object.freeze({
  CREADO: 'creado',
  CONFIRMADO: 'confirmado',
  EN_PREPARACION: 'en_preparacion',
  LISTO: 'listo',
  EN_CAMINO: 'en_camino',
  ENTREGADO: 'entregado',
  CANCELADO: 'cancelado',
});

/** Estados en los que el pedido ya no cambia. */
export const ESTADOS_CERRADOS = Object.freeze([EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO]);

/** Estados en los que el vendedor puede asignar (o cambiar) el repartidor. */
export const ESTADOS_ASIGNABLES = Object.freeze([
  EstadoPedido.CONFIRMADO,
  EstadoPedido.EN_PREPARACION,
  EstadoPedido.LISTO,
]);

export const TipoEvento = Object.freeze({
  CREADO: 'creado',
  ESTADO_CAMBIADO: 'estado_cambiado',
  ASIGNADO: 'asignado',
  INCIDENCIA: 'incidencia',
});

export const EstadoIncidencia = Object.freeze({
  ABIERTA: 'abierta',
  RESUELTA: 'resuelta',
});

/** Nombres de los eventos de dominio que publica el módulo de pedidos. */
export const EventosDominio = Object.freeze({
  CREADO: 'pedido.creado',
  ESTADO_CAMBIADO: 'pedido.estado_cambiado',
  ASIGNADO: 'pedido.asignado',
  INCIDENCIA: 'pedido.incidencia',
});
