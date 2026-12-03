# TrackOrder

Sistema de gestión y seguimiento de pedidos en tiempo real. Proyecto integrador de Angel Barbarin y Diego Alvarez (Tecnologías de desarrollo en el servidor, ITESO).

El backend es un **monolito modular orientado a eventos** (patrón MVC) construido con NestJS, PostgreSQL y Socket.IO, escrito en **JavaScript**.

## Requisitos

- Node.js 22 o superior
- Docker y Docker Compose (para la base de datos), o un PostgreSQL 16 local

## Cómo correrlo en local

```bash
cp .env.example .env         # en Windows PowerShell: Copy-Item .env.example .env
docker compose up -d db      # levanta PostgreSQL
npm install
npm run db:migrar            # crea las tablas con las migraciones (o DB_SYNC=true en desarrollo)
npm run seed                 # opcional: cuentas, tienda y un pedido de demostración
npm run start:dev            # API en http://localhost:3000/api
```

- Página de demostración (login, catálogo, pedidos y eventos en tiempo real): http://localhost:3000
- Documentación interactiva (Swagger): http://localhost:3000/api/docs · contrato en [`docs/openapi.json`](docs/openapi.json)
- Verificación rápida: `GET http://localhost:3000/api/health`

Para levantar todo (API + base de datos) en contenedores: `docker compose up --build`.

Cuentas de `npm run seed` (contraseña `Demo12345`): `cliente@trackorder.local`, `vendedor@trackorder.local`, `repartidor@trackorder.local`. El administrador se crea al arrancar con `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

### Variables opcionales

| Variable | Para qué |
|---|---|
| `GOOGLE_CLIENT_ID` | Login con Google. Client ID OAuth 2.0 de tipo *Aplicación web* con `http://localhost:3000` en *Orígenes de JavaScript autorizados*. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Imágenes de productos en la nube. Sin ellas se guardan en `./uploads` (solo desarrollo). |
| `DATABASE_URL`, `DB_SSL` | Conexión en la nube (Render, RDS). Tiene prioridad sobre `DB_HOST`, `DB_PORT`... |
| `FX_API_URL` | API de tipo de cambio (por defecto Frankfurter, sin API key). |
| `CORS_ORIGINS`, `AUTH_RATE_LIMIT`, `TRUST_PROXY` | Producción: orígenes permitidos, intentos de login por minuto (10) y proxy de confianza. Ver [Producción](#producción). |

## Integraciones externas: verificadas vs. simuladas

Detalle completo, configuración y evidencia en **[docs/integraciones.md](docs/integraciones.md)**.

| Integración | Producción | Local sin credenciales | Pruebas automáticas (`test`, `test:e2e`) | Cómo verificarla contra el servicio real |
|---|---|---|---|---|
| Cloudinary | Real | Simulado: disco `./uploads` | Simulado (mocks / driver local) | `npm run verificar:integraciones` · `npm run test:integraciones` |
| Google | Real | Deshabilitado (503) | Simulado (verificador falso) | Igual, con un ID token real (`--token`) |
| Frankfurter | Real | Real | Simulado (sin red) | Igual (no requiere credenciales) |
| PostgreSQL, Socket.IO | Real | Real | Real | `npm run test:e2e` |

En un servidor corriendo, `GET /api/health/integraciones?verificar=true` (admin) llama a cada servicio en ese
momento y responde `real: false` para lo que esté en modo local.

## Pruebas

```bash
npm test                        # unitarias (src/**/*.spec.js), no necesitan base de datos
npm run test:e2e                # integración (test/*.e2e-spec.js): levantan la API contra PostgreSQL
npm run test:cov                # unitarias con cobertura
npm run test:integraciones      # integración SIN mocks contra Cloudinary, Google y Frankfurter (credenciales en .env)
npm run verificar:integraciones # evidencia de las integraciones reales, con reporte en docs/evidencias/
```

Las de integración usan la base `trackorder_test` (se borra al iniciar cada archivo). `docker compose` la crea sola con un volumen nuevo; si tu volumen ya existía, créala una vez:

```bash
docker compose exec db createdb -U trackorder trackorder_test
```

Las pruebas están repartidas según el módulo de cada integrante (ver la tabla de módulos más abajo):

| Integrante | Unitarias | Integración |
|---|---|---|
| Angel Barbarin | `src/catalogo/catalogo.service.spec.js`, `src/archivos/almacenamiento.service.spec.js`, `src/notificaciones/notificaciones.gateway.spec.js`, `src/pedidos/incidencias.service.spec.js`, `src/config/validar-entorno.spec.js` | `test/catalogo.e2e-spec.js`, `test/incidencias.e2e-spec.js`, `test/salud.e2e-spec.js`, `test/integraciones-reales.e2e-spec.js` |
| Diego Alvarez | `src/pedidos/maquina-estados.spec.js`, `src/pedidos/pedidos.service.spec.js`, `src/direcciones/direcciones.service.spec.js`, `src/resenas/resenas.service.spec.js`, `src/auth/google-auth.spec.js`, `src/divisas/divisas.service.spec.js` | `test/pedidos.e2e-spec.js`, `test/clientes.e2e-spec.js`, `test/migraciones.e2e-spec.js` |

## CI/CD y despliegue

- `.github/workflows/ci.yml`: en cada push y PR corre las pruebas unitarias y de integración (con un PostgreSQL de servicio), hace el build y construye la imagen Docker. En push a `main`, si todo pasa, dispara el deploy en Render. El job `integraciones` corre `npm run verificar:integraciones` con los secretos `CLOUDINARY_*` y `GOOGLE_CLIENT_ID` del repositorio y guarda el reporte como artefacto.
- `render.yaml`: blueprint de Render (API en Docker + PostgreSQL). Pasos: en Render, *New → Blueprint* con este repositorio; captura `ADMIN_*`, `GOOGLE_CLIENT_ID` y `CLOUDINARY_*`; copia el *Deploy Hook* del servicio y guárdalo en GitHub como secreto `RENDER_DEPLOY_HOOK_URL`.

## Producción

La imagen Docker corre con `NODE_ENV=production`, y en ese modo la API **no arranca** si la configuración es insegura o incompleta (`src/config/validar-entorno.js`). El mensaje dice exactamente qué falta:

- `JWT_SECRET` de al menos 32 caracteres y distinto al de ejemplo (Render lo genera).
- `ADMIN_PASSWORD` distinta a la de ejemplo, base de datos definida y `DB_DROP_SCHEMA` apagado.
- Cloudinary configurado: el disco de Render se borra en cada deploy y las imágenes se perderían. `ALLOW_LOCAL_STORAGE=true` lo permite solo con disco persistente.
- En cualquier entorno: Cloudinary a medias, `STORAGE_DRIVER` inválido o `GOOGLE_CLIENT_ID` mal formado.

Además:

| Medida | Dónde |
|---|---|
| Cabeceras de seguridad (helmet), compatibles con el popup de Google | `src/configurar-app.js` |
| CORS limitado a `CORS_ORIGINS` (sin definir: cualquiera, solo desarrollo) | `src/configurar-app.js` |
| Límite de intentos en `/api/auth/login`, `/registro` y `/google` (`AUTH_RATE_LIMIT` por minuto e IP, 10 por defecto; 429 al excederlo) | `src/auth/auth.controller.js` |
| IP real detrás del balanceador de Render (`TRUST_PROXY=1`) | `render.yaml` |
| `GET /api/health` comprueba la base de datos y responde 503 si no hay conexión (lo usan Render y el `HEALTHCHECK` de Docker) | `src/health.controller.js` |
| Cierre ordenado de conexiones al detener el contenedor | `enableShutdownHooks()` |
| El contenedor corre con el usuario `node`, no como root | `Dockerfile` |

### Base de datos y migraciones

El esquema de producción se crea con migraciones versionadas en `src/database/migraciones/` (TypeORM). En Render, `DB_MIGRATE=true` las aplica al arrancar, y con `NODE_ENV=production` la API no arranca si `DB_SYNC=true`. En desarrollo y en las pruebas se puede seguir usando `DB_SYNC=true`, pero no mezcles los dos modos en la misma base.

```bash
npm run db:migrar                 # aplica las migraciones pendientes
npm run db:revertir               # deshace la última
npm run db:generar -- <nombre>    # genera una migración con la diferencia entre entidades y migraciones
```

`db:generar` trabaja sobre una base desechable (`trackorder_migraciones`); créala una vez con `docker compose exec db createdb -U trackorder trackorder_migraciones`. `test/migraciones.e2e-spec.js` comprueba que las migraciones dejan el esquema idéntico a las entidades y que se pueden revertir.

Para la demostración final, ver el [guion](docs/demostracion-final.md).

## Estructura

```
src/
  main.js, configurar-app.js   arranque, prefijo /api, seguridad HTTP, archivos estáticos y Swagger
  config/                      validación de variables de entorno al arrancar
  health.controller.js         salud (/api/health) y estado de las integraciones
  app.module.js                conexión a PostgreSQL y registro de módulos
  database/                    lista de entidades, DataSource y migraciones
  common/                      decoradores, guardias, validación y utilidades compartidas
  auth/, usuarios/             registro, login (JWT y Google), roles y administración de cuentas
  catalogo/                    tiendas y productos (incluye imagen del producto)
  archivos/                    almacenamiento de archivos (Cloudinary o local)
  direcciones/                 direcciones de entrega del cliente
  pedidos/                     checkout, máquina de estados, repartidor, incidencias e historial
  notificaciones/              gateway Socket.IO (namespace /tiempo-real)
  divisas/                     tipo de cambio con la API externa Frankfurter
  resenas/                     calificaciones de tiendas
public/                        página de demostración
scripts/                       seed, migraciones y verificación de integraciones
test/                          pruebas de integración y su configuración
docs/                          reportes de avance y contrato OpenAPI
```

Cada módulo sigue MVC: la **entidad** TypeORM es el modelo, el **controlador** recibe la petición HTTP y valida el DTO, el **servicio** aplica las reglas de negocio y la respuesta JSON es la vista.

| Módulo | Recursos y operaciones | Responsable |
|---|---|---|
| `auth`, `usuarios` | Registro, login JWT, login con Google, roles | Base común |
| `catalogo`, `archivos` | Tiendas (CRUD), productos (CRUD), imagen en la nube | Angel Barbarin |
| `pedidos` (incidencias), `notificaciones` | Incidencias (CRUD), tiempo real con Socket.IO | Angel Barbarin |
| `pedidos` | Pedidos (crear, consultar, cambiar estado, asignar repartidor, cancelar) e historial | Diego Alvarez |
| `direcciones`, `resenas`, `divisas` | Direcciones (CRUD), reseñas (CRUD), API externa, Google, CI/CD | Diego Alvarez |

El equipo empezó con tres integrantes. Cuando uno dio de baja la materia, su parte (pedidos e incidencias) se repartió entre los dos.

### Tiempo real

Conéctate con Socket.IO al namespace `/tiempo-real` mandando el JWT:

```js
const socket = io('http://localhost:3000/tiempo-real', { auth: { token: accessToken } });
socket.on('pedido.estado_cambiado', (evento) => console.log(evento));
```

Eventos: `pedido.creado`, `pedido.estado_cambiado`, `pedido.asignado`, `pedido.incidencia`. Cada usuario solo recibe los de sus pedidos (cliente, vendedor dueño de la tienda, repartidor asignado y administradores). Si estuvo desconectado, `GET /api/pedidos/{id}/eventos` devuelve el historial completo.

## NestJS en JavaScript

NestJS usa decoradores (`@Controller`, `@Get`, `@Column`...), que JavaScript todavía no soporta de forma nativa. Por eso el código pasa por **Babel** (`babel.config.json`): `npm start` lo traduce al vuelo y `npm run build` genera la carpeta `dist/` que se usa en producción y en Docker.

Hay tres diferencias con los ejemplos de NestJS en TypeScript (la documentación oficial muestra ambas versiones con la pestaña **JS**):

- Las dependencias de una clase se declaran con `@Dependencies(...)` y se reciben en el constructor en el mismo orden.
- Los parámetros de una ruta se indican con `@Bind(Param('id'), Body(...), ...)` en lugar de decorar cada parámetro.
- Cada body o query se valida con `validar(MiDto)` (`src/common/pipes/validar.js`), y en las entidades cada `@Column` lleva su `type`.

NestJS 12 se publica como módulos ESM. Node los carga sin problema, pero Jest no; por eso `jest.config.js` pasa esos paquetes por un Babel mínimo (`test/config/babel-esm-jest.cjs`).

## Documentación

- [Segundo avance (PDF)](docs/TrackOrder_Segundo_Avance.pdf): estado funcional, reparto del trabajo, matriz de requisitos y pruebas.
- [Integraciones externas](docs/integraciones.md): qué está verificado contra el servicio real, qué está simulado y cómo reproducirlo. Reportes en [`docs/evidencias/`](docs/evidencias/).
- [Guion de la demostración final](docs/demostracion-final.md).
- [Primer avance (PDF)](docs/TrackOrder_Primer_Avance.pdf) y su [versión en Markdown](docs/primer-avance.md): arquitectura, modelo de datos y API inicial.
- [Contrato OpenAPI](docs/openapi.json), también navegable en `/api/docs` con la API corriendo.
