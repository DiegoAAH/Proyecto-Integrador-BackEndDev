/**
 * Validación de variables de entorno al arrancar (ConfigModule.forRoot({ validate })).
 *
 * Si algo está mal la API no arranca y el mensaje dice exactamente qué corregir; así un
 * despliegue mal configurado falla en el arranque y no en la primera petición de un usuario.
 *
 * - En cualquier entorno: configuración incompleta de Cloudinary, STORAGE_DRIVER inválido o
 *   forzado a "cloudinary" sin credenciales, y GOOGLE_CLIENT_ID con formato incorrecto.
 * - En producción (NODE_ENV=production) además: JWT_SECRET fuerte, base de datos definida,
 *   contraseña del administrador distinta a la de ejemplo, migraciones en lugar de DB_SYNC y
 *   almacenamiento en la nube.
 */
const SECRETOS_DE_EJEMPLO = ['cambia-este-secreto', 'secreto', 'secret', 'changeme'];
const PASSWORDS_DE_EJEMPLO = ['Admin12345', 'admin', 'password'];
const VARIABLES_CLOUDINARY = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];

const vacio = (valor) => valor === undefined || String(valor).trim() === '';

export function validarEntorno(env) {
  const errores = [];
  const produccion = env.NODE_ENV === 'production';

  const cloudinaryDefinidas = VARIABLES_CLOUDINARY.filter((clave) => !vacio(env[clave]));
  if (cloudinaryDefinidas.length > 0 && cloudinaryDefinidas.length < VARIABLES_CLOUDINARY.length) {
    const faltan = VARIABLES_CLOUDINARY.filter((clave) => vacio(env[clave]));
    errores.push(`Configuración de Cloudinary incompleta: faltan ${faltan.join(', ')}`);
  }
  const hayCloudinary = cloudinaryDefinidas.length === VARIABLES_CLOUDINARY.length;

  if (!vacio(env.STORAGE_DRIVER) && !['cloudinary', 'local'].includes(env.STORAGE_DRIVER)) {
    errores.push(`STORAGE_DRIVER debe ser "cloudinary" o "local" (es "${env.STORAGE_DRIVER}")`);
  }
  if (env.STORAGE_DRIVER === 'cloudinary' && !hayCloudinary) {
    errores.push('STORAGE_DRIVER=cloudinary requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET');
  }

  if (!vacio(env.GOOGLE_CLIENT_ID) && !env.GOOGLE_CLIENT_ID.trim().endsWith('.apps.googleusercontent.com')) {
    errores.push('GOOGLE_CLIENT_ID debe ser un Client ID OAuth que termine en .apps.googleusercontent.com');
  }

  if (produccion) {
    const secreto = env.JWT_SECRET ?? '';
    if (secreto.length < 32 || SECRETOS_DE_EJEMPLO.includes(secreto)) {
      errores.push('JWT_SECRET debe tener al menos 32 caracteres y no ser el valor de ejemplo');
    }
    if (vacio(env.DATABASE_URL) && vacio(env.DB_HOST)) {
      errores.push('Define DATABASE_URL (o DB_HOST, DB_USER, DB_PASSWORD y DB_NAME)');
    }
    if (!vacio(env.ADMIN_PASSWORD) && PASSWORDS_DE_EJEMPLO.includes(env.ADMIN_PASSWORD)) {
      errores.push('ADMIN_PASSWORD no puede ser la contraseña de ejemplo');
    }
    if (env.DB_SYNC === 'true') {
      errores.push('DB_SYNC=true puede alterar o borrar columnas en producción; usa DB_MIGRATE=true (migraciones)');
    }
    if (env.DB_DROP_SCHEMA === 'true') {
      errores.push('DB_DROP_SCHEMA=true borra la base al arrancar; nunca lo uses en producción');
    }
    // El disco de Render (y de casi cualquier contenedor) se borra en cada deploy: las imágenes se perderían.
    const driver = env.STORAGE_DRIVER || (hayCloudinary ? 'cloudinary' : 'local');
    if (driver === 'local' && env.ALLOW_LOCAL_STORAGE !== 'true') {
      errores.push(
        'En producción las imágenes deben ir a Cloudinary (define CLOUDINARY_*); ' +
          'usa ALLOW_LOCAL_STORAGE=true solo si el servidor tiene disco persistente',
      );
    }
  }

  if (errores.length) {
    throw new Error(`Configuración inválida:\n  - ${errores.join('\n  - ')}`);
  }
  return env;
}
