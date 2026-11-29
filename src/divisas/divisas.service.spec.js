import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { DivisasService } from './divisas.service';

const config = { get: (_clave, porDefecto) => porDefecto };
const respuestaFrankfurter = (rates, status = 200) =>
  new Response(JSON.stringify({ base: 'MXN', date: '2026-11-27', rates }), { status });

describe('DivisasService (unitarias)', () => {
  afterEach(() => jest.restoreAllMocks());

  test('convierte y redondea a 2 decimales', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(respuestaFrankfurter({ USD: 0.05731 }));
    const res = await new DivisasService(config).convertir(87.6, 'mxn', 'usd');
    expect(res).toMatchObject({ de: 'MXN', a: 'USD', tasa: 0.05731, montoConvertido: 5.02, fecha: '2026-11-27' });
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.frankfurter.dev/v1/latest?base=MXN&symbols=USD',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  test('usa la caché: dos conversiones seguidas hacen una sola petición', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(respuestaFrankfurter({ EUR: 0.05 }));
    const servicio = new DivisasService(config);
    await servicio.convertir(10, 'MXN', 'EUR');
    await servicio.convertir(20, 'MXN', 'EUR');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('misma moneda no consulta el servicio', async () => {
    jest.spyOn(global, 'fetch');
    const res = await new DivisasService(config).convertir(10, 'MXN', 'MXN');
    expect(res.montoConvertido).toBe(10);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('códigos o montos inválidos → 400', async () => {
    const servicio = new DivisasService(config);
    await expect(servicio.convertir(10, 'MXN', 'DOLAR')).rejects.toThrow(BadRequestException);
    await expect(servicio.convertir('abc', 'MXN', 'USD')).rejects.toThrow(/monto/);
  });

  test('moneda no soportada (404 de Frankfurter) → 400; servicio caído o lento → 502', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response('{}', { status: 404 }));
    await expect(new DivisasService(config).convertir(10, 'MXN', 'XYZ')).rejects.toThrow(BadRequestException);

    global.fetch.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    await expect(new DivisasService(config).convertir(10, 'MXN', 'USD')).rejects.toThrow(BadGatewayException);

    global.fetch.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    await expect(new DivisasService(config).convertir(10, 'MXN', 'USD')).rejects.toThrow(BadGatewayException);
  });
});
