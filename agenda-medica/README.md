# Agenda Médica

Plataforma web para que los pacientes agenden citas con sus médicos, con invitaciones para médicos que aún no están registrados y sincronización con Google Calendar.

## Funciones

**Pacientes**
- Buscar médicos por nombre, especialidad o ciudad.
- Ver el perfil del médico: costo de consulta, tratamientos (con duración y precio), días y horarios de atención.
- Reservar en horarios realmente disponibles (agenda interna + Google Calendar del médico).
- Cancelar citas, agregarlas a Google Calendar o descargar el `.ics`.
- **Invitar a su médico** si no está registrado: por correo (automático) y por WhatsApp o desde su propio correo, con un enlace de registro personalizado. Cuando el médico se registra, se le avisa al paciente y el médico aparece en "Mis médicos".

**Médicos**
- Registro (con datos precargados si llegó por una invitación).
- Configuración:
  - Perfil: especialidad, cédula, presentación, dirección, ciudad.
  - Costo de consulta, moneda, duración de la consulta, intervalo entre horarios, anticipación mínima, días a futuro y zona horaria.
  - Confirmación automática o manual de citas.
  - Horario semanal: hasta 2 turnos por día.
  - Tratamientos: nombre, descripción, duración y precio (se pueden ocultar o eliminar).
  - Días no laborables (rangos de fechas).
  - Conexión con Google Calendar.
- Agenda con las citas por día: confirmar, marcar como atendida y cancelar.
- Enlace público para compartir con sus pacientes.

**Sincronización con Google Calendar**
- Google → plataforma: los eventos ocupados del calendario del médico bloquean esos horarios (API `freeBusy`, en tiempo real).
- Plataforma → Google: cada cita confirmada se crea como evento en el calendario del médico e invita al paciente (le llega a su calendario). Si se cancela, el evento se borra.
- El botón "Enviar citas pendientes a Google" sincroniza las citas confirmadas antes de conectar la cuenta.

## Requisitos

- Node.js **22.5 o superior** (usa el SQLite integrado de Node; no requiere instalar una base de datos).

## Instalación

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run seed
```

```bash
npm start
```

Abre http://localhost:3000. El comando `seed` crea cuentas de prueba (contraseña `demo1234`):
- Médicos: `ana@demo.com`, `luis@demo.com`
- Paciente: `maria@demo.com`

## Configurar Google Calendar

1. Entra a https://console.cloud.google.com y crea un proyecto.
2. En **APIs y servicios → Biblioteca**, habilita **Google Calendar API**.
3. En **Pantalla de consentimiento de OAuth**, configura la app (tipo "Externo") y agrega los permisos
   `.../auth/calendar.events` y `.../auth/calendar.readonly`. Mientras esté en modo de prueba, agrega como
   "usuarios de prueba" los correos de los médicos.
4. En **Credenciales → Crear credenciales → ID de cliente de OAuth**, tipo **Aplicación web**.
   URI de redireccionamiento autorizado: `{APP_URL}/google/callback` (ej. `http://localhost:3000/google/callback`).
5. Copia el ID y el secreto en `.env` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) y reinicia.
6. Cada médico entra a **Configuración → Google Calendar → Conectar**.

> Para producción con muchos médicos, Google exige verificar la app porque usa permisos de calendario.

## Configurar el correo

Llena las variables `SMTP_*` en `.env` (sirve Gmail con contraseña de aplicación, SendGrid, Amazon SES, etc.). Sin SMTP, los correos se imprimen en la consola. El paciente siempre puede compartir la invitación por WhatsApp o copiando el enlace.

## Estructura

```
server.js              Rutas y controladores
src/db.js              Esquema SQLite
src/availability.js    Cálculo de horarios disponibles
src/appointments.js    Reservar, confirmar, cancelar y sincronizar citas
src/google.js          OAuth y API de Google Calendar
src/mailer.js          Envío de correos
src/time.js            Zonas horarias y formatos de fecha
views/                 Plantillas EJS
public/styles.css      Estilos
scripts/seed.js        Datos de demostración
```

## Publicar en Railway

La app está lista para Railway: usa el puerto, el dominio público (`RAILWAY_PUBLIC_DOMAIN`) y el volumen
(`RAILWAY_VOLUME_MOUNT_PATH`) que Railway asigna, y genera sola el secreto de sesiones si no defines `SESSION_SECRET`.

1. En https://railway.com crea un proyecto: **New Project → Deploy from GitHub repo** y elige este repositorio.
2. En el servicio, **Settings → Source → Root Directory**: `/agenda-medica`.
3. **Volumen (obligatorio, aquí se guarda la base de datos):** clic derecho en el servicio → **Attach volume**, ruta de montaje `/data`.
4. **Settings → Networking → Generate Domain** para obtener la dirección pública (`https://….up.railway.app`).
5. Variables opcionales en **Variables**: `DEFAULT_TIMEZONE`, `DEFAULT_CURRENCY`, `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `SMTP_*`, `MAIL_FROM`. Si usas un dominio propio, define también `APP_URL`.
6. En Google Cloud agrega el URI de redireccionamiento `https://TU-DOMINIO/google/callback`.

Notas: usa una sola réplica (SQLite vive en el volumen). La dirección `/salud` sirve como verificación de salud.

## Para producción

- Usa HTTPS y pon `APP_URL=https://tu-dominio` y un `SESSION_SECRET` largo y aleatorio.
- Respalda el archivo `data/agenda.db` (o migra a PostgreSQL si esperas mucho volumen).
- Pendientes recomendados: recuperación de contraseña, verificación de correo, recordatorios automáticos (correo o WhatsApp) antes de la cita, pagos en línea y límite de intentos de inicio de sesión.
