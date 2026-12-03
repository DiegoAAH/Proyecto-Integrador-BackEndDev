import { BadRequestException } from '@nestjs/common';
import { CrearPedidoDto } from '../../pedidos/dto/crear-pedido.dto';
import { validar } from './validar';

/** Ejecuta el pipe como lo hace Nest con un body y devuelve los mensajes del 400. */
async function mensajes(body) {
  try {
    await validar(CrearPedidoDto).transform(body, { type: 'body' });
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return error.getResponse().message;
  }
  throw new Error('Se esperaba un 400');
}

const UUID = '6f1c1a4e-2b7d-4c3e-9a1f-0d2e3f4a5b6c';

describe('validar (pipe de validación, unitarias)', () => {
  test('traduce los mensajes por defecto de class-validator al español', async () => {
    await expect(mensajes({ tiendaId: 'x', items: [{ productoId: UUID, cantidad: 1 }] })).resolves.toEqual([
      'tiendaId debe ser un UUID válido',
    ]);
  });

  test('respeta el mensaje propio del DTO', async () => {
    await expect(mensajes({ tiendaId: UUID, items: [] })).resolves.toEqual(['El pedido debe tener al menos un producto']);
  });

  test('incluye la ruta de los campos anidados y los límites', async () => {
    const lista = await mensajes({ tiendaId: UUID, items: [{ productoId: 'nada', cantidad: 0 }, { productoId: UUID, cantidad: 100 }] });
    expect(lista).toEqual(
      expect.arrayContaining([
        'items.0.productoId debe ser un UUID válido',
        'items.0.cantidad debe ser al menos 1',
        'items.1.cantidad debe ser como máximo 99',
      ]),
    );
  });

  test('rechaza campos que no existen en el DTO', async () => {
    await expect(mensajes({ tiendaId: UUID, items: [{ productoId: UUID, cantidad: 1 }], total: 1 })).resolves.toEqual([
      'El campo total no está permitido',
    ]);
  });

  test('un body válido pasa y se transforma en la clase del DTO', async () => {
    const dto = await validar(CrearPedidoDto).transform(
      { tiendaId: UUID, items: [{ productoId: UUID, cantidad: 2 }], direccionEntrega: 'Casa' },
      { type: 'body' },
    );
    expect(dto).toBeInstanceOf(CrearPedidoDto);
    expect(dto.items[0].cantidad).toBe(2);
  });
});
