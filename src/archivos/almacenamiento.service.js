import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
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
    this.driver = config.get('STORAGE_DRIVER') ?? (hayCloudinary ? 'cloudinary' : 'local');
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
}
