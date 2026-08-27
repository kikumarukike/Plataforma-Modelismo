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

## Pendientes y notas de mejora

- Proteger las rutas de administración antes de producción (actualmente abiertas para prototipado local).
- Cambiar `JWT_SECRET` por un valor largo y aleatorio, usar HTTPS y cookies `secure` en producción.
- Criterios de scoring configurables por disciplina (más allá de los cuatro fijos actuales), por ejemplo `posing` para Gundam.
- Página pública de resultados / podio por categoría y evento.
- Exportación de resultados (CSV, PDF, pantalla de proyección).
- Verificación de correo y flujo de recuperación de contraseña.
- Limpieza periódica de tokens de refresco expirados.
- Mejoras de UX en móviles y accesibilidad.
- Revisión de privacidad para datos de contacto según jurisdicción.
