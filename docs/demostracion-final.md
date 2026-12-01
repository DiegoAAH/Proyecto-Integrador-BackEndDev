# Guion de la demostración final

Duración estimada: 15 minutos. Todo se puede hacer en local (`http://localhost:3000`) o en Render
(cambia la URL). Las cuentas de demostración salen de `npm run seed` (contraseña `Demo12345`).

## Antes de la demostración (el día anterior)

- [ ] `.env` con `CLOUDINARY_*` y `GOOGLE_CLIENT_ID` reales; en Google Cloud, las cuentas de la demo como usuarios de prueba.
- [ ] `docker compose up -d db`, `npm ci`, `npm run seed`.
- [ ] `npm run test:all`: todo en verde.
- [ ] `npm run verificar:integraciones -- --token <idToken>` (ver [integraciones.md](integraciones.md)): todos los pasos **OK**. Sube el reporte de `docs/evidencias/` al repositorio.
- [ ] `npm run test:integraciones` con `GOOGLE_ID_TOKEN`: 0 *skipped*.
- [ ] En Render: el último deploy está en verde y `GET /api/health` responde `baseDeDatos: "ok"`.
- [ ] Ten abiertas tres ventanas (cliente, vendedor, repartidor) en `http://localhost:3000`, cada una en un perfil o en modo incógnito.

## Guion

| # | Qué se muestra | Cómo | Qué demuestra |
|---|---|---|---|
| 1 | Salud | `GET /api/health` | API arriba y conectada a PostgreSQL |
| 2 | Integraciones | Como admin: `GET /api/health/integraciones?verificar=true` en Swagger (`/api/docs`) | Cloudinary, Google y Frankfurter respondiendo **en ese momento**, con `real: true` |
| 3 | Login con Google | Botón *Iniciar sesión con Google* en la página | ID token verificado en el backend; la API emite su propio JWT con rol `cliente` |
| 4 | Imagen en la nube | Como vendedor: `POST /api/productos/{id}/imagen` en Swagger | La URL devuelta es `https://res.cloudinary.com/...`; ábrela en el navegador. Vuelve a llamar al paso 2: `ultimaSubida` ya tiene fecha |
| 5 | Pedido en tiempo real | Cliente crea un pedido; vendedor lo confirma y lo prepara; asigna repartidor | Eventos `pedido.creado`, `pedido.estado_cambiado`, `pedido.asignado` llegan a cada ventana |
| 6 | Máquina de estados | Cliente intenta pasar el pedido a `entregado` | 403 (rol) / 400 (transición inválida) con mensaje claro |
| 7 | Incidencia | Repartidor reporta *"El portón está cerrado"*; vendedor la resuelve con resolución | Aviso `pedido.incidencia` en vivo; historial `GET /api/pedidos/{id}/eventos` con ambos eventos |
| 8 | Reglas de incidencias | Repartidor intenta resolverla (403); vendedor sin resolución (400); reportar en un pedido entregado (400) | Permisos por rol y reglas de negocio |
| 9 | Divisas | `GET /api/pedidos/{id}/total?moneda=USD` | Consumo de API externa real |
| 10 | Seguridad | 11 logins fallidos seguidos | 429 *Too Many Requests* |
| 11 | Pruebas y CI | GitHub → Actions: último run en verde y artefacto `evidencia-integraciones` | Unitarias, integración, build, Docker y evidencia de integraciones automatizadas |

## Si algo falla en vivo

| Síntoma | Causa probable | Plan B |
|---|---|---|
| Botón de Google no aparece | `GOOGLE_CLIENT_ID` vacío u origen no autorizado | Mostrar el reporte de `docs/evidencias/` y el job de CI |
| Google: *"Token de Google inválido"* | Cuenta no agregada como usuario de prueba o origen distinto | Usar una cuenta de prueba registrada |
| Subida de imagen 502 | Credenciales de Cloudinary o red | `GET /api/health/integraciones?verificar=true` dice el motivo; mostrar el reporte |
| Render tarda en responder | El plan gratuito se duerme tras 15 min sin uso | Abrir `/api/health` 1 minuto antes de empezar |
| La API no arranca en Render | Falta una variable de producción | El log de Render lista exactamente cuáles (`Configuración inválida: ...`) |
