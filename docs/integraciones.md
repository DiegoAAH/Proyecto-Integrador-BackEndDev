# Integraciones externas: qué es real, qué es simulado y cómo comprobarlo

Este documento separa **lo verificado contra el servicio real** de **lo simulado** (mocks en las pruebas
o modo local en desarrollo), y da los comandos para reproducir cada verificación.

## Resumen

| Integración | En producción (Render) | En local sin credenciales | En `npm test` / `npm run test:e2e` | Verificación real |
|---|---|---|---|---|
| **Cloudinary** (imágenes de productos) | API REST firmada de Cloudinary | **Simulado**: driver `local`, guarda en `./uploads` | **Simulado**: `fetch` falso (unitarias) y driver `local` (integración) | `npm run verificar:integraciones`, `npm run test:integraciones`, job `integraciones` de CI, `GET /api/health/integraciones?verificar=true` |
| **Google** (inicio de sesión) | `verifyIdToken` de `google-auth-library` contra las llaves de Google | **Deshabilitado**: `POST /api/auth/google` → 503 y la página avisa que no está configurado | **Simulado**: `OAuth2Client` falso (unitarias) y `GoogleTokenVerifier` sustituido (integración) | Igual que Cloudinary; el login completo necesita un ID token real (ver abajo) |
| **Frankfurter** (tipo de cambio) | API pública real, sin key | **Real** (necesita internet) | **Simulado**: `fetch` falso, para no depender de la red | `npm run verificar:integraciones`, `npm run test:integraciones` |
| **PostgreSQL** | Base administrada de Render | **Real** (Docker) | **Real**: base `trackorder_test` | Las 4 suites de integración y `GET /api/health` (`baseDeDatos: "ok"`) |
| **Socket.IO** (tiempo real) | Real | Real | **Real**: las pruebas abren sockets y esperan los eventos | `test/pedidos.e2e-spec.js`, `test/incidencias.e2e-spec.js` |
| **Deploy a Render** | Deploy Hook desde GitHub Actions | — | — | Depende del secreto `RENDER_DEPLOY_HOOK_URL`; sin él, CI lo omite con un aviso |

**Regla:** un paso sin credenciales sale como **OMITIDO**, nunca como aprobado. Las pruebas que usan mocks
lo dicen en su nombre o en un comentario, y `GET /api/health/integraciones` responde `real: false` cuando
una integración corre en modo local.

## Cómo comprobarlo

### 1. Script de evidencia (sin base de datos ni servidor)

```bash
npm run verificar:integraciones                       # Cloudinary + Google (llaves) + Frankfurter
npm run verificar:integraciones -- --token <ID_TOKEN> # además, un login real de Google
npm run verificar:integraciones -- --conservar        # deja la imagen en Cloudinary para abrir la URL
```

Usa el mismo código que producción (`AlmacenamientoService`, `GoogleTokenVerifier`, `DivisasService`) y
toma las credenciales de `.env`. Escribe un reporte en `docs/evidencias/integraciones-<fecha>.md` (y `.json`)
con cada paso, su resultado, su duración, el commit y la versión de Node. No guarda secretos: la API key
sale enmascarada y el email de Google como `a***@gmail.com`.

| Integración | Pasos |
|---|---|
| Cloudinary | credenciales → `GET /ping` de la Admin API → subida firmada → descarga pública desde `res.cloudinary.com` (HTTP 200, `image/*`) → borrado firmado (`/image/destroy`) → una firma incorrecta se rechaza con 502 controlado |
| Google | formato del Client ID → descarga de las llaves públicas de Google → verificación de un ID token real (firma, `aud` = nuestro Client ID, expiración) → un token alterado se rechaza con 401 |
| Frankfurter | tasa real MXN → USD |

### 2. Pruebas automatizadas contra los servicios reales

```bash
docker compose up -d db
npm run test:integraciones
```

`test/integraciones-reales.e2e-spec.js` levanta **toda la API** (sin mocks) y prueba el flujo de punta a punta:
el vendedor sube la imagen de un producto por HTTP, la URL guardada apunta a `res.cloudinary.com`, la imagen
se descarga de la CDN, y al final se borra de la cuenta. Con `GOOGLE_ID_TOKEN` también hace login real
con Google y usa el JWT emitido en una ruta protegida. Los bloques sin credenciales aparecen como
*skipped* en el resumen de Jest y con un aviso en consola.

Esta suite no corre en `npm run test:e2e` para que CI no dependa de la red ni de cuentas externas.

### 3. En el servidor desplegado

Como administrador:

```
GET /api/health/integraciones                 # modo de cada integración y última operación real
GET /api/health/integraciones?verificar=true  # además llama en ese momento a Cloudinary, Google y Frankfurter
```

Ejemplo de respuesta con Cloudinary y Google configurados:

```json
{
  "entorno": "production",
  "verificado": true,
  "integraciones": {
    "cloudinary": {
      "modo": "cloudinary", "real": true, "cloudName": "…", "carpeta": "trackorder",
      "ultimaSubida": { "fecha": "…", "referencia": "trackorder/abc123" },
      "verificacion": { "ok": true, "http": 200, "ms": 180, "detalle": "ok" }
    },
    "google": {
      "modo": "google", "real": true, "clientId": "….apps.googleusercontent.com",
      "ultimaVerificacion": { "fecha": "…", "emisor": "https://accounts.google.com", "dominio": "gmail.com" },
      "verificacion": { "ok": true, "ms": 95, "detalle": "2 llaves públicas de Google" }
    },
    "frankfurter": { "modo": "frankfurter", "real": true, "verificacion": { "ok": true, "http": 200, "detalle": "1 MXN = 0.05 USD (…)" } }
  }
}
```

`ultimaSubida` y `ultimaVerificacion` se llenan cuando ocurre una subida o un login real desde que arrancó el
proceso: son la prueba de que en ese despliegue la operación pasó por el servicio externo.

### 4. En CI

El job `integraciones` de `.github/workflows/ci.yml` corre el script en cada push a `main` (y con
*Run workflow*) usando los secretos del repositorio `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
`CLOUDINARY_API_SECRET` y `GOOGLE_CLIENT_ID`. El reporte queda como artefacto `evidencia-integraciones`
del run. El login de Google con token no corre en CI porque el ID token dura una hora.

## Configuración

### Cloudinary

1. Crea una cuenta gratuita en cloudinary.com.
2. En *Settings → API Keys* copia **Cloud name**, **API Key** y **API Secret** a `.env`
   (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
3. `npm run verificar:integraciones`: los pasos de Cloudinary deben salir **OK**.

Si defines solo algunas de las tres variables, la API no arranca y dice cuáles faltan, en lugar de
caer en silencio al disco local.

### Google

1. En Google Cloud Console: *APIs y servicios → Credenciales → Crear ID de cliente de OAuth → Aplicación web*.
2. En **Orígenes de JavaScript autorizados** agrega `http://localhost:3000`, `http://localhost` y la URL de Render.
3. Si la pantalla de consentimiento está en modo *Testing*, agrega las cuentas que harán la demostración como *usuarios de prueba*.
4. Copia el Client ID a `GOOGLE_CLIENT_ID` en `.env` (y en Render).

#### Obtener un ID token para la verificación

1. `npm run start:dev` y abre http://localhost:3000.
2. Abre las herramientas de desarrollador (F12) → pestaña **Red**.
3. Haz clic en *Iniciar sesión con Google* y elige la cuenta.
4. Selecciona la petición `google` (`POST /api/auth/google`) → **Carga útil** → copia el valor de `idToken`.
5. Úsalo antes de una hora: `npm run verificar:integraciones -- --token <idToken>` o
   `GOOGLE_ID_TOKEN=<idToken> npm run test:integraciones` (PowerShell: `$env:GOOGLE_ID_TOKEN="<idToken>"; npm run test:integraciones`).

El token identifica a la cuenta de Google: no lo subas al repositorio. El reporte solo guarda el email enmascarado.

## Qué funciona en local

| Funcionalidad | Sin configurar nada extra | Requiere |
|---|---|---|
| Registro, login JWT, roles, catálogo, pedidos, máquina de estados, incidencias, reseñas, direcciones | ✔ | Docker (PostgreSQL) |
| Tiempo real (Socket.IO) y página de demostración | ✔ | — |
| Imágenes de productos | ✔ en disco (`./uploads`), **no** en la nube | Cloudinary para la nube |
| Login con Google | ✖ (503; la página avisa que falta) | `GOOGLE_CLIENT_ID` |
| Total del pedido en otra moneda | ✔ si hay internet | — |
| Pruebas unitarias | ✔ (sin base de datos ni red) | — |
| Pruebas de integración | ✔ | Docker (PostgreSQL) |
| Pruebas de integraciones reales | Solo Frankfurter | Credenciales de Cloudinary / Google |
