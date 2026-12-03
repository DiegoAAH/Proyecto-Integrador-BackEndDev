import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Rol } from '../usuarios/rol.enum';
import { EstadoPedido as E } from './estado-pedido.enum';
import { estadosSiguientes, TRANSICIONES, validarTransicion } from './maquina-estados';

describe('Máquina de estados del pedido', () => {
  test('el flujo normal lo recorren vendedor y repartidor', () => {
    expect(() => validarTransicion(E.CREADO, E.CONFIRMADO, Rol.VENDEDOR)).not.toThrow();
    expect(() => validarTransicion(E.CONFIRMADO, E.EN_PREPARACION, Rol.VENDEDOR)).not.toThrow();
    expect(() => validarTransicion(E.EN_PREPARACION, E.LISTO, Rol.VENDEDOR)).not.toThrow();
    expect(() => validarTransicion(E.LISTO, E.EN_CAMINO, Rol.REPARTIDOR)).not.toThrow();
    expect(() => validarTransicion(E.EN_CAMINO, E.ENTREGADO, Rol.REPARTIDOR)).not.toThrow();
  });

  test('saltarse estados o regresar es una transición inválida (400)', () => {
    expect(() => validarTransicion(E.CREADO, E.ENTREGADO, Rol.VENDEDOR)).toThrow(BadRequestException);
    expect(() => validarTransicion(E.LISTO, E.CONFIRMADO, Rol.VENDEDOR)).toThrow('Transición inválida de listo a confirmado');
    expect(() => validarTransicion(E.CREADO, E.CREADO, Rol.VENDEDOR)).toThrow(BadRequestException);
    expect(() => validarTransicion(E.CREADO, 'volando', Rol.ADMIN)).toThrow('Estado desconocido: volando');
  });

  test('una transición válida con el rol equivocado es 403', () => {
    expect(() => validarTransicion(E.CREADO, E.CONFIRMADO, Rol.CLIENTE)).toThrow(ForbiddenException);
    expect(() => validarTransicion(E.LISTO, E.EN_CAMINO, Rol.VENDEDOR)).toThrow(ForbiddenException);
    expect(() => validarTransicion(E.EN_CAMINO, E.CANCELADO, Rol.VENDEDOR)).toThrow(ForbiddenException);
  });

  test('el cliente solo cancela mientras no esté confirmado', () => {
    expect(estadosSiguientes(E.CREADO, Rol.CLIENTE)).toEqual([E.CANCELADO]);
    expect(estadosSiguientes(E.CONFIRMADO, Rol.CLIENTE)).toEqual([]);
  });

  test('el admin puede cancelar cualquier pedido no cerrado', () => {
    for (const estado of [E.CREADO, E.CONFIRMADO, E.EN_PREPARACION, E.LISTO, E.EN_CAMINO]) {
      expect(estadosSiguientes(estado, Rol.ADMIN)).toContain(E.CANCELADO);
    }
  });

  test('entregado y cancelado son estados finales para todos', () => {
    for (const rol of Object.values(Rol)) {
      expect(estadosSiguientes(E.ENTREGADO, rol)).toEqual([]);
      expect(estadosSiguientes(E.CANCELADO, rol)).toEqual([]);
    }
  });

  test('la tabla cubre todos los estados y solo apunta a estados existentes', () => {
    const estados = Object.values(E);
    expect(Object.keys(TRANSICIONES).sort()).toEqual([...estados].sort());
    for (const destinos of Object.values(TRANSICIONES)) {
      Object.keys(destinos).forEach((d) => expect(estados).toContain(d));
    }
  });
});
