import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Rol } from '../usuarios/rol.enum';
import { CatalogoService } from './catalogo.service';

/** Repositorio en memoria con lo mínimo que usa el servicio. */
function repo(filas) {
  return {
    filas,
    findOneBy: jest.fn(async ({ id }) => filas.find((f) => f.id === id) ?? null),
    save: jest.fn(async (f) => f),
    create: jest.fn((datos) => ({ ...datos })),
  };
}

describe('CatalogoService (unitarias)', () => {
  const vendedor = { id: 'v1', rol: Rol.VENDEDOR };
  let tiendas;
  let productos;
  let almacenamiento;
  let servicio;

  beforeEach(() => {
    tiendas = repo([{ id: 't1', propietarioId: 'v1', activa: true }]);
    productos = repo([{ id: 'p1', tiendaId: 't1', nombre: 'Concha', precio: 18.5, disponible: true }]);
    almacenamiento = { subirImagen: jest.fn().mockResolvedValue({ url: 'https://res.cloudinary.com/x/concha.png' }) };
    servicio = new CatalogoService(tiendas, productos, almacenamiento);
  });

  test('verificarDueno permite al dueño y al admin, y rechaza a otros con 403', async () => {
    await expect(servicio.verificarDueno('t1', vendedor)).resolves.toMatchObject({ id: 't1' });
    await expect(servicio.verificarDueno('t1', { id: 'x', rol: Rol.ADMIN })).resolves.toBeDefined();
    await expect(servicio.verificarDueno('t1', { id: 'v2', rol: Rol.VENDEDOR })).rejects.toThrow(ForbiddenException);
    await expect(servicio.verificarDueno('nada', vendedor)).rejects.toThrow(NotFoundException);
  });

  test('un vendedor crea la tienda a su nombre aunque mande otro propietario; el admin puede asignarlo', async () => {
    await servicio.crearTienda({ nombre: 'A', propietarioId: 'otro' }, vendedor);
    expect(tiendas.create).toHaveBeenLastCalledWith(expect.objectContaining({ propietarioId: 'v1' }));
    await servicio.crearTienda({ nombre: 'B', propietarioId: 'v9' }, { id: 'adm', rol: Rol.ADMIN });
    expect(tiendas.create).toHaveBeenLastCalledWith(expect.objectContaining({ propietarioId: 'v9' }));
  });

  test('dar de baja es lógico: solo marca disponible/activa en false', async () => {
    const producto = await servicio.darDeBajaProducto('p1', vendedor);
    expect(producto.disponible).toBe(false);
    const tienda = await servicio.darDeBajaTienda('t1', vendedor);
    expect(tienda.activa).toBe(false);
  });

  test('subirImagenProducto guarda la URL que devuelve el almacenamiento', async () => {
    const archivo = { mimetype: 'image/png', size: 10, buffer: Buffer.from('x'), originalname: 'c.png' };
    const producto = await servicio.subirImagenProducto('p1', archivo, vendedor);
    expect(almacenamiento.subirImagen).toHaveBeenCalledWith(archivo);
    expect(producto.imagenUrl).toBe('https://res.cloudinary.com/x/concha.png');
  });

  test('no sube nada si el vendedor no es dueño', async () => {
    await expect(servicio.subirImagenProducto('p1', {}, { id: 'v2', rol: Rol.VENDEDOR })).rejects.toThrow(ForbiddenException);
    expect(almacenamiento.subirImagen).not.toHaveBeenCalled();
  });
});
