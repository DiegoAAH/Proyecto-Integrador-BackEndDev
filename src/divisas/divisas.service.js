import { BadGatewayException, BadRequestException, Dependencies, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const MONEDA = /^[A-Z]{3}$/;
const DURACION_CACHE_MS = 10 * 60 * 1000;

/**
 * Consumo de una API REST externa real: Frankfurter (tipos de cambio publicados por el
 * Banco Central Europeo, sin API key). Se usa para mostrar el total de un pedido en otra moneda.
 *
 * Las tasas se guardan en memoria 10 minutos para no consultar el servicio en cada petición.
 */
@Injectable()
@Dependencies(ConfigService)
export class DivisasService {
  logger = new Logger(DivisasService.name);
  cache = new Map();

  constructor(config) {
    this.baseUrl = config.get('FX_API_URL', 'https://api.frankfurter.dev/v1');
  }

  normalizar(moneda) {
    const codigo = String(moneda ?? '').trim().toUpperCase();
    if (!MONEDA.test(codigo)) throw new BadRequestException(`Moneda inválida: ${moneda}. Usa un código ISO como USD`);
    return codigo;
  }

  /** Devuelve { de, a, tasa, montoOriginal, montoConvertido, fecha, fuente }. */
  async convertir(monto, de, a) {
    const origen = this.normalizar(de);
    const destino = this.normalizar(a);
    const cantidad = Number(monto);
    if (!Number.isFinite(cantidad) || cantidad < 0) throw new BadRequestException('El monto debe ser un número ≥ 0');

    const { tasa, fecha } = origen === destino ? { tasa: 1, fecha: null } : await this.tasa(origen, destino);
    return {
      de: origen,
      a: destino,
      tasa,
      montoOriginal: cantidad,
      montoConvertido: Math.round(cantidad * tasa * 100) / 100,
      fecha,
      fuente: 'frankfurter.dev (BCE)',
    };
  }

  /** Estado de la integración. Con verificar=true pide la tasa MXN→USD a Frankfurter (sin usar la caché). */
  async diagnostico({ verificar = false } = {}) {
    const base = { modo: 'frankfurter', real: true, url: this.baseUrl };
    if (!verificar) return base;
    const inicio = Date.now();
    try {
      const respuesta = await fetch(`${this.baseUrl}/latest?base=MXN&symbols=USD`, { signal: AbortSignal.timeout(5000) });
      const cuerpo = await respuesta.json().catch(() => ({}));
      const tasa = cuerpo?.rates?.USD;
      return {
        ...base,
        verificacion: {
          ok: respuesta.ok && typeof tasa === 'number',
          http: respuesta.status,
          ms: Date.now() - inicio,
          detalle: typeof tasa === 'number' ? `1 MXN = ${tasa} USD (${cuerpo.date})` : null,
        },
      };
    } catch (error) {
      return { ...base, verificacion: { ok: false, ms: Date.now() - inicio, detalle: error.message } };
    }
  }

  async tasa(origen, destino) {
    const clave = `${origen}-${destino}`;
    const enCache = this.cache.get(clave);
    if (enCache && Date.now() - enCache.guardadoEn < DURACION_CACHE_MS) return enCache;

    let respuesta;
    try {
      respuesta = await fetch(`${this.baseUrl}/latest?base=${origen}&symbols=${destino}`, {
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      this.logger.warn(`Frankfurter no respondió: ${error.message}`);
      throw new BadGatewayException('El servicio de tipo de cambio no está disponible');
    }
    if (respuesta.status === 404 || respuesta.status === 422) {
      throw new BadRequestException(`Moneda no soportada: de ${origen} a ${destino}`);
    }
    if (!respuesta.ok) throw new BadGatewayException('El servicio de tipo de cambio no está disponible');

    const cuerpo = await respuesta.json();
    const tasa = cuerpo?.rates?.[destino];
    if (typeof tasa !== 'number') throw new BadRequestException(`Moneda no soportada: ${destino}`);

    const dato = { tasa, fecha: cuerpo.date, guardadoEn: Date.now() };
    this.cache.set(clave, dato);
    return dato;
  }
}
