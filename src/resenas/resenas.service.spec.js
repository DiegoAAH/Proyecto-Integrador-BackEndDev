import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { EstadoPedido } from '../pedidos/estado-pedido.enum';
import { Rol } from '../usuarios/rol.enum';
import { ResenasService } from './resenas.service';

const cliente = { id: 'c1', rol: Rol.CLIENTE };
const otroCliente = { id: 'c2', rol: Rol.CLIENTE };
const admin = { id: 'a1', rol: Rol.ADMIN };
const entregado = { id: 'p1', tiendaId: 't1', estado: EstadoPedido.ENTREGADO };

function crearServicio({ pedido = entregado, existe = false, resena = null, lista = [] } = {}) {
  const resenas = {
    existsBy: jest.fn().mockResolvedValue(existe),
    create: jest.fn((datos) => ({ ...datos })),
    save: jest.fn(async (r) => ({ id: r.id ?? 'r1', ...r })),
    find: jest.fn().mockResolvedValue(lista),
    findOneBy: jest.fn().mockResolvedValue(resena),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const pedidos = { buscarConAcceso: jest.fn().mockResolvedValue(pedido) };
  const catalogo = { buscarTienda: jest.fn().mockResolvedValue({ id: 't1' }) };
  return { servicio: new ResenasService(resenas, pedidos, catalogo), resenas, pedidos, catalogo };
}

describe('ResenasService (unitarias)', () => {
  describe('crear', () => {
    test('el cliente califica su pedido entregado y la reseña toma la tienda del pedido', async () => {
      const { servicio, resenas } = crearServicio();
      const r = await servicio.crear({ pedidoId: 'p1', calificacion: 5, comentario: 'Muy rico' }, cliente);
      expect(r).toMatchObject({ pedidoId: 'p1', tiendaId: 't1', clienteId: 'c1', calificacion: 5, comentario: 'Muy rico' });
      expect(resenas.existsBy).toHaveBeenCalledWith({ pedidoId: 'p1' });
    });

    test('sin comentario guarda null', async () => {
      const { servicio } = crearServicio();
      await expect(servicio.crear({ pedidoId: 'p1', calificacion: 4 }, cliente)).resolves.toMatchObject({ comentario: null });
    });

    test.each([EstadoPedido.CREADO, EstadoPedido.EN_CAMINO, EstadoPedido.CANCELADO])(
      'rechaza calificar un pedido %s',
      async (estado) => {
        const { servicio, resenas } = crearServicio({ pedido: { ...entregado, estado } });
        await expect(servicio.crear({ pedidoId: 'p1', calificacion: 5 }, cliente)).rejects.toThrow(BadRequestException);
        expect(resenas.save).not.toHaveBeenCalled();
      },
    );

    test('una segunda reseña del mismo pedido responde 409', async () => {
      const { servicio, resenas } = crearServicio({ existe: true });
      await expect(servicio.crear({ pedidoId: 'p1', calificacion: 5 }, cliente)).rejects.toThrow(ConflictException);
      expect(resenas.save).not.toHaveBeenCalled();
    });

    test('si el usuario no tiene acceso al pedido no se guarda nada', async () => {
      const { servicio, pedidos, resenas } = crearServicio();
      pedidos.buscarConAcceso.mockRejectedValue(new ForbiddenException());
      await expect(servicio.crear({ pedidoId: 'p1', calificacion: 5 }, otroCliente)).rejects.toThrow(ForbiddenException);
      expect(resenas.save).not.toHaveBeenCalled();
    });
  });

  describe('deTienda', () => {
    test('calcula el promedio con un decimal y solo expone id y nombre del cliente', async () => {
      const lista = [
        { id: 'r1', calificacion: 5, cliente: { id: 'c1', nombre: 'Ana', email: 'ana@x.com', passwordHash: 'h' } },
        { id: 'r2', calificacion: 4, cliente: { id: 'c2', nombre: 'Luis', email: 'luis@x.com', passwordHash: 'h' } },
        { id: 'r3', calificacion: 4, cliente: { id: 'c3', nombre: 'Eva', email: 'eva@x.com', passwordHash: 'h' } },
      ];
      const { servicio } = crearServicio({ lista });
      const r = await servicio.deTienda('t1');
      expect(r).toMatchObject({ tiendaId: 't1', total: 3, promedio: 4.3 });
      expect(r.resenas[0].cliente).toEqual({ id: 'c1', nombre: 'Ana' });
    });

    test('sin reseñas el promedio es null', async () => {
      const { servicio } = crearServicio();
      await expect(servicio.deTienda('t1')).resolves.toEqual({ tiendaId: 't1', total: 0, promedio: null, resenas: [] });
    });

    test('una tienda inexistente responde 404', async () => {
      const { servicio, catalogo } = crearServicio();
      catalogo.buscarTienda.mockRejectedValue(new NotFoundException());
      await expect(servicio.deTienda('nada')).rejects.toThrow(NotFoundException);
    });
  });

  describe('actualizar y eliminar', () => {
    const propia = () => ({ id: 'r1', clienteId: 'c1', calificacion: 3, comentario: 'Normal' });

    test('solo el autor edita su reseña', async () => {
      const { servicio } = crearServicio({ resena: propia() });
      await expect(servicio.actualizar('r1', { calificacion: 4 }, cliente)).resolves.toMatchObject({ calificacion: 4 });
      await expect(servicio.actualizar('r1', { calificacion: 1 }, otroCliente)).rejects.toThrow(/Solo el autor/);
      await expect(servicio.actualizar('r1', { calificacion: 1 }, admin)).rejects.toThrow(ForbiddenException);
    });

    test('elimina el autor o un admin; otro cliente no', async () => {
      const { servicio, resenas } = crearServicio({ resena: propia() });
      await expect(servicio.eliminar('r1', otroCliente)).rejects.toThrow(ForbiddenException);
      expect(resenas.remove).not.toHaveBeenCalled();
      await expect(servicio.eliminar('r1', cliente)).resolves.toEqual({ eliminado: true });
      await expect(servicio.eliminar('r1', admin)).resolves.toEqual({ eliminado: true });
    });

    test('una reseña inexistente responde 404', async () => {
      const { servicio } = crearServicio({ resena: null });
      await expect(servicio.actualizar('nada', {}, cliente)).rejects.toThrow(NotFoundException);
      await expect(servicio.eliminar('nada', cliente)).rejects.toThrow(NotFoundException);
    });
  });
});
