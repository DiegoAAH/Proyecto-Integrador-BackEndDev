import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { AlmacenamientoService, TAMANO_MAXIMO } from './almacenamiento.service';

const config = (valores) => ({ get: (clave, porDefecto) => valores[clave] ?? porDefecto });
const imagen = { mimetype: 'image/png', size: 100, buffer: Buffer.from('png'), originalname: 'foto.png' };
const conCloudinary = config({ CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' });

describe('AlmacenamientoService (unitarias)', () => {
  afterEach(() => jest.restoreAllMocks());

  test('elige Cloudinary cuando hay credenciales y local cuando no', () => {
    expect(new AlmacenamientoService(conCloudinary).driver).toBe('cloudinary');
    expect(new AlmacenamientoService(config({})).driver).toBe('local');
  });

  test('valida tipo y tamaño de la imagen', () => {
    const servicio = new AlmacenamientoService(config({}));
    expect(() => servicio.validarImagen(undefined)).toThrow(BadRequestException);
    expect(() => servicio.validarImagen({ ...imagen, mimetype: 'application/pdf' })).toThrow(/no permitido/);
    expect(() => servicio.validarImagen({ ...imagen, size: TAMANO_MAXIMO + 1 })).toThrow(/2 MB/);
    expect(() => servicio.validarImagen(imagen)).not.toThrow();
  });

  test('la firma de Cloudinary es SHA-1 de los parámetros ordenados + secreto', () => {
    // Ejemplo de la documentación de Cloudinary.
    const firma = AlmacenamientoService.firmar(
      { timestamp: 1315060510, public_id: 'sample_image', eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop' },
      'abcd',
    );
    expect(firma).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  test('sube a Cloudinary y devuelve la URL segura', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/foto.png', public_id: 'trackorder/foto' })),
    );
    const resultado = await new AlmacenamientoService(conCloudinary).subirImagen(imagen);
    expect(fetch).toHaveBeenCalledWith('https://api.cloudinary.com/v1_1/demo/image/upload', expect.any(Object));
    expect(resultado).toEqual({ url: 'https://res.cloudinary.com/demo/foto.png', referencia: 'trackorder/foto', driver: 'cloudinary' });
  });

  test('registra la última subida real como evidencia', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/a.png', public_id: 'trackorder/a' })),
    );
    const servicio = new AlmacenamientoService(conCloudinary);
    expect(servicio.ultimaSubida).toBeNull();
    await servicio.subirImagen(imagen);
    expect(servicio.ultimaSubida).toMatchObject({ referencia: 'trackorder/a', fecha: expect.any(String) });
  });

  test('eliminarImagen firma la petición a /image/destroy', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"result":"ok"}'));
    await expect(new AlmacenamientoService(conCloudinary).eliminarImagen('trackorder/a')).resolves.toMatchObject({ eliminado: true });
    const [url, { body }] = fetch.mock.calls[0];
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo/image/destroy');
    expect(body.get('public_id')).toBe('trackorder/a');
    expect(body.get('signature')).toBe(
      AlmacenamientoService.firmar({ public_id: 'trackorder/a', timestamp: body.get('timestamp') }, 's'),
    );
  });

  describe('diagnostico', () => {
    test('sin credenciales se declara local (no real) y no llama a la red', async () => {
      const fetch = jest.spyOn(global, 'fetch');
      await expect(new AlmacenamientoService(config({})).diagnostico({ verificar: true })).resolves.toMatchObject({
        modo: 'local',
        real: false,
      });
      expect(fetch).not.toHaveBeenCalled();
    });

    test('verificar=true llama a /ping con autenticación básica', async () => {
      const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"status":"ok"}'));
      const r = await new AlmacenamientoService(conCloudinary).diagnostico({ verificar: true });
      expect(r).toMatchObject({ modo: 'cloudinary', real: true, verificacion: { ok: true, http: 200 } });
      const [url, opciones] = fetch.mock.calls[0];
      expect(url).toBe('https://api.cloudinary.com/v1_1/demo/ping');
      expect(opciones.headers.Authorization).toBe(`Basic ${Buffer.from('k:s').toString('base64')}`);
    });

    test('credenciales rechazadas → ok:false con el motivo, sin lanzar', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"error":{"message":"Invalid api_key"}}', { status: 401 }));
      const r = await new AlmacenamientoService(conCloudinary).diagnostico({ verificar: true });
      expect(r.verificacion).toMatchObject({ ok: false, http: 401, detalle: 'Invalid api_key' });
    });
  });

  test('si Cloudinary falla responde 502 sin exponer el error', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"error":{"message":"Invalid Signature"}}', { status: 401 }));
    await expect(new AlmacenamientoService(conCloudinary).subirImagen(imagen)).rejects.toThrow(BadGatewayException);
  });
});
