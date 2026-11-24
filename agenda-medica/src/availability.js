// Cálculo de horarios disponibles de un médico para una fecha.
const { db } = require('./db');
const t = require('./time');
const google = require('./google');

function getDoctor(doctorId) {
  return db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, d.*
    FROM users u JOIN doctors d ON d.user_id = u.id
    WHERE u.id = ?`).get(doctorId);
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Devuelve { slots: [{start, end, label}], reason?, googleWarning? }
 * - Respeta horario semanal, días no laborables, citas existentes,
 *   eventos ocupados en Google Calendar, anticipación mínima y días máximos.
 */
async function getAvailableSlots(doctorId, dateStr, treatmentId) {
  const doc = getDoctor(doctorId);
  if (!doc) return { slots: [], reason: 'Médico no encontrado' };
  const tz = doc.timezone;
  const now = Date.now();

  const today = t.dateInTz(now, tz);
  if (dateStr < today) return { slots: [], reason: 'La fecha ya pasó' };
  if (dateStr > t.addDays(today, doc.max_days_ahead)) {
    return { slots: [], reason: `Solo se puede agendar con ${doc.max_days_ahead} días de anticipación` };
  }

  let duration = doc.consultation_minutes;
  if (treatmentId) {
    const tr = db.prepare('SELECT * FROM treatments WHERE id = ? AND doctor_id = ? AND active = 1').get(treatmentId, doctorId);
    if (!tr) return { slots: [], reason: 'Tratamiento no válido' };
    duration = tr.duration_minutes;
  }

  const off = db.prepare('SELECT reason FROM time_off WHERE doctor_id = ? AND date = ?').get(doctorId, dateStr);
  if (off) return { slots: [], reason: `Día no laborable${off.reason ? ': ' + off.reason : ''}` };

  const blocks = db.prepare('SELECT * FROM schedules WHERE doctor_id = ? AND weekday = ? ORDER BY start_time')
    .all(doctorId, t.weekdayOf(dateStr));
  if (!blocks.length) return { slots: [], reason: 'El médico no atiende este día' };

  const dayStart = t.zonedToUtc(dateStr, '00:00', tz);
  const dayEnd = t.zonedToUtc(t.addDays(dateStr, 1), '00:00', tz);

  // Intervalos ocupados: citas en la base de datos…
  const busy = db.prepare(`
    SELECT start_at, end_at FROM appointments
    WHERE doctor_id = ? AND status IN ('pending','confirmed') AND start_at < ? AND end_at > ?`)
    .all(doctorId, new Date(dayEnd).toISOString(), new Date(dayStart).toISOString())
    .map(a => [Date.parse(a.start_at), Date.parse(a.end_at)]);

  // …y eventos del Google Calendar del médico (sincronización Google → plataforma)
  let googleWarning;
  if (doc.google_refresh_token) {
    try {
      const gBusy = await google.freeBusy(doc, new Date(dayStart).toISOString(), new Date(dayEnd).toISOString());
      busy.push(...gBusy.map(b => [Date.parse(b.start), Date.parse(b.end)]));
    } catch (e) {
      console.error('[google] freeBusy falló:', e.message);
      googleWarning = 'No se pudo consultar Google Calendar; se muestran horarios según la agenda interna.';
    }
  }

  const earliest = now + doc.min_notice_hours * 3600 * 1000;
  const step = Math.max(5, doc.slot_step_minutes);
  const slots = [];
  for (const b of blocks) {
    const bStart = t.toMinutes(b.start_time);
    const bEnd = t.toMinutes(b.end_time);
    for (let m = bStart; m + duration <= bEnd; m += step) {
      const start = t.zonedToUtc(dateStr, t.fromMinutes(m), tz);
      const end = start + duration * 60000;
      if (start < earliest) continue;
      if (busy.some(([bs, be]) => overlaps(start, end, bs, be))) continue;
      slots.push({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), label: t.fromMinutes(m) });
    }
  }
  return {
    slots, googleWarning, duration,
    reason: slots.length ? undefined : 'No hay horarios disponibles este día',
  };
}

module.exports = { getAvailableSlots, getDoctor };
