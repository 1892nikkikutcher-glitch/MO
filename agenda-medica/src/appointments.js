// Lógica de citas: crear, confirmar, cancelar y sincronizar con Google Calendar.
const { db, tx } = require('./db');
const google = require('./google');
const mailer = require('./mailer');
const t = require('./time');
const { getDoctor } = require('./availability');

function getAppointment(id) {
  return db.prepare(`
    SELECT a.*, p.name AS patient_name, p.email AS patient_email, p.phone AS patient_phone,
           du.name AS doctor_name, du.email AS doctor_email
    FROM appointments a
    JOIN users p ON p.id = a.patient_id
    JOIN users du ON du.id = a.doctor_id
    WHERE a.id = ?`).get(id);
}

async function syncToGoogle(appt) {
  const doc = getDoctor(appt.doctor_id);
  if (!doc?.google_refresh_token || appt.google_event_id) return;
  try {
    const eventId = await google.createEvent(doc, appt,
      { name: appt.patient_name, email: appt.patient_email, phone: appt.patient_phone });
    db.prepare('UPDATE appointments SET google_event_id = ? WHERE id = ?').run(eventId, appt.id);
  } catch (e) {
    console.error('[google] no se pudo crear el evento:', e.message);
  }
}

async function removeFromGoogle(appt) {
  if (!appt.google_event_id) return;
  const doc = getDoctor(appt.doctor_id);
  if (!doc?.google_refresh_token) return;
  try {
    await google.deleteEvent(doc, appt.google_event_id);
  } catch (e) {
    console.error('[google] no se pudo borrar el evento:', e.message);
  }
}

/** Crea una cita verificando (dentro de una transacción) que el horario siga libre. */
async function book({ doctorId, patientId, treatmentId, startIso, notes }) {
  const doc = getDoctor(doctorId);
  if (!doc) throw new Error('Médico no encontrado');

  let service = { name: 'Consulta', duration: doc.consultation_minutes, price: doc.consultation_fee, id: null };
  if (treatmentId) {
    const tr = db.prepare('SELECT * FROM treatments WHERE id = ? AND doctor_id = ? AND active = 1').get(treatmentId, doctorId);
    if (!tr) throw new Error('Tratamiento no válido');
    service = { name: tr.name, duration: tr.duration_minutes, price: tr.price, id: tr.id };
  }

  // Verificación contra disponibilidad real (incluye Google Calendar)
  const { getAvailableSlots } = require('./availability');
  const dateStr = t.dateInTz(Date.parse(startIso), doc.timezone);
  const { slots } = await getAvailableSlots(doctorId, dateStr, service.id);
  const slot = slots.find(s => s.start === new Date(startIso).toISOString());
  if (!slot) throw new Error('Ese horario ya no está disponible. Elige otro, por favor.');

  const status = doc.auto_confirm ? 'confirmed' : 'pending';
  const id = tx(() => {
    const clash = db.prepare(`SELECT 1 FROM appointments WHERE doctor_id = ? AND status IN ('pending','confirmed')
                              AND start_at < ? AND end_at > ?`).get(doctorId, slot.end, slot.start);
    if (clash) throw new Error('Ese horario acaba de ser reservado. Elige otro, por favor.');
    const r = db.prepare(`INSERT INTO appointments (doctor_id, patient_id, treatment_id, service_name, start_at, end_at, price, status, notes)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(doctorId, patientId, service.id, service.name, slot.start, slot.end, service.price, status, notes || '');
    db.prepare('INSERT OR IGNORE INTO patient_doctors (patient_id, doctor_id) VALUES (?, ?)').run(patientId, doctorId);
    return Number(r.lastInsertRowid);
  });

  const appt = getAppointment(id);
  if (status === 'confirmed') await syncToGoogle(appt);

  const when = t.formatDateTime(Date.parse(appt.start_at), doc.timezone);
  mailer.send({
    to: doc.email,
    subject: `Nueva cita ${status === 'pending' ? 'por confirmar' : 'agendada'}: ${appt.patient_name}`,
    text: `${appt.patient_name} agendó "${appt.service_name}" para el ${when}.\n` +
      (status === 'pending' ? `Confirma o rechaza la cita en ${process.env.APP_URL || ''}/medico\n` : '') +
      (appt.notes ? `\nNotas: ${appt.notes}\n` : ''),
  });
  mailer.send({
    to: appt.patient_email,
    subject: status === 'pending' ? 'Solicitud de cita recibida' : 'Cita confirmada',
    text: `Hola ${appt.patient_name}:\n\nTu cita "${appt.service_name}" con ${doc.name} el ${when} ` +
      (status === 'pending' ? 'quedó registrada y está pendiente de confirmación por el médico.' : 'está confirmada.') +
      (doc.address ? `\n\nDirección: ${doc.address}` : ''),
  });
  return appt;
}

async function confirm(apptId, doctorId) {
  const appt = getAppointment(apptId);
  if (!appt || appt.doctor_id !== doctorId || appt.status !== 'pending') throw new Error('Cita no válida');
  db.prepare("UPDATE appointments SET status = 'confirmed' WHERE id = ?").run(apptId);
  await syncToGoogle(appt);
  const doc = getDoctor(doctorId);
  mailer.send({
    to: appt.patient_email, subject: 'Tu cita fue confirmada',
    text: `Hola ${appt.patient_name}: ${doc.name} confirmó tu cita "${appt.service_name}" el ` +
      `${t.formatDateTime(Date.parse(appt.start_at), doc.timezone)}.`,
  });
}

async function cancel(apptId, user) {
  const appt = getAppointment(apptId);
  if (!appt || !['pending', 'confirmed'].includes(appt.status)) throw new Error('Cita no válida');
  const isDoctor = user.role === 'doctor' && appt.doctor_id === user.id;
  const isPatient = user.role === 'patient' && appt.patient_id === user.id;
  if (!isDoctor && !isPatient) throw new Error('No autorizado');
  db.prepare("UPDATE appointments SET status = 'cancelled', cancelled_by = ? WHERE id = ?").run(user.role, apptId);
  await removeFromGoogle(appt);
  const doc = getDoctor(appt.doctor_id);
  const when = t.formatDateTime(Date.parse(appt.start_at), doc.timezone);
  mailer.send({
    to: isDoctor ? appt.patient_email : appt.doctor_email,
    subject: 'Cita cancelada',
    text: `La cita "${appt.service_name}" del ${when} (${appt.patient_name} con ${doc.name}) fue cancelada por ` +
      `${isDoctor ? 'el médico' : 'el paciente'}.`,
  });
}

function complete(apptId, doctorId) {
  db.prepare("UPDATE appointments SET status = 'completed' WHERE id = ? AND doctor_id = ? AND status = 'confirmed'")
    .run(apptId, doctorId);
}

/** Archivo .ics para que el paciente agregue la cita a cualquier calendario. */
function toIcs(appt, doc) {
  const fmt = iso => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AgendaMedica//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:cita-${appt.id}@agenda-medica`,
    `DTSTAMP:${fmt(new Date().toISOString())}`,
    `DTSTART:${fmt(appt.start_at)}`,
    `DTEND:${fmt(appt.end_at)}`,
    `SUMMARY:${esc(`${appt.service_name} con ${doc.name}`)}`,
    `LOCATION:${esc(doc.address)}`,
    `DESCRIPTION:${esc(appt.notes)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

function googleTemplateUrl(appt, doc) {
  const fmt = iso => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${appt.service_name} con ${doc.name}`,
    dates: `${fmt(appt.start_at)}/${fmt(appt.end_at)}`,
    location: doc.address || '',
    details: appt.notes || '',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

module.exports = { book, confirm, cancel, complete, getAppointment, toIcs, googleTemplateUrl };
