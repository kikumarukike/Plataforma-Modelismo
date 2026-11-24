# Hobby Event Judge

A full-stack MVP for hobby/modeling contest registration and judging.

## Stack

- React + Vite frontend
- Node.js + Express backend
- MongoDB + Mongoose database

## Core features

- Register modelists and model entries for events
- Create modelist accounts using phone number and password
- Track modelist city, state/province, country, club, and phone number
- Create disciplines inside each event and assign categories to those event disciplines
- Add judges with discipline eligibility through their modelist profile
- Check in only models that physically arrive at the venue
- Assign judges as evenly as possible across categories
- Prevent judges from judging categories where they have checked-in entries
- Restrict judges to categories matching their eligible disciplines
- Judge login with event-specific PIN
- Anonymous judge screens that hide modelist identities
- Two-step judging flow:
  - Each judge pre-selects exactly 5 models
  - Finalists are scored 1-10 for basic construction, painting, detailing, and presentation
- Results calculation without exposing individual judge scores

## Local setup

1. Install MongoDB locally or provide a MongoDB Atlas connection string.
2. Copy environment files:

```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
```

3. Edit `server/.env` and set a strong `JWT_SECRET`.
4. Install dependencies:

```bash
npm run install:all
```

5. Run both apps:

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api`

## Suggested first workflow

1. Open Admin.
2. Create an event.
3. Add event disciplines like Gundam, Airplanes, Tanks, Cars, Ships.
4. Add categories to the event using those event disciplines.
5. Register modelists and models from the public registration page.
6. At event day, use check-in to mark arrived models.
7. Add judges with their eligible event disciplines.
8. Assign judges to categories.
9. Judges log in and complete pre-selection and scoring.

## Current MVP notes

- Admin routes are intentionally open for quick local prototyping and should be protected before live deployment.
- Modelist passwords are hashed with bcrypt before storage.
- Modelist entry registration now requires a logged-in modelist account.
- Before production, replace the sample `JWT_SECRET`, use HTTPS, add admin authentication, and review local privacy requirements for storing contact information.
- Individual scores are stored but not displayed in the current UI.
- Judge-facing entry data excludes modelist identity.
- Winner calculation is available from the backend results endpoint per event category.

## Últimos cambios implementados

- **Campos de finalista en `Entry`**: `isFinalist`, `preselectVotes` y `placement` viven en el modelo de inscripción, eliminando la tabla `Finalist` separada.
- **Cálculo de finalistas en el backend**: cuando todos los jueces asignados envían su preselección, los 5 más votados se marcan automáticamente como finalistas en `Entry`.
- **Peso de criterios por disciplina**: `scoringWeights` permite configurar (de forma opcional y colapsada) cuánto pesa cada criterio — `basicConstruction`, `painting`, `detailing`, `presentation`. El default es peso 1 para todos.
- **Placement automático ponderado**: cada vez que un juez guarda una calificación, el backend recalcula el `placement` de los finalistas usando los pesos de su disciplina.
- **Portal de jueces robustecido**: flujo de preselección con espera hasta que todos los jueces voten, carga automática de finalistas para el último juez, y mensaje de espera en el paso 2.
- **Sesiones de juez/modelista separadas**: `judgeApi` evita que el token de modelista sobreescriba el de juez cuando ambas sesiones coexisten en el mismo navegador.
- **Gestión de modelistas desde administración**: alta de modelistas, reseteo de contraseñas y edición de roles (`super_admin`, `admin`, `modelist`).
- **Número de jueces por disciplina (`judgesCount`)**: controla el máximo de jueces asignados a cada categoría de esa disciplina.

## Cómo obtener una cuenta de super admin

Al arrancar el servidor por primera vez se crea automáticamente un super admin si no existe ninguno:

- **Email**: `admin@example.com` (configurable vía `SEED_SUPER_ADMIN_EMAIL`)
- **Contraseña**: `admin1234` (configurable vía `SEED_SUPER_ADMIN_PASSWORD`)

Puedes cambiar estas credenciales editando `server/.env` antes del primer arranque:

```env
SEED_SUPER_ADMIN_EMAIL=admin@example.com
SEED_SUPER_ADMIN_PASSWORD=admin1234
```

Si ya existe una cuenta con ese email, el seed se omite. Para crear un super admin manualmente después:

```js
// mongosh
use hobby_events
db.modelists.updateOne(
  { email: "tu@correo.com" },
  { $set: { systemRole: "super_admin" } }
)
```

## Observaciones del club (reunión 18 nov 2026)

Retroalimentación de la plática con el club de modelismo — pendientes a trabajar:

Todos los puntos atendidos:
- (1) **Captcha en crear cuenta** — Cloudflare Turnstile, `TURNSTILE_SECRET_KEY` (server) + `VITE_TURNSTILE_SITE_KEY` (client); sin llaves la verificación se omite en dev.
- (2) **Confirmación por correo** — token de un solo uso 24h (modelo `EmailToken`), link `CLIENT_ORIGIN/verify-email`, reenvío sin revelar existencia de cuenta, registro de modelos bloqueado hasta verificar (solo si `SMTP_HOST` configurado; sin SMTP el link va a consola y no se bloquea). Cuentas solo-teléfono exentas. El mismo mecanismo servirá para reset de contraseña (tipo `reset-password` ya soportado en el modelo).
- (3-11) Numerar categorías, confirmación de preselección, ocultar porcentajes en jueceo, papeletas por concursante/individual, número de modelo simplificado `MDL-0001`, comentario "opcional" inline, dropdown de calificación, tabla de ganadores, PDF de ganadores.


## Configuración para producción — tareas externas

Checklist de servicios/llaves que hay que registrar fuera del código (en orden sugerido):

### 1. Cloudflare Turnstile (captcha del registro)
1. Entrar a https://dash.cloudflare.com → crear cuenta gratis (o login)
2. Menú **Turnstile** → **Add site**
3. Nombre: cualquiera · Dominios: el dominio real del deploy (ej. `jueceo.modeltoys.com`); para pruebas locales agregar `localhost`
4. Copiar llaves:
   - **Site key** → `client/.env` → `VITE_TURNSTILE_SITE_KEY=...`
   - **Secret key** → `server/.env` → `TURNSTILE_SECRET_KEY=...`
5. Reiniciar ambos servers. Sin llaves, el captcha se omite (modo dev).

### 2. SMTP para correos (verificación de email)
Opciones (cualquiera funciona, es SMTP estándar):
- **Brevo** (ex-Sendinblue): gratis hasta 300 correos/día — https://www.brevo.com → SMTP & API → copiar host/puerto/user/pass
- **SendGrid**: gratis 100 correos/día — https://sendgrid.com → Settings → API Keys
- **Gmail**: cuenta de Google → Seguridad → verificación en 2 pasos → "Contraseñas de aplicación" → `smtp.gmail.com:587` con la app password (límite ~500/día, cuenta personal — no recomendado para volumen)

Variables en `server/.env`:
```
SMTP_HOST=smtp-relay.brevo.com   (o el del proveedor)
SMTP_PORT=587
SMTP_SECURE=false               (true solo si el puerto es 465)
SMTP_USER=<usuario/email>
SMTP_PASS=<password o api key>
SMTP_FROM="Jueceo Modelismo <jueceo@tudominio.com>"
```
Sin `SMTP_HOST` los correos se imprimen en consola del server y no se exige verificación (modo dev).

### 3. Dominio + hosting (para publicar el registro)
- **Dominio**: registrar uno (Namecheap, Cloudflare Registrar, etc.)
- **DNS/WAF gratis**: apuntar el dominio a Cloudflare → HTTPS + protección DDoS + Turnstile bajo el mismo panel
- **Hosting del server**: VPS (Railway, Render, Hetzner, DigitalOcean) o server propio del club
- **`CLIENT_ORIGIN`** en `server/.env` → dominio real; `VITE_API_URL` en `client/.env` → `https://api.tudominio.com/api`
- **`TRUST_PROXY=true`** en `server/.env` si va detrás de nginx/proxy (para rate limiting por IP real)

### 4. MongoDB en producción
- **MongoDB Atlas** (gratis tier M0): https://cloud.mongodb.com → crear cluster → usuario DB → allowlist IP del server → `MONGODB_URI=mongodb+srv://...` en `server/.env`
- O MongoDB en el mismo VPS del server (con backups propios)

### 5. JWT_SECRET de producción
Generar uno largo y aleatorio: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` → `server/.env` → `JWT_SECRET=...`

### 6. Seed de admin
`SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD` en `server/.env` — poner credenciales reales y NO las del ejemplo.

## Pendientes y notas de mejora

- Proteger las rutas de administración antes de producción (actualmente abiertas para prototipado local).
- **Auditoría de permisos por rol**: corroborar que solo los roles correctos puedan realizar cada acción/edición, tanto en backend (middleware `requireRole`/`requireSystemRole`/`requireEventAdmin`) como en el frontend (ocultar/deshabilitar acciones según el rol del usuario). Revisar: edición de eventos (solo super_admin), mesa de registro y edición/deshacer de entradas, gestión de modelistas y jueces, asignación manual/automática, cierre de registro, y acciones de jueceo.
- Cambiar `JWT_SECRET` por un valor largo y aleatorio, usar HTTPS y cookies `secure` en producción.
- Rate limiting activo por IP: API general 1200 req/min (`RATE_LIMIT_API_MAX`), endpoints de autenticación 100 req/5min (`RATE_LIMIT_AUTH_MAX`). Detrás de proxy/nginx configurar `TRUST_PROXY=true` para IPs reales. Un rate limit por IP no detiene un DDoS distribuido real — para eso hace falta protección a nivel red (Cloudflare, etc.).
- Sistemas de jueceo configurables por evento: hoy el flujo es fijo (corte `preselectCount` + calificación ponderada 1-5). Referencias para implementar otros formatos: **IPMS 1-2-3** (cortes sucesivos por deliberación de equipo, sin puntajes), **AMPS** (sistema abierto: equipo de 4 jueces, se descarta la nota más baja, medallas oro/plata/bronce por umbral contra un estándar — no contra otros modelos), **Chicago Rules/Open Judging** (cada juez vota Oro/Plata/Bronce/Sin premio). También considerar: medios puntos en la escala y el "drop lowest score" de AMPS cuando haya paneles de 4+ jueces.
- Criterios de scoring configurables (más allá de los cuatro fijos actuales), por ejemplo `posing` para Gundam o `composición` para dioramas. Diseño propuesto: el evento define un pool de criterios (default los 4 IPMS), cada categoría hereda el pool y puede agregar extras; `Score` pasa de 4 campos fijos a un mapa `values` por clave de criterio; `scoringWeights` ya funciona por clave sin cambios; `ScoringWeightsModal` ya acepta lista dinámica. Pendiente decidir si las categorías especiales del calendario lo requieren.
- Página pública de resultados / podio por categoría y evento.
- Exportación de resultados a CSV y pantalla de proyección (el PDF de ganadores ya está).
- ~~Verificación de correo y flujo de recuperación de contraseña~~ (hecho: `EmailToken` + Turnstile + SMTP Brevo; `/forgot-password` → `/reset-password` invalida sesiones previas).
- Limpieza periódica de tokens de refresco expirados.
- Mejoras de UX en móviles y accesibilidad.
- Revisión de privacidad para datos de contacto según jurisdicción.
