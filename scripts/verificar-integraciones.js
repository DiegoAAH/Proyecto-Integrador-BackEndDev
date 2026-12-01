/**
 * Evidencia reproducible de las integraciones externas: npm run verificar:integraciones
 *
 * Usa el MISMO código de producción (AlmacenamientoService, GoogleTokenVerifier, DivisasService)
 * contra los servicios reales, sin base de datos ni servidor levantado. Escribe un reporte en
 * docs/evidencias/ (Markdown + JSON) con cada paso, su resultado y su duración, sin secretos.
 *
 * Opciones:
 *   --token <ID token de Google>   verifica un login real (o GOOGLE_ID_TOKEN en el entorno)
 *   --conservar                    no borra la imagen de prueba de Cloudinary (para abrir la URL)
 *   --sin-reporte                  solo imprime en consola
 *
 * Resultado por paso: OK, FALLO u OMITIDO (falta configuración). Sale con código 1 si algo falló.
 */
import 'reflect-metadata';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AlmacenamientoService } from '../src/archivos/almacenamiento.service';
import { GoogleTokenVerifier } from '../src/auth/google-token.verifier';
import { DivisasService } from '../src/divisas/divisas.service';

if (existsSync('.env')) process.loadEnvFile('.env'); // no sobrescribe variables ya definidas

const args = process.argv.slice(2);
const opcion = (nombre) => args.includes(nombre);
const valor = (nombre) => (args.includes(nombre) ? args[args.indexOf(nombre) + 1] : undefined);
const config = { get: (clave, porDefecto) => process.env[clave] || porDefecto };

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const enmascarar = (texto = '') => (texto.length <= 4 ? '****' : `${'*'.repeat(Math.min(texto.length - 4, 8))}${texto.slice(-4)}`);
const enmascararEmail = (email = '') => email.replace(/^(.).*(@.*)$/, '$1***$2');

const pasos = [];
async function paso(integracion, nombre, fn) {
  const inicio = Date.now();
  let resultado;
  try {
    const salida = await fn();
    resultado = salida?.omitido
      ? { resultado: 'OMITIDO', detalle: salida.omitido }
      : { resultado: 'OK', detalle: salida ?? '' };
  } catch (error) {
    resultado = { resultado: 'FALLO', detalle: error.response?.message ?? error.message };
  }
  const registro = { integracion, paso: nombre, ...resultado, ms: Date.now() - inicio };
  pasos.push(registro);
  const icono = { OK: '✔', FALLO: '✖', OMITIDO: '–' }[registro.resultado];
  console.log(`${icono} [${integracion}] ${nombre} (${registro.ms} ms) ${typeof registro.detalle === 'string' ? registro.detalle : JSON.stringify(registro.detalle)}`);
  return registro;
}
const exigir = (condicion, mensaje) => {
  if (!condicion) throw new Error(mensaje);
};

async function cloudinary() {
  process.env.CLOUDINARY_FOLDER = process.env.CLOUDINARY_FOLDER_EVIDENCIAS || 'trackorder-evidencias';
  const servicio = new AlmacenamientoService({ get: (k, d) => (k === 'STORAGE_DRIVER' ? undefined : config.get(k, d)) });
  if (servicio.driver !== 'cloudinary') {
    await paso('Cloudinary', 'Credenciales', () => ({ omitido: 'Faltan CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET' }));
    return;
  }
  await paso('Cloudinary', 'Credenciales', () => `cloud "${servicio.cloudinary.cloudName}", api key ${enmascarar(servicio.cloudinary.apiKey)}`);
  const ping = await paso('Cloudinary', 'Admin API GET /ping (credenciales válidas)', async () => {
    const { verificacion } = await servicio.diagnostico({ verificar: true });
    exigir(verificacion.ok, `HTTP ${verificacion.http ?? '-'}: ${verificacion.detalle}`);
    return `HTTP ${verificacion.http}, status "${verificacion.detalle}"`;
  });
  if (ping.resultado !== 'OK') return;

  let subida;
  await paso('Cloudinary', 'Subida firmada POST /image/upload', async () => {
    subida = await servicio.subirImagen({ buffer: PNG_1X1, mimetype: 'image/png', size: PNG_1X1.length, originalname: 'evidencia.png' });
    exigir(subida.url.startsWith('https://res.cloudinary.com/'), `URL inesperada: ${subida.url}`);
    return { url: subida.url, public_id: subida.referencia };
  });
  if (!subida) return;
  await paso('Cloudinary', 'Descarga pública desde la CDN', async () => {
    const r = await fetch(subida.url, { signal: AbortSignal.timeout(10000) });
    exigir(r.ok, `HTTP ${r.status}`);
    const tipo = r.headers.get('content-type');
    exigir(tipo?.startsWith('image/'), `content-type ${tipo}`);
    return `HTTP ${r.status}, ${tipo}, ${(await r.arrayBuffer()).byteLength} bytes`;
  });
  if (opcion('--conservar')) {
    await paso('Cloudinary', 'Borrado de la imagen de prueba', () => ({ omitido: `--conservar: la imagen sigue en ${subida.url}` }));
  } else {
    await paso('Cloudinary', 'Borrado firmado POST /image/destroy', async () => {
      const r = await servicio.eliminarImagen(subida.referencia);
      exigir(r.eliminado, `Cloudinary respondió "${r.resultado}"`);
      return `result "${r.resultado}"`;
    });
  }
  await paso('Cloudinary', 'Credenciales incorrectas se rechazan (502 controlado)', async () => {
    const mal = new AlmacenamientoService({ get: (k, d) => (k === 'CLOUDINARY_API_SECRET' ? 'incorrecto' : k === 'STORAGE_DRIVER' ? undefined : config.get(k, d)) });
    try {
      await mal.subirImagen({ buffer: PNG_1X1, mimetype: 'image/png', size: PNG_1X1.length, originalname: 'x.png' });
    } catch (error) {
      exigir(error.getStatus?.() === 502, `se esperaba 502 y fue ${error.getStatus?.() ?? error.message}`);
      return 'Cloudinary rechazó la firma; la API responde 502 sin exponer el detalle';
    }
    throw new Error('Cloudinary aceptó una firma inválida');
  });
}

async function google() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    await paso('Google', 'Client ID', () => ({ omitido: 'Falta GOOGLE_CLIENT_ID' }));
    return;
  }
  const verificador = new GoogleTokenVerifier(config);
  await paso('Google', 'Client ID', () => {
    exigir(clientId.endsWith('.apps.googleusercontent.com'), 'No termina en .apps.googleusercontent.com');
    return clientId;
  });
  await paso('Google', 'Llaves públicas de Google (firma de los ID tokens)', async () => {
    const { verificacion } = await verificador.diagnostico({ verificar: true });
    exigir(verificacion.ok, verificacion.detalle);
    return verificacion.detalle;
  });
  const token = valor('--token') || process.env.GOOGLE_ID_TOKEN;
  if (!token) {
    await paso('Google', 'Verificación de un ID token real', () => ({
      omitido: 'Sin token: pasa --token <ID token> (ver docs/integraciones.md, "Obtener un ID token")',
    }));
    return;
  }
  const real = await paso('Google', 'Verificación de un ID token real (firma, audience, expiración)', async () => {
    const perfil = await verificador.verificar(token);
    const [, payload] = token.split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    exigir(claims.aud === clientId, 'audience distinto al Client ID');
    return {
      email: enmascararEmail(perfil.email),
      emisor: claims.iss,
      audience: claims.aud,
      expira: new Date(claims.exp * 1000).toISOString(),
    };
  });
  if (real.resultado !== 'OK') return;
  await paso('Google', 'Un token alterado se rechaza (401)', async () => {
    const [h, p, f] = token.split('.');
    try {
      await verificador.verificar(`${h}.${p}.${f.slice(0, -4)}AAAA`);
    } catch (error) {
      exigir(error.getStatus?.() === 401, `se esperaba 401 y fue ${error.getStatus?.()}`);
      return 'Firma inválida → 401 Token de Google inválido';
    }
    throw new Error('Se aceptó un token alterado');
  });
}

async function frankfurter() {
  const servicio = new DivisasService(config);
  await paso('Frankfurter', 'Tipo de cambio real MXN → USD', async () => {
    const { verificacion } = await servicio.diagnostico({ verificar: true });
    exigir(verificacion.ok, `HTTP ${verificacion.http ?? '-'} ${verificacion.detalle ?? ''}`);
    return verificacion.detalle;
  });
}

function guardarReporte() {
  const fecha = new Date();
  let commit = 'desconocido';
  try {
    commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {}
  const datos = { fecha: fecha.toISOString(), commit, node: process.version, pasos };
  const dir = join('docs', 'evidencias');
  mkdirSync(dir, { recursive: true });
  const nombre = `integraciones-${fecha.toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
  writeFileSync(join(dir, `${nombre}.json`), `${JSON.stringify(datos, null, 2)}\n`);
  const detalle = (d) => (typeof d === 'string' ? d : Object.entries(d).map(([k, v]) => `${k}: ${v}`).join('; ')).replace(/\|/g, '\\|');
  const md = [
    `# Evidencia de integraciones externas`,
    '',
    `- Fecha: ${datos.fecha}`,
    `- Commit: \`${commit}\``,
    `- Node: ${datos.node}`,
    `- Comando: \`npm run verificar:integraciones\``,
    '',
    '| Integración | Paso | Resultado | ms | Detalle |',
    '|---|---|---|---|---|',
    ...pasos.map((p) => `| ${p.integracion} | ${p.paso} | **${p.resultado}** | ${p.ms} | ${detalle(p.detalle)} |`),
    '',
  ].join('\n');
  writeFileSync(join(dir, `${nombre}.md`), md);
  console.log(`\nReporte: ${join(dir, `${nombre}.md`)}`);
}

async function main() {
  console.log('Verificando integraciones contra los servicios reales...\n');
  await cloudinary();
  await google();
  await frankfurter();
  const cuenta = (r) => pasos.filter((p) => p.resultado === r).length;
  console.log(`\n${cuenta('OK')} OK · ${cuenta('FALLO')} con fallo · ${cuenta('OMITIDO')} omitidos`);
  if (!opcion('--sin-reporte')) guardarReporte();
  process.exitCode = cuenta('FALLO') ? 1 : 0;
}

main();
