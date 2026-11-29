import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { formatearDireccion } from './direccion.entity';
import { DireccionesService, MAX_DIRECCIONES } from './direcciones.service';

function repo(total = 0) {
  return {
    countBy: jest.fn().mockResolvedValue(total),
    update: jest.fn(),
    create: jest.fn((d) => d),
    save: jest.fn(async (d) => ({ id: 'nueva', ...d })),
    findOneBy: jest.fn(async ({ id }) => (id === 'd1' ? { id: 'd1', usuarioId: 'u1' } : null)),
  };
}

describe('DireccionesService (unitarias)', () => {
  const dto = { alias: 'Casa', calle: 'X 1', ciudad: 'GDL', codigoPostal: '44100' };

  test('la primera dirección siempre es principal', async () => {
    const r = repo(0);
    const d = await new DireccionesService(r).crear({ ...dto, principal: false }, 'u1');
    expect(d.principal).toBe(true);
    expect(r.update).toHaveBeenCalledWith({ usuarioId: 'u1', principal: true }, { principal: false });
  });

  test('una nueva principal desmarca a las demás; una normal no', async () => {
    const r = repo(2);
    await new DireccionesService(r).crear(dto, 'u1');
    expect(r.update).not.toHaveBeenCalled();
    await new DireccionesService(r).crear({ ...dto, principal: true }, 'u1');
    expect(r.update).toHaveBeenCalledTimes(1);
  });

  test(`no permite más de ${MAX_DIRECCIONES} direcciones`, async () => {
    await expect(new DireccionesService(repo(MAX_DIRECCIONES)).crear(dto, 'u1')).rejects.toThrow(BadRequestException);
  });

  test('una dirección ajena responde 403', async () => {
    await expect(new DireccionesService(repo()).buscarPropia('d1', 'otro')).rejects.toThrow(ForbiddenException);
  });

  test('formatea la dirección que se copia al pedido', () => {
    expect(formatearDireccion({ calle: 'Av. 1', colonia: null, ciudad: 'GDL', codigoPostal: '44100', referencias: '' })).toBe(
      'Av. 1, GDL, C.P. 44100',
    );
  });
});
