// Utilidades de fecha/hora con zona horaria, usando solo Intl (sin librerías).

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function partsInTz(ts, tz) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = {};
  for (const { type, value } of fmt.formatToParts(new Date(ts))) p[type] = value;
  return p;
}

/** Diferencia (ms) entre la hora local de `tz` y UTC en el instante ts. */
function tzOffset(ts, tz) {
  const p = partsInTz(ts, tz);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** Convierte "YYYY-MM-DD" + "HH:MM" (hora de pared en tz) a timestamp UTC (ms). */
function zonedToUtc(dateStr, timeStr, tz) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const first = wall - tzOffset(wall, tz);
  return wall - tzOffset(first, tz);
}

/** Fecha "YYYY-MM-DD" del instante ts en la zona tz. */
function dateInTz(ts, tz) {
  const p = partsInTz(ts, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

function timeInTz(ts, tz) {
  const p = partsInTz(ts, tz);
  return `${p.hour}:${p.minute}`;
}

function weekdayOf(dateStr) {
  return new Date(dateStr + 'T00:00:00Z').getUTCDay();
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function fromMinutes(min) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

function formatDateLong(ts, tz) {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date(ts));
}

function formatDateTime(ts, tz) {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: tz, weekday: 'short', day: 'numeric', month: 'short',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(ts));
}

function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

module.exports = {
  WEEKDAYS, zonedToUtc, dateInTz, timeInTz, weekdayOf, addDays, toMinutes, fromMinutes,
  formatDateLong, formatDateTime, isValidTimeZone,
};
