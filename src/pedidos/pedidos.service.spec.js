import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Rol } from '../usuarios/rol.enum';
import { PedidosService } from './pedidos.service';

const TIENDA = 't1';
const productos = [
  { id: 'p1', tiendaId: TIENDA, nombre: 'Concha', precio: 18.5, disponible: true },
  { id: 'p2', tiendaId: TIENDA, nombre: 'Café', precio: 0.1, disponible: true },
  { id: 'p3', tiendaId: 'otra', nombre: 'Ajeno', precio: 10, disponible: true },
  { id: 'p4', tiendaId: TIENDA, nombre: 'Agotado', precio: 10, disponible: false },
];

function crearServicio() {
  const catalogo = { buscarProductosPorIds: jest.fn(async (ids) => productos.filter((p) => ids.includes(p.id))) };
  const bus = { emit: jest.fn() };
  const servicio = new PedidosService(null, null, null, catalogo, null, null, null, bus);
  return { servicio, catalogo, bus };
}

describe('PedidosService (unitarias)', () => {
  describe('armarDetalles', () => {
    test('copia nombre y precio y calcula subtotales sin errores de punto flotante', async () => {
      const { servicio } = crearServicio();
      const detalles = await servicio.armarDetalles([{ productoId: 'p2', cantidad: 3 }], TIENDA);
      // 0.1 * 3 en flotante es 0.30000000000000004; en centavos da exacto.
      expect(detalles).toEqual([
        { productoId: 'p2', nombreProducto: 'Café', precioUnitario: 0.1, cantidad: 3, subtotal: 0.3, subtotalCentavos: 30 },
      ]);
    });

    test('junta el mismo producto repetido en una sola línea', async () => {
      const { servicio, catalogo } = crearServicio();
      const detalles = await servicio.armarDetalles(
        [
          { productoId: 'p1', cantidad: 1 },
          { productoId: 'p1', cantidad: 2 },
        ],
        TIENDA,
      );
      expect(catalogo.buscarProductosPorIds).toHaveBeenCalledWith(['p1']);
      expect(detalles).toHaveLength(1);
      expect(detalles[0]).toMatchObject({ cantidad: 3, subtotal: 55.5 });
    });

    test('rechaza productos inexistentes, de otra tienda, agotados o en exceso', async () => {
      const { servicio } = crearServicio();
      await expect(servicio.armarDetalles([{ productoId: 'nada', cantidad: 1 }], TIENDA)).rejects.toThrow(NotFoundException);
      await expect(servicio.armarDetalles([{ productoId: 'p3', cantidad: 1 }], TIENDA)).rejects.toThrow(/no pertenece/);
      await expect(servicio.armarDetalles([{ productoId: 'p4', cantidad: 1 }], TIENDA)).rejects.toThrow(/no está disponible/);
      await expect(
        servicio.armarDetalles(
          [
            { productoId: 'p1', cantidad: 60 },
            { productoId: 'p1', cantidad: 60 },
          ],
          TIENDA,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('tieneAcceso', () => {
    const pedido = { clienteId: 'c1', repartidorId: 'r1', tienda: { propietarioId: 'v1' } };
    test.each([
      [{ id: 'c1', rol: Rol.CLIENTE }, true],
      [{ id: 'c2', rol: Rol.CLIENTE }, false],
      [{ id: 'v1', rol: Rol.VENDEDOR }, true],
      [{ id: 'v2', rol: Rol.VENDEDOR }, false],
      [{ id: 'r1', rol: Rol.REPARTIDOR }, true],
      [{ id: 'r2', rol: Rol.REPARTIDOR }, false],
      [{ id: 'a', rol: Rol.ADMIN }, true],
    ])('%o → %s', (usuario, esperado) => {
      expect(PedidosService.tieneAcceso(pedido, usuario)).toBe(esperado);
    });
  });

  test('resolverDireccion exige direccionId o direccionEntrega', async () => {
    const { servicio } = crearServicio();
    await expect(servicio.resolverDireccion({}, { id: 'c1' })).rejects.toThrow('Indica direccionId o direccionEntrega');
    await expect(servicio.resolverDireccion({ direccionEntrega: '  Calle 1  ' }, { id: 'c1' })).resolves.toBe('Calle 1');
  });

  test('publicar incluye los destinatarios para el gateway', () => {
    const { servicio, bus } = crearServicio();
    servicio.publicar(
      'pedido.estado_cambiado',
      { id: 'x', estado: 'listo', clienteId: 'c1', tiendaId: 't1', repartidorId: null, tienda: { propietarioId: 'v1' } },
      { id: 'e1', estadoAnterior: 'en_preparacion', estadoNuevo: 'listo', usuarioId: 'v1' },
    );
    expect(bus.emit).toHaveBeenCalledWith(
      'pedido.estado_cambiado',
      expect.objectContaining({
        pedidoId: 'x',
        estadoNuevo: 'listo',
        destinatarios: { clienteId: 'c1', tiendaId: 't1', propietarioId: 'v1', repartidorId: null },
      }),
    );
  });
});

