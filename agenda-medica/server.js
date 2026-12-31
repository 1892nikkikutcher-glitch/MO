// Agenda Médica — servidor principal
try { process.loadEnvFile?.('.env'); } catch { /* sin archivo .env */ }
// En Railway, si no se define APP_URL se usa el dominio público que asigna Railway
if (!process.env.APP_URL && process.env.RAILWAY_PUBLIC_DOMAIN) {
  process.env.APP_URL = `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
}

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');

const { db, tx, dataDir } = require('./src/db');
const SqliteStore = require('./src/session-store');
const t = require('./src/time');
const google = require('./src/google');
const mailer = require('./src/mailer');
const { getAvailableSlots, getDoctor } = require('./src/availability');
const appts = require('./src/appointments');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const APP_URL = process.env.APP_URL || `http://localhost:${PORT}`;
const DEFAULT_TZ = process.env.DEFAULT_TIMEZONE || 'America/Mexico_City';
const DEFAULT_CURRENCY = process.env.DEFAULT_CURRENCY || 'MXN';

// Secreto de sesiones: SESSION_SECRET o, si no existe, uno aleatorio guardado junto a la base de datos
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const fs = require('fs');
  const file = path.join(dataDir, '.session-secret');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch { /* se crea abajo */ }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  store: new SqliteStore(),
  secret: sessionSecret(),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: APP_URL.startsWith('https://'), maxAge: 30 * 86400000 },
}));

// ---------- utilidades para vistas ----------
function money(amount, currency = DEFAULT_CURRENCY) {
  try {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount || 0);
  } catch { return `${amount} ${currency}`; }
}

const STATUS = {
  pending: { label: 'Pendiente', cls: 'warn' },
  confirmed: { label: 'Confirmada', cls: 'ok' },
  cancelled: { label: 'Cancelada', cls: 'muted' },
  completed: { label: 'Atendida', cls: 'info' },
};

app.use((req, res, next) => {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(18).toString('hex');
  res.locals.csrf = req.session.csrf;
  res.locals.user = req.session.userId
    ? db.prepare('SELECT id, role, name, email, phone FROM users WHERE id = ?').get(req.session.userId)
    : null;
  req.user = res.locals.user;
  res.locals.flash = req.session.flash;
  delete req.session.flash;
  Object.assign(res.locals, { t, money, STATUS, APP_URL, path: req.path, googleConfigured: google.isConfigured() });
  if (req.method === 'POST' && req.body?._csrf !== req.session.csrf) {
    return res.status(403).send('Solicitud no válida (CSRF). Recarga la página e inténtalo de nuevo.');
  }
  next();
});

function flash(req, type, msg) { req.session.flash = { type, msg }; }

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
    if (role && req.user.role !== role) return res.status(403).render('error', { title: 'Sin acceso', message: 'Esta sección no está disponible para tu tipo de cuenta.' });
    next();
  };
}

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const safeNext = n => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null);

function login(req, userId) {
  return new Promise((resolve, reject) => req.session.regenerate(err => {
    if (err) return reject(err);
    req.session.userId = userId;
    req.session.csrf = crypto.randomBytes(18).toString('hex');
    resolve();
  }));
}

function homeFor(user) { return user.role === 'doctor' ? '/medico' : '/paciente'; }

// Verificación de salud para el proveedor de hosting
app.get('/salud', (req, res) => res.json({ ok: true }));

// ---------- páginas públicas ----------
function searchDoctors(q) {
  const like = `%${q || ''}%`;
  return db.prepare(`
    SELECT u.id, u.name, d.specialty, d.city, d.address, d.consultation_fee, d.currency, d.bio,
           (SELECT COUNT(*) FROM schedules s WHERE s.doctor_id = u.id) AS has_schedule
    FROM users u JOIN doctors d ON d.user_id = u.id
    WHERE (u.name LIKE ? OR d.specialty LIKE ? OR d.city LIKE ?)
    ORDER BY has_schedule DESC, u.name LIMIT 60`).all(like, like, like);
}

app.get('/', (req, res) => {
  res.render('home', { title: 'Agenda tu cita médica', doctors: searchDoctors('').slice(0, 6) });
});

app.get('/medicos', (req, res) => {
  const q = clean(req.query.q, 100);
  res.render('doctors', { title: 'Médicos', q, doctors: searchDoctors(q) });
});

app.get('/medicos/:id', (req, res) => {
  const doc = getDoctor(Number(req.params.id));
  if (!doc) return res.status(404).render('error', { title: 'No encontrado', message: 'Este médico no existe.' });
  const treatments = db.prepare('SELECT * FROM treatments WHERE doctor_id = ? AND active = 1 ORDER BY name').all(doc.id);
  const schedule = db.prepare('SELECT * FROM schedules WHERE doctor_id = ? ORDER BY weekday, start_time').all(doc.id);
  const today = t.dateInTz(Date.now(), doc.timezone);
  res.render('doctor-profile', {
    title: doc.name, doc, treatments, schedule, today,
    maxDate: t.addDays(today, doc.max_days_ahead),
    selectedTreatment: Number(req.query.tratamiento) || '',
  });
});

app.get('/api/medicos/:id/disponibilidad', wrap(async (req, res) => {
  const fecha = String(req.query.fecha || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return res.status(400).json({ error: 'Fecha inválida' });
  const result = await getAvailableSlots(Number(req.params.id), fecha, Number(req.query.tratamiento) || null);
  res.json(result);
}));

// ---------- autenticación ----------
app.get('/login', (req, res) => res.render('login', { title: 'Iniciar sesión', next: safeNext(req.query.next) || '', email: '' }));

app.post('/login', wrap(async (req, res) => {
  const email = clean(req.body.email, 200).toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.password_hash))) {
    res.locals.flash = { type: 'error', msg: 'Correo o contraseña incorrectos.' };
    return res.status(401).render('login', { title: 'Iniciar sesión', next: safeNext(req.body.next) || '', email });
  }
  await login(req, u.id);
  res.redirect(safeNext(req.body.next) || homeFor(u));
}));

app.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));

app.get('/registro', (req, res) => res.render('register-patient', { title: 'Crear cuenta de paciente', form: {}, next: safeNext(req.query.next) || '' }));

app.post('/registro', wrap(async (req, res) => {
  const form = { name: clean(req.body.name, 120), email: clean(req.body.email, 200).toLowerCase(), phone: clean(req.body.phone, 40) };
  const err = validateAccount(form, req.body.password);
  if (err) {
    res.locals.flash = { type: 'error', msg: err };
    return res.status(400).render('register-patient', { title: 'Crear cuenta de paciente', form, next: safeNext(req.body.next) || '' });
  }
  const hash = await bcrypt.hash(String(req.body.password), 10);
  const r = db.prepare("INSERT INTO users (role, name, email, phone, password_hash) VALUES ('patient', ?, ?, ?, ?)")
    .run(form.name, form.email, form.phone, hash);
  await login(req, Number(r.lastInsertRowid));
  flash(req, 'ok', `¡Bienvenido(a), ${form.name}!`);
  res.redirect(safeNext(req.body.next) || '/paciente');
}));

function validateAccount(form, password) {
  if (form.name.length < 3) return 'Escribe tu nombre completo.';
  if (!isEmail(form.email)) return 'El correo no es válido.';
  if (String(password || '').length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(form.email)) return 'Ya existe una cuenta con ese correo.';
  return null;
}

function findInvitation(token) {
  if (!token) return null;
  return db.prepare(`SELECT i.*, u.name AS patient_name FROM invitations i JOIN users u ON u.id = i.patient_id
                     WHERE i.token = ?`).get(String(token));
}

app.get('/invitacion/:token', (req, res) => {
  const inv = findInvitation(req.params.token);
  if (!inv) return res.status(404).render('error', { title: 'Invitación no encontrada', message: 'El enlace no es válido o ya expiró.' });
  res.render('invitation', { title: 'Te invitaron a Agenda Médica', inv });
});

app.get('/registro/medico', (req, res) => {
  const inv = findInvitation(req.query.invitacion);
  res.render('register-doctor', {
    title: 'Registro de médicos', inv,
    form: { name: inv?.doctor_name || '', email: inv?.doctor_email || '', phone: inv?.doctor_phone || '' },
  });
});

app.post('/registro/medico', wrap(async (req, res) => {
  const inv = findInvitation(req.body.invitacion);
  const form = {
    name: clean(req.body.name, 120), email: clean(req.body.email, 200).toLowerCase(), phone: clean(req.body.phone, 40),
    specialty: clean(req.body.specialty, 120), license_number: clean(req.body.license_number, 60), city: clean(req.body.city, 80),
  };
  let err = validateAccount(form, req.body.password);
  if (!err && !form.specialty) err = 'Indica tu especialidad.';
  if (err) {
    res.locals.flash = { type: 'error', msg: err };
    return res.status(400).render('register-doctor', { title: 'Registro de médicos', inv, form });
  }
  const hash = await bcrypt.hash(String(req.body.password), 10);
  const doctorId = tx(() => {
    const r = db.prepare("INSERT INTO users (role, name, email, phone, password_hash) VALUES ('doctor', ?, ?, ?, ?)")
      .run(form.name, form.email, form.phone, hash);
    const id = Number(r.lastInsertRowid);
    db.prepare(`INSERT INTO doctors (user_id, specialty, license_number, city, timezone, currency) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(id, form.specialty, form.license_number, form.city, DEFAULT_TZ, DEFAULT_CURRENCY);
    // Horario inicial sugerido: lunes a viernes 9-14 y 16-19 (el médico lo ajusta después)
    const ins = db.prepare('INSERT INTO schedules (doctor_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)');
    for (let w = 1; w <= 5; w++) { ins.run(id, w, '09:00', '14:00'); ins.run(id, w, '16:00', '19:00'); }
    return id;
  });

  // Vincula a todos los pacientes que invitaron a este médico (por el enlace o por su correo)
  const pending = db.prepare(`SELECT i.*, u.name AS patient_name, u.email AS patient_email FROM invitations i
      JOIN users u ON u.id = i.patient_id
      WHERE i.status = 'sent' AND (i.token = ? OR lower(i.doctor_email) = ?)`).all(inv?.token || '', form.email);
  for (const i of pending) {
    db.prepare("UPDATE invitations SET status = 'accepted', doctor_user_id = ?, accepted_at = datetime('now') WHERE id = ?").run(doctorId, i.id);
    db.prepare('INSERT OR IGNORE INTO patient_doctors (patient_id, doctor_id) VALUES (?, ?)').run(i.patient_id, doctorId);
    mailer.send({
      to: i.patient_email, subject: `${form.name} ya está en Agenda Médica`,
      text: `Hola ${i.patient_name}:\n\n${form.name} aceptó tu invitación y ya se registró. ` +
        `En cuanto configure su agenda podrás reservar aquí: ${APP_URL}/medicos/${doctorId}`,
    });
  }

  await login(req, doctorId);
  flash(req, 'ok', 'Cuenta creada. Configura tu horario, costos y tratamientos para empezar a recibir citas.');
  res.redirect('/medico/configuracion');
}));

// ---------- citas ----------
app.post('/citas', requireRole('patient'), wrap(async (req, res) => {
  const doctorId = Number(req.body.doctor_id);
  try {
    const appt = await appts.book({
      doctorId, patientId: req.user.id,
      treatmentId: Number(req.body.treatment_id) || null,
      startIso: String(req.body.start || ''),
      notes: clean(req.body.notes, 1000),
    });
    flash(req, 'ok', appt.status === 'confirmed' ? '¡Cita confirmada!' : 'Solicitud enviada. El médico confirmará tu cita.');
    res.redirect('/paciente');
  } catch (e) {
    flash(req, 'error', e.message);
    res.redirect(`/medicos/${doctorId}`);
  }
}));

// Si el paciente no había iniciado sesión al reservar, lo regresamos al perfil del médico
app.get('/citas', (req, res) => res.redirect('/medicos'));

app.post('/citas/:id/cancelar', requireRole(), wrap(async (req, res) => {
  try { await appts.cancel(Number(req.params.id), req.user); flash(req, 'ok', 'Cita cancelada.'); }
  catch (e) { flash(req, 'error', e.message); }
  res.redirect(homeFor(req.user));
}));

app.post('/citas/:id/confirmar', requireRole('doctor'), wrap(async (req, res) => {
  try { await appts.confirm(Number(req.params.id), req.user.id); flash(req, 'ok', 'Cita confirmada.'); }
  catch (e) { flash(req, 'error', e.message); }
  res.redirect('/medico');
}));

app.post('/citas/:id/completar', requireRole('doctor'), (req, res) => {
  appts.complete(Number(req.params.id), req.user.id);
  res.redirect('/medico');
});

app.get('/citas/:id/ics', requireRole(), (req, res) => {
  const a = appts.getAppointment(Number(req.params.id));
  if (!a || (a.patient_id !== req.user.id && a.doctor_id !== req.user.id)) return res.sendStatus(404);
  res.type('text/calendar').attachment(`cita-${a.id}.ics`).send(appts.toIcs(a, getDoctor(a.doctor_id)));
});

// ---------- panel del paciente ----------
app.get('/paciente', requireRole('patient'), (req, res) => {
  const list = db.prepare(`
    SELECT a.*, u.name AS doctor_name, d.address, d.timezone, d.currency, d.specialty
    FROM appointments a JOIN users u ON u.id = a.doctor_id JOIN doctors d ON d.user_id = a.doctor_id
    WHERE a.patient_id = ? ORDER BY a.start_at`).all(req.user.id);
  const now = new Date().toISOString();
  const upcoming = list.filter(a => a.end_at >= now && ['pending', 'confirmed'].includes(a.status));
  const past = list.filter(a => !upcoming.includes(a)).reverse().slice(0, 20);
  for (const a of upcoming) a.googleUrl = appts.googleTemplateUrl(a, { name: a.doctor_name, address: a.address });
  const myDoctors = db.prepare(`SELECT u.id, u.name, d.specialty, d.city FROM patient_doctors pd
      JOIN users u ON u.id = pd.doctor_id JOIN doctors d ON d.user_id = u.id WHERE pd.patient_id = ? ORDER BY u.name`).all(req.user.id);
  const invitations = db.prepare('SELECT * FROM invitations WHERE patient_id = ? ORDER BY id DESC').all(req.user.id);
  res.render('patient-dashboard', { title: 'Mis citas', upcoming, past, myDoctors, invitations });
});

app.post('/paciente/invitar', requireRole('patient'), wrap(async (req, res) => {
  const f = {
    doctor_name: clean(req.body.doctor_name, 120), doctor_email: clean(req.body.doctor_email, 200).toLowerCase(),
    doctor_phone: clean(req.body.doctor_phone, 40), message: clean(req.body.message, 1000),
  };
  if (f.doctor_name.length < 3) { flash(req, 'error', 'Escribe el nombre de tu médico.'); return res.redirect('/paciente#invitar'); }
  if (!f.doctor_email && !f.doctor_phone) { flash(req, 'error', 'Indica el correo o el teléfono (WhatsApp) de tu médico.'); return res.redirect('/paciente#invitar'); }
  if (f.doctor_email && !isEmail(f.doctor_email)) { flash(req, 'error', 'El correo del médico no es válido.'); return res.redirect('/paciente#invitar'); }

  if (f.doctor_email) {
    const existing = db.prepare("SELECT id, role, name FROM users WHERE email = ?").get(f.doctor_email);
    if (existing?.role === 'doctor') {
      db.prepare('INSERT OR IGNORE INTO patient_doctors (patient_id, doctor_id) VALUES (?, ?)').run(req.user.id, existing.id);
      flash(req, 'ok', `${existing.name} ya está registrado(a). Lo agregamos a "Mis médicos".`);
      return res.redirect(`/medicos/${existing.id}`);
    }
  }

  const token = crypto.randomBytes(16).toString('hex');
  const r = db.prepare(`INSERT INTO invitations (patient_id, doctor_name, doctor_email, doctor_phone, message, token)
                        VALUES (?, ?, ?, ?, ?, ?)`).run(req.user.id, f.doctor_name, f.doctor_email || null, f.doctor_phone || null, f.message, token);
  const link = `${APP_URL}/invitacion/${token}`;
  let sent = false;
  if (f.doctor_email) {
    sent = await mailer.send({
      to: f.doctor_email,
      subject: `${req.user.name} quiere agendar citas con usted en línea`,
      text: `Estimado(a) ${f.doctor_name}:\n\n${req.user.name}, su paciente, le invita a unirse a Agenda Médica para ` +
        `poder reservar sus consultas en línea.\n\n${f.message ? `Mensaje: "${f.message}"\n\n` : ''}` +
        `Con Agenda Médica usted configura sus horarios, días de atención, costos y tratamientos, y las citas se ` +
        `sincronizan con su Google Calendar.\n\nRegístrese gratis aquí: ${link}\n`,
    });
  }
  flash(req, 'ok', sent ? 'Invitación enviada por correo. También puedes compartir el enlace por WhatsApp.'
    : 'Invitación creada. Comparte el enlace con tu médico (WhatsApp o correo).');
  res.redirect(`/paciente/invitaciones/${r.lastInsertRowid}`);
}));

app.get('/paciente/invitaciones/:id', requireRole('patient'), (req, res) => {
  const inv = db.prepare('SELECT * FROM invitations WHERE id = ? AND patient_id = ?').get(Number(req.params.id), req.user.id);
  if (!inv) return res.sendStatus(404);
  const link = `${APP_URL}/invitacion/${inv.token}`;
  const msg = `Hola ${inv.doctor_name}, soy ${req.user.name}. Me gustaría agendar mis citas con usted en línea. ` +
    `Puede registrarse gratis aquí: ${link}`;
  const phone = (inv.doctor_phone || '').replace(/\D/g, '');
  res.render('invitation-share', {
    title: 'Comparte tu invitación', inv, link,
    whatsapp: `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
    mailto: `mailto:${inv.doctor_email || ''}?subject=${encodeURIComponent('Invitación a Agenda Médica')}&body=${encodeURIComponent(msg)}`,
  });
});

// ---------- panel del médico ----------
app.get('/medico', requireRole('doctor'), (req, res) => {
  const doc = getDoctor(req.user.id);
  const from = new Date(Date.now() - 12 * 3600000).toISOString();
  const list = db.prepare(`
    SELECT a.*, u.name AS patient_name, u.email AS patient_email, u.phone AS patient_phone
    FROM appointments a JOIN users u ON u.id = a.patient_id
    WHERE a.doctor_id = ? AND a.end_at >= ? AND a.status != 'cancelled' ORDER BY a.start_at LIMIT 200`).all(req.user.id, from);
  const byDay = {};
  for (const a of list) (byDay[t.dateInTz(Date.parse(a.start_at), doc.timezone)] ||= []).push(a);
  const today = t.dateInTz(Date.now(), doc.timezone);
  const stats = {
    today: (byDay[today] || []).length,
    pending: list.filter(a => a.status === 'pending').length,
    week: list.filter(a => t.dateInTz(Date.parse(a.start_at), doc.timezone) <= t.addDays(today, 6)).length,
  };
  const setup = {
    schedule: db.prepare('SELECT COUNT(*) c FROM schedules WHERE doctor_id = ?').get(doc.id).c > 0,
    fee: doc.consultation_fee > 0,
    treatments: db.prepare('SELECT COUNT(*) c FROM treatments WHERE doctor_id = ? AND active = 1').get(doc.id).c > 0,
    google: Boolean(doc.google_refresh_token),
  };
  res.render('doctor-dashboard', { title: 'Mi agenda', doc, byDay, today, stats, setup });
});

app.get('/medico/configuracion', requireRole('doctor'), (req, res) => {
  const doc = getDoctor(req.user.id);
  const schedule = db.prepare('SELECT * FROM schedules WHERE doctor_id = ? ORDER BY weekday, start_time').all(doc.id);
  const byDay = Array.from({ length: 7 }, (_, w) => schedule.filter(s => s.weekday === w));
  res.render('doctor-settings', {
    title: 'Configuración', doc, byDay,
    treatments: db.prepare('SELECT * FROM treatments WHERE doctor_id = ? ORDER BY active DESC, name').all(doc.id),
    timeOff: db.prepare('SELECT * FROM time_off WHERE doctor_id = ? AND date >= ? ORDER BY date')
      .all(doc.id, t.dateInTz(Date.now(), doc.timezone)),
    timezones: Intl.supportedValuesOf('timeZone').filter(z => z.startsWith('America/') || z.startsWith('Europe/') || z === 'UTC'),
    tab: ['perfil', 'horario', 'tratamientos', 'dias', 'google'].includes(req.query.tab) ? req.query.tab : 'perfil',
  });
});

const num = (v, min, max, def) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

app.post('/medico/perfil', requireRole('doctor'), (req, res) => {
  const b = req.body;
  const tz = t.isValidTimeZone(b.timezone) ? b.timezone : DEFAULT_TZ;
  const name = clean(b.name, 120);
  if (name.length >= 3) db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(name, clean(b.phone, 40), req.user.id);
  db.prepare(`UPDATE doctors SET specialty = ?, license_number = ?, bio = ?, address = ?, city = ?, consultation_fee = ?,
      currency = ?, consultation_minutes = ?, slot_step_minutes = ?, min_notice_hours = ?, max_days_ahead = ?,
      timezone = ?, auto_confirm = ? WHERE user_id = ?`).run(
    clean(b.specialty, 120), clean(b.license_number, 60), clean(b.bio, 2000), clean(b.address, 300), clean(b.city, 80),
    num(b.consultation_fee, 0, 1e7, 0), /^[A-Z]{3}$/.test(b.currency) ? b.currency : DEFAULT_CURRENCY,
    num(b.consultation_minutes, 5, 480, 30), num(b.slot_step_minutes, 5, 240, 30), num(b.min_notice_hours, 0, 720, 2),
    num(b.max_days_ahead, 1, 365, 60), tz, b.auto_confirm ? 1 : 0, req.user.id);
  flash(req, 'ok', 'Perfil actualizado.');
  res.redirect('/medico/configuracion?tab=perfil');
});

app.post('/medico/horario', requireRole('doctor'), (req, res) => {
  const rows = [];
  const re = /^([01]\d|2[0-3]):[0-5]\d$/;
  for (let w = 0; w < 7; w++) {
    if (!req.body[`d${w}_on`]) continue;
    const ranges = [];
    for (const k of [1, 2]) {
      const s = req.body[`d${w}_s${k}`], e = req.body[`d${w}_e${k}`];
      if (!s && !e) continue;
      if (!re.test(s) || !re.test(e) || s >= e) {
        flash(req, 'error', `${t.WEEKDAYS[w]}: el horario ${k} no es válido (la hora de inicio debe ser menor que la de fin).`);
        return res.redirect('/medico/configuracion?tab=horario');
      }
      ranges.push([s, e]);
    }
    if (ranges.length === 2 && ranges[0][0] < ranges[1][1] && ranges[1][0] < ranges[0][1]) {
      flash(req, 'error', `${t.WEEKDAYS[w]}: los dos turnos se traslapan.`);
      return res.redirect('/medico/configuracion?tab=horario');
    }
    for (const [s, e] of ranges) rows.push([w, s, e]);
  }
  tx(() => {
    db.prepare('DELETE FROM schedules WHERE doctor_id = ?').run(req.user.id);
    const ins = db.prepare('INSERT INTO schedules (doctor_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)');
    for (const [w, s, e] of rows) ins.run(req.user.id, w, s, e);
  });
  flash(req, 'ok', 'Horario guardado.');
  res.redirect('/medico/configuracion?tab=horario');
});

app.post('/medico/tratamientos', requireRole('doctor'), (req, res) => {
  const name = clean(req.body.name, 120);
  if (!name) { flash(req, 'error', 'El tratamiento necesita un nombre.'); return res.redirect('/medico/configuracion?tab=tratamientos'); }
  db.prepare('INSERT INTO treatments (doctor_id, name, description, duration_minutes, price) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, name, clean(req.body.description, 1000), num(req.body.duration_minutes, 5, 600, 30), num(req.body.price, 0, 1e7, 0));
  flash(req, 'ok', 'Tratamiento agregado.');
  res.redirect('/medico/configuracion?tab=tratamientos');
});

app.post('/medico/tratamientos/:id', requireRole('doctor'), (req, res) => {
  const id = Number(req.params.id);
  if (req.body.action === 'toggle') {
    db.prepare('UPDATE treatments SET active = 1 - active WHERE id = ? AND doctor_id = ?').run(id, req.user.id);
  } else if (req.body.action === 'delete') {
    db.prepare('DELETE FROM treatments WHERE id = ? AND doctor_id = ?').run(id, req.user.id);
  } else {
    const name = clean(req.body.name, 120);
    if (name) db.prepare('UPDATE treatments SET name = ?, description = ?, duration_minutes = ?, price = ? WHERE id = ? AND doctor_id = ?')
      .run(name, clean(req.body.description, 1000), num(req.body.duration_minutes, 5, 600, 30), num(req.body.price, 0, 1e7, 0), id, req.user.id);
  }
  flash(req, 'ok', 'Tratamientos actualizados.');
  res.redirect('/medico/configuracion?tab=tratamientos');
});

app.post('/medico/dias-libres', requireRole('doctor'), (req, res) => {
  const from = String(req.body.from || ''), to = String(req.body.to || req.body.from || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) {
    flash(req, 'error', 'Rango de fechas no válido.');
    return res.redirect('/medico/configuracion?tab=dias');
  }
  const ins = db.prepare('INSERT OR IGNORE INTO time_off (doctor_id, date, reason) VALUES (?, ?, ?)');
  let n = 0;
  for (let d = from; d <= to && n < 366; d = t.addDays(d, 1), n++) ins.run(req.user.id, d, clean(req.body.reason, 200));
  flash(req, 'ok', `${n} día(s) marcados como no laborables.`);
  res.redirect('/medico/configuracion?tab=dias');
});

app.post('/medico/dias-libres/:id/eliminar', requireRole('doctor'), (req, res) => {
  db.prepare('DELETE FROM time_off WHERE id = ? AND doctor_id = ?').run(Number(req.params.id), req.user.id);
  res.redirect('/medico/configuracion?tab=dias');
});

// ---------- Google Calendar ----------
app.get('/google/conectar', requireRole('doctor'), (req, res) => {
  if (!google.isConfigured()) {
    flash(req, 'error', 'La integración con Google no está configurada en el servidor (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).');
    return res.redirect('/medico/configuracion?tab=google');
  }
  req.session.oauthState = crypto.randomBytes(16).toString('hex');
  res.redirect(google.authUrl(req.session.oauthState));
});

app.get('/google/callback', requireRole('doctor'), wrap(async (req, res) => {
  const ok = req.query.state && req.query.state === req.session.oauthState;
  delete req.session.oauthState;
  if (!ok || req.query.error || !req.query.code) {
    flash(req, 'error', 'No se completó la conexión con Google Calendar.');
    return res.redirect('/medico/configuracion?tab=google');
  }
  try {
    await google.handleCallback(req.user.id, String(req.query.code));
    flash(req, 'ok', 'Google Calendar conectado. Tus eventos ocupados ya bloquean horarios y las nuevas citas aparecerán en tu calendario.');
  } catch (e) {
    flash(req, 'error', `Error al conectar con Google: ${e.message}`);
  }
  res.redirect('/medico/configuracion?tab=google');
}));

app.post('/google/desconectar', requireRole('doctor'), wrap(async (req, res) => {
  await google.revoke(getDoctor(req.user.id));
  db.prepare(`UPDATE doctors SET google_email = NULL, google_calendar_id = NULL, google_refresh_token = NULL,
              google_access_token = NULL, google_token_expiry = NULL WHERE user_id = ?`).run(req.user.id);
  flash(req, 'ok', 'Google Calendar desconectado.');
  res.redirect('/medico/configuracion?tab=google');
}));

// Sincroniza hacia Google las citas confirmadas que aún no tienen evento (p. ej. creadas antes de conectar)
app.post('/google/sincronizar', requireRole('doctor'), wrap(async (req, res) => {
  const pendingSync = db.prepare(`SELECT id FROM appointments WHERE doctor_id = ? AND status = 'confirmed'
                                  AND google_event_id IS NULL AND start_at > ?`).all(req.user.id, new Date().toISOString());
  const doc = getDoctor(req.user.id);
  if (!doc.google_refresh_token) return res.redirect('/medico/configuracion?tab=google');
  let n = 0;
  for (const { id } of pendingSync) {
    const a = appts.getAppointment(id);
    try {
      const eventId = await google.createEvent(doc, a, { name: a.patient_name, email: a.patient_email, phone: a.patient_phone });
      db.prepare('UPDATE appointments SET google_event_id = ? WHERE id = ?').run(eventId, id);
      n++;
    } catch (e) { console.error('[google]', e.message); }
  }
  flash(req, 'ok', `${n} cita(s) enviadas a Google Calendar.`);
  res.redirect('/medico/configuracion?tab=google');
}));

// ---------- errores ----------
app.use((req, res) => res.status(404).render('error', { title: 'No encontrado', message: 'La página que buscas no existe.' }));
app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).render('error', { title: 'Error', message: 'Ocurrió un error inesperado. Inténtalo de nuevo.' });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Agenda Médica en ${APP_URL}`);
    if (!google.isConfigured()) console.log('ℹ️  Google Calendar sin configurar (ver README).');
    if (!mailer.isConfigured()) console.log('ℹ️  SMTP sin configurar: los correos se mostrarán en consola.');
  });
}

module.exports = app;
