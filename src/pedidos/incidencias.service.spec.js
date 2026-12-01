import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Rol } from '../usuarios/rol.enum';
import { EstadoIncidencia, EstadoPedido, EventosDominio, TipoEvento } from './estado-pedido.enum';
import { IncidenciasService } from './incidencias.service';

const repartidor = { id: 'r1', rol: Rol.REPARTIDOR };
const otroRepartidor = { id: 'r2', rol: Rol.REPARTIDOR };
const vendedor = { id: 'v1', rol: Rol.VENDEDOR };
const admin = { id: 'a1', rol: Rol.ADMIN };

/** Servicio con repositorios simulados; `manager.save` devuelve lo que recibe con un id. */
function crearServicio({ pedido = { id: 'p1', estado: EstadoPedido.EN_CAMINO }, incidencia = null, tiendas = ['t1'] } = {}) {
  const guardados = [];
  const manager = {
    create: jest.fn((_entidad, datos) => ({ ...datos })),
    save: jest.fn(async (obj) => {
      const guardado = { id: obj.id ?? `id${guardados.length + 1}`, ...obj };
      guardados.push(guardado);
      return guardado;
    }),
  };
  const dataSource = { transaction: jest.fn((fn) => fn(manager)) };
  const consulta = {
    innerJoin: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  };
  const incidencias = {
    findOneBy: jest.fn().mockResolvedValue(incidencia),
    find: jest.fn().mockResolvedValue([]),
    remove: jest.fn().mockResolvedValue(undefined),
    createQueryBuilder: jest.fn(() => consulta),
  };
  const pedidos = { buscarConAcceso: jest.fn().mockResolvedValue(pedido), publicar: jest.fn() };
  const catalogo = { tiendasDeVendedor: jest.fn().mockResolvedValue(tiendas) };
  const servicio = new IncidenciasService(dataSource, incidencias, pedidos, catalogo);
  return { servicio, manager, guardados, incidencias, pedidos, catalogo, consulta };
}

const abierta = () => ({ id: 'i1', pedidoId: 'p1', reportadoPor: 'r1', descripcion: 'Sin número', estado: EstadoIncidencia.ABIERTA });
const resuelta = () => ({ ...abierta(), estado: EstadoIncidencia.RESUELTA, resolucion: 'Se llamó' });

describe('IncidenciasService (unitarias)', () => {
  describe('crear', () => {
    test('guarda la incidencia y un evento en la misma transacción y avisa en tiempo real', async () => {
      const { servicio, guardados, pedidos } = crearServicio();
      const incidencia = await servicio.crear('p1', { descripcion: 'Cliente no responde' }, repartidor);

      expect(incidencia).toMatchObject({ pedidoId: 'p1', reportadoPor: 'r1', descripcion: 'Cliente no responde' });
      expect(guardados[1]).toMatchObject({ tipo: TipoEvento.INCIDENCIA, detalle: 'Incidencia reportada: Cliente no responde' });
      expect(pedidos.publicar).toHaveBeenCalledWith(
        EventosDominio.INCIDENCIA,
        expect.objectContaining({ id: 'p1' }),
        guardados[1],
        { incidenciaId: incidencia.id, accion: 'reportada' },
      );
    });

    test.each([EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO])('rechaza reportar en un pedido %s', async (estado) => {
      const { servicio, pedidos } = crearServicio({ pedido: { id: 'p1', estado } });
      await expect(servicio.crear('p1', { descripcion: 'x' }, repartidor)).rejects.toThrow(BadRequestException);
      expect(pedidos.publicar).not.toHaveBeenCalled();
    });

    test('si el usuario no tiene acceso al pedido no se guarda nada', async () => {
      const { servicio, pedidos, manager } = crearServicio();
      pedidos.buscarConAcceso.mockRejectedValue(new ForbiddenException());
      await expect(servicio.crear('p1', { descripcion: 'x' }, otroRepartidor)).rejects.toThrow(ForbiddenException);
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('actualizar', () => {
    test('el autor edita la descripción mientras está abierta', async () => {
      const { servicio, pedidos } = crearServicio({ incidencia: abierta() });
      const r = await servicio.actualizar('i1', { descripcion: 'Sin número exterior' }, repartidor);
      expect(r.descripcion).toBe('Sin número exterior');
      expect(pedidos.publicar).not.toHaveBeenCalled();
    });

    test('nadie más edita la descripción, ni siquiera el admin', async () => {
      const { servicio } = crearServicio({ incidencia: abierta() });
      await expect(servicio.actualizar('i1', { descripcion: 'x' }, admin)).rejects.toThrow(/Solo quien reportó/);
    });

    test('no se edita la descripción de una incidencia resuelta', async () => {
      const { servicio } = crearServicio({ incidencia: resuelta() });
      await expect(servicio.actualizar('i1', { descripcion: 'x' }, repartidor)).rejects.toThrow(/ya está resuelta/);
    });

    test('el repartidor no puede resolver ni escribir la resolución', async () => {
      const { servicio } = crearServicio({ incidencia: abierta() });
      await expect(servicio.actualizar('i1', { estado: EstadoIncidencia.RESUELTA, resolucion: 'x' }, repartidor)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(servicio.actualizar('i1', { resolucion: 'x' }, repartidor)).rejects.toThrow(ForbiddenException);
    });

    test.each([undefined, '', '   '])('resolver exige una resolución no vacía (%p)', async (resolucion) => {
      const { servicio, manager } = crearServicio({ incidencia: abierta() });
      await expect(servicio.actualizar('i1', { estado: EstadoIncidencia.RESUELTA, resolucion }, vendedor)).rejects.toThrow(
        /Indica la resolución/,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    test('resolver guarda un evento en el historial y avisa con accion "resuelta"', async () => {
      const { servicio, guardados, pedidos } = crearServicio({ incidencia: abierta() });
      const r = await servicio.actualizar('i1', { estado: EstadoIncidencia.RESUELTA, resolucion: 'Se dejó en portería' }, vendedor);
      expect(r.estado).toBe(EstadoIncidencia.RESUELTA);
      expect(guardados.at(-1)).toMatchObject({ tipo: TipoEvento.INCIDENCIA, detalle: 'Incidencia resuelta: Se dejó en portería' });
      expect(pedidos.publicar).toHaveBeenCalledWith(EventosDominio.INCIDENCIA, expect.anything(), expect.anything(), {
        incidenciaId: 'i1',
        accion: 'resuelta',
      });
    });

    test('volver a marcar "resuelta" no duplica el evento ni la notificación', async () => {
      const { servicio, guardados, pedidos } = crearServicio({ incidencia: resuelta() });
      await servicio.actualizar('i1', { estado: EstadoIncidencia.RESUELTA, resolucion: 'Corregido' }, admin);
      expect(guardados).toHaveLength(1); // solo la incidencia
      expect(pedidos.publicar).not.toHaveBeenCalled();
    });

    test('una incidencia que no existe responde 404', async () => {
      const { servicio } = crearServicio({ incidencia: null });
      await expect(servicio.actualizar('nada', { descripcion: 'x' }, repartidor)).rejects.toThrow(NotFoundException);
    });
  });

  describe('eliminar', () => {
    test('el autor la retira mientras está abierta', async () => {
      const { servicio, incidencias } = crearServicio({ incidencia: abierta() });
      await expect(servicio.eliminar('i1', repartidor)).resolves.toEqual({ eliminado: true });
      expect(incidencias.remove).toHaveBeenCalled();
    });

    test('el autor no la borra ya resuelta; el vendedor nunca; el admin siempre', async () => {
      const { servicio, incidencias } = crearServicio({ incidencia: resuelta() });
      await expect(servicio.eliminar('i1', repartidor)).rejects.toThrow(ForbiddenException);
      await expect(servicio.eliminar('i1', vendedor)).rejects.toThrow(ForbiddenException);
      expect(incidencias.remove).not.toHaveBeenCalled();
      await expect(servicio.eliminar('i1', admin)).resolves.toEqual({ eliminado: true });
    });
  });

  describe('listar (bandeja)', () => {
    test('el repartidor solo ve las que él reportó', async () => {
      const { servicio, consulta } = crearServicio();
      await servicio.listar(undefined, repartidor);
      expect(consulta.andWhere).toHaveBeenCalledWith('i.reportado_por = :id', { id: 'r1' });
    });

    test('el vendedor ve las de sus tiendas y filtra por estado', async () => {
      const { servicio, consulta } = crearServicio({ tiendas: ['t1', 't2'] });
      await servicio.listar(EstadoIncidencia.ABIERTA, vendedor);
      expect(consulta.andWhere).toHaveBeenCalledWith('i.estado = :estado', { estado: 'abierta' });
      expect(consulta.andWhere).toHaveBeenCalledWith('p.tienda_id IN (:...tiendas)', { tiendas: ['t1', 't2'] });
    });

    test('un vendedor sin tiendas recibe una lista vacía sin consultar', async () => {
      const { servicio, consulta } = crearServicio({ tiendas: [] });
      await expect(servicio.listar(undefined, vendedor)).resolves.toEqual([]);
      expect(consulta.getMany).not.toHaveBeenCalled();
    });

    test('el admin ve todas', async () => {
      const { servicio, consulta } = crearServicio();
      await servicio.listar(undefined, admin);
      expect(consulta.andWhere).not.toHaveBeenCalled();
    });
  });
});
