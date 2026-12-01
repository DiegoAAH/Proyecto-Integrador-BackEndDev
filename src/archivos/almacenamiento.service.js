import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { BadGatewayException, BadRequestException, Dependencies, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const TAMANO_MAXIMO = 2 * 1024 * 1024; // 2 MB

/**
 * Guarda archivos en la nube y devuelve su URL pública.
 *
 * - Driver "cloudinary" (producción): sube el archivo a Cloudinary con su API REST firmada.
 *   Se activa al definir CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET.
 * - Driver "local" (desarrollo y pruebas): guarda en UPLOADS_DIR y sirve en /uploads.
 *
 * STORAGE_DRIVER permite forzar uno de los dos.
 */
@Injectable()
@Dependencies(ConfigService)
export class AlmacenamientoService {
  logger = new Logger(AlmacenamientoService.name);

  constructor(config) {
    this.config = config;
    this.cloudinary = {
      cloudName: config.get('CLOUDINARY_CLOUD_NAME'),
      apiKey: config.get('CLOUDINARY_API_KEY'),
      apiSecret: config.get('CLOUDINARY_API_SECRET'),
      carpeta: config.get('CLOUDINARY_FOLDER', 'trackorder'),
    };
    const hayCloudinary = Boolean(this.cloudinary.cloudName && this.cloudinary.apiKey && this.cloudinary.apiSecret);
    this.driver = config.get('STORAGE_DRIVER') || (hayCloudinary ? 'cloudinary' : 'local');
    /** Última subida real a Cloudinary desde que arrancó el proceso (evidencia en /api/health/integraciones). */
    this.ultimaSubida = null;
  }

  /** Valida que sea una imagen permitida y de tamaño aceptable; lanza 400 si no. */
  validarImagen(archivo) {
    if (!archivo) throw new BadRequestException('Falta el archivo "imagen" (multipart/form-data)');
    if (!TIPOS_IMAGEN.includes(archivo.mimetype)) {
      throw new BadRequestException(`Tipo de archivo no permitido: ${archivo.mimetype}. Usa JPG, PNG, WEBP o GIF`);
    }
    if (archivo.size > TAMANO_MAXIMO) throw new BadRequestException('La imagen supera los 2 MB');
  }

  /** archivo: objeto de multer ({ buffer, mimetype, originalname, size }). Devuelve { url, referencia, driver }. */
  async subirImagen(archivo) {
    this.validarImagen(archivo);
    return this.driver === 'cloudinary' ? this.subirACloudinary(archivo) : this.guardarLocal(archivo);
  }

  /** Firma de Cloudinary: SHA-1 de los parámetros ordenados alfabéticamente + API secret. */
  static firmar(parametros, apiSecret) {
    const cadena = Object.keys(parametros)
      .sort()
      .map((k) => `${k}=${parametros[k]}`)
      .join('&');
    return createHash('sha1').update(cadena + apiSecret).digest('hex');
  }

  async subirACloudinary(archivo) {
    const { cloudName, apiKey, apiSecret, carpeta } = this.cloudinary;
    const parametros = { folder: carpeta, timestamp: Math.floor(Date.now() / 1000) };
    const form = new FormData();
    form.append('file', new Blob([archivo.buffer], { type: archivo.mimetype }), archivo.originalname);
    form.append('api_key', apiKey);
    form.append('timestamp', String(parametros.timestamp));
    form.append('folder', carpeta);
    form.append('signature', AlmacenamientoService.firmar(parametros, apiSecret));

    let respuesta;
    try {
      respuesta = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      this.logger.error(`Cloudinary no respondió: ${error.message}`);
      throw new BadGatewayException('No se pudo subir la imagen al almacenamiento en la nube');
    }
    const cuerpo = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      this.logger.error(`Cloudinary respondió ${respuesta.status}: ${cuerpo?.error?.message}`);
      throw new BadGatewayException('No se pudo subir la imagen al almacenamiento en la nube');
    }
    this.ultimaSubida = { fecha: new Date().toISOString(), referencia: cuerpo.public_id };
    return { url: cuerpo.secure_url, referencia: cuerpo.public_id, driver: 'cloudinary' };
  }

  async guardarLocal(archivo) {
    const dir = this.config.get('UPLOADS_DIR', 'uploads');
    await mkdir(dir, { recursive: true });
    const nombre = `${randomUUID()}${extname(archivo.originalname || '').toLowerCase() || '.img'}`;
    await writeFile(join(dir, nombre), archivo.buffer);
    const base = this.config.get('PUBLIC_URL', '');
    return { url: `${base}/uploads/${nombre}`, referencia: nombre, driver: 'local' };
  }

  /** Borra una imagen subida antes (Cloudinary: POST /image/destroy firmado; local: borra el archivo). */
  async eliminarImagen(referencia) {
    if (!referencia) return { eliminado: false };
    if (this.driver !== 'cloudinary') {
      await rm(join(this.config.get('UPLOADS_DIR', 'uploads'), basename(referencia)), { force: true });
      return { eliminado: true };
    }
    const { cloudName, apiKey, apiSecret } = this.cloudinary;
    const parametros = { public_id: referencia, timestamp: Math.floor(Date.now() / 1000) };
    const form = new FormData();
    form.append('public_id', referencia);
    form.append('api_key', apiKey);
    form.append('timestamp', String(parametros.timestamp));
    form.append('signature', AlmacenamientoService.firmar(parametros, apiSecret));
    try {
      const respuesta = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000),
      });
      const cuerpo = await respuesta.json().catch(() => ({}));
      return { eliminado: respuesta.ok && cuerpo.result === 'ok', resultado: cuerpo.result ?? cuerpo?.error?.message };
    } catch (error) {
      this.logger.warn(`No se pudo borrar ${referencia} de Cloudinary: ${error.message}`);
      return { eliminado: false, resultado: error.message };
    }
  }

  /**
   * Estado de la integración. Con verificar=true hace una llamada real y autenticada a la
   * Admin API de Cloudinary (GET /ping): confirma que las credenciales sirven sin subir nada.
   */
  async diagnostico({ verificar = false } = {}) {
    if (this.driver !== 'cloudinary') {
      return {
        modo: 'local',
        real: false,
        detalle: 'Sin credenciales de Cloudinary: las imágenes se guardan en disco (solo desarrollo y pruebas)',
      };
    }
    const base = {
      modo: 'cloudinary',
      real: true,
      cloudName: this.cloudinary.cloudName,
      carpeta: this.cloudinary.carpeta,
      ultimaSubida: this.ultimaSubida,
    };
    if (!verificar) return base;
    const { cloudName, apiKey, apiSecret } = this.cloudinary;
    const inicio = Date.now();
    try {
      const respuesta = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/ping`, {
        headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}` },
        signal: AbortSignal.timeout(10000),
      });
      const cuerpo = await respuesta.json().catch(() => ({}));
      return {
        ...base,
        verificacion: {
          ok: respuesta.ok && cuerpo.status === 'ok',
          http: respuesta.status,
          ms: Date.now() - inicio,
          detalle: cuerpo.status ?? cuerpo?.error?.message ?? null,
        },
      };
    } catch (error) {
      return { ...base, verificacion: { ok: false, ms: Date.now() - inicio, detalle: error.message } };
    }
  }
}
