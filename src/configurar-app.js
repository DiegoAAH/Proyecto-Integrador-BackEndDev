import { resolve } from 'node:path';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

/** CORS_ORIGINS="https://a.com,https://b.com" limita los orígenes; sin definir se permite cualquiera (desarrollo). */
export function origenesCors(valor) {
  const lista = (valor ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return lista.length ? lista : true;
}

/**
 * Configuración común de la aplicación; la usan main.js y las pruebas de integración
 * para que ambas levanten exactamente la misma API.
 */
export function configurarApp(app) {
  app.setGlobalPrefix('api');
  app.enableCors({ origin: origenesCors(process.env.CORS_ORIGINS) });
  // Detrás del balanceador de Render la IP real llega en X-Forwarded-For (la usa el límite de peticiones).
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.use(
    helmet({
      // La página de demostración usa scripts en línea y el script de Google Identity Services.
      contentSecurityPolicy: false,
      // El popup de "Iniciar sesión con Google" necesita comunicarse con esta ventana.
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      // Las imágenes de /uploads se pueden mostrar desde otro origen (el front).
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.enableShutdownHooks();
  // La validación de cada body/query se declara en el controlador con validar(Dto)
  // (ver src/common/pipes/validar.js), porque en JavaScript Nest no conoce el tipo del parámetro.

  // Página de demostración (public/) e imágenes guardadas con el driver local.
  app.useStaticAssets(resolve('public'));
  app.useStaticAssets(resolve(process.env.UPLOADS_DIR ?? 'uploads'), { prefix: '/uploads' });

  const config = new DocumentBuilder()
    .setTitle('TrackOrder API')
    .setDescription('API REST de gestión y seguimiento de pedidos en tiempo real')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const documento = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, documento);
  return documento;
}
