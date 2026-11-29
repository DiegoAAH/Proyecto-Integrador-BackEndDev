import { resolve } from 'node:path';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Configuración común de la aplicación; la usan main.js y las pruebas de integración
 * para que ambas levanten exactamente la misma API.
 */
export function configurarApp(app) {
  app.setGlobalPrefix('api');
  app.enableCors();
  // La validación de cada body/query se declara en el controlador con validar(Dto)
  // (ver src/common/pipes/validar.js), porque en JavaScript Nest no conoce el tipo del parámetro.

  // Página de demostración (public/) e imágenes guardadas con el driver local.
  app.useStaticAssets(resolve('public'));
  app.useStaticAssets(resolve(process.env.UPLOADS_DIR ?? 'uploads'), { prefix: '/uploads' });

  const config = new DocumentBuilder()
    .setTitle('TrackOrder API')
    .setDescription('API REST de gestión y seguimiento de pedidos en tiempo real')
    .setVersion('0.2.0')
    .addBearerAuth()
    .build();
  const documento = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, documento);
  return documento;
}
