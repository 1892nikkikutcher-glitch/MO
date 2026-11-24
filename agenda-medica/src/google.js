// Integración con Google Calendar (OAuth 2.0 + API REST) usando fetch, sin SDK.
//  - Google → plataforma: se consulta freeBusy para bloquear horarios ocupados.
//  - Plataforma → Google: cada cita confirmada se crea como evento (y se borra al cancelar).
const { db } = require('./db');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/calendar/v3';
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',   // crear/borrar eventos
  'https://www.googleapis.com/auth/calendar.readonly', // freeBusy y datos del calendario
];

function isConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function redirectUri() {
  return `${process.env.APP_URL || 'http://localhost:3000'}/google/callback`;
}

function authUrl(state) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline', // para recibir refresh_token
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${q}`;
}

async function tokenRequest(params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      ...params,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`OAuth: ${data.error_description || data.error || res.status}`);
  return data;
}

/** Intercambia el código de autorización y guarda los tokens del médico. */
async function handleCallback(doctorId, code) {
  const tok = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  const current = db.prepare('SELECT google_refresh_token FROM doctors WHERE user_id = ?').get(doctorId);
  const refresh = tok.refresh_token || current?.google_refresh_token;
  if (!refresh) throw new Error('Google no devolvió refresh_token; revoca el acceso y vuelve a conectar.');
  db.prepare(`UPDATE doctors SET google_refresh_token = ?, google_access_token = ?, google_token_expiry = ?
              WHERE user_id = ?`).run(refresh, tok.access_token, Date.now() + (tok.expires_in - 60) * 1000, doctorId);

  const doc = db.prepare('SELECT * FROM doctors WHERE user_id = ?').get(doctorId);
  const cal = await api(doc, 'GET', '/calendars/primary');
  db.prepare('UPDATE doctors SET google_email = ?, google_calendar_id = ? WHERE user_id = ?')
    .run(cal.id, 'primary', doctorId);
}

async function accessToken(doc) {
  if (doc.google_access_token && doc.google_token_expiry > Date.now()) return doc.google_access_token;
  const tok = await tokenRequest({ refresh_token: doc.google_refresh_token, grant_type: 'refresh_token' });
  const expiry = Date.now() + (tok.expires_in - 60) * 1000;
  db.prepare('UPDATE doctors SET google_access_token = ?, google_token_expiry = ? WHERE user_id = ?')
    .run(tok.access_token, expiry, doc.user_id);
  doc.google_access_token = tok.access_token;
  doc.google_token_expiry = expiry;
  return tok.access_token;
}

async function api(doc, method, path, body) {
  const token = await accessToken(doc);
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204 || res.status === 410) return null; // borrado / ya no existe
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Calendar API ${res.status}: ${data.error?.message || 'error'}`);
  return data;
}

function calendarId(doc) {
  return encodeURIComponent(doc.google_calendar_id || 'primary');
}

/** Intervalos ocupados del calendario del médico entre timeMin y timeMax (ISO). */
async function freeBusy(doc, timeMin, timeMax) {
  const data = await api(doc, 'POST', '/freeBusy', {
    timeMin, timeMax, items: [{ id: doc.google_calendar_id || 'primary' }],
  });
  const cal = Object.values(data.calendars || {})[0] || {};
  if (cal.errors?.length) throw new Error(cal.errors.map(e => e.reason).join(', '));
  return cal.busy || [];
}

/** Crea el evento de la cita en el calendario del médico e invita al paciente. */
async function createEvent(doc, appt, patient) {
  const ev = await api(doc, 'POST', `/calendars/${calendarId(doc)}/events?sendUpdates=all`, {
    summary: `Cita: ${patient.name} — ${appt.service_name}`,
    description: [
      `Paciente: ${patient.name}`,
      `Correo: ${patient.email}`,
      patient.phone ? `Teléfono: ${patient.phone}` : null,
      `Servicio: ${appt.service_name}`,
      appt.notes ? `Notas del paciente: ${appt.notes}` : null,
      '',
      'Agendada desde la plataforma de citas.',
    ].filter(v => v !== null).join('\n'),
    location: doc.address || undefined,
    start: { dateTime: appt.start_at, timeZone: doc.timezone },
    end: { dateTime: appt.end_at, timeZone: doc.timezone },
    attendees: [{ email: patient.email, displayName: patient.name }],
    reminders: { useDefault: true },
    extendedProperties: { private: { agendaMedicaAppointmentId: String(appt.id) } },
  });
  return ev.id;
}

async function deleteEvent(doc, eventId) {
  await api(doc, 'DELETE', `/calendars/${calendarId(doc)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`);
}

async function revoke(doc) {
  if (!doc.google_refresh_token) return;
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(doc.google_refresh_token)}`, { method: 'POST' })
    .catch(() => {});
}

module.exports = { isConfigured, authUrl, handleCallback, freeBusy, createEvent, deleteEvent, revoke };
