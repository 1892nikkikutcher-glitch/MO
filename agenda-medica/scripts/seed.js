// Datos de demostración: 2 médicos y 1 paciente. Uso: npm run seed
const bcrypt = require('bcryptjs');
const { db } = require('../src/db');

const hash = bcrypt.hashSync('demo1234', 10);
function user(role, name, email, phone) {
  const u = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (u) return u.id;
  return Number(db.prepare('INSERT INTO users (role, name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)')
    .run(role, name, email, phone, hash).lastInsertRowid);
}
function doctor(id, d, schedule, treatments) {
  if (db.prepare('SELECT 1 FROM doctors WHERE user_id = ?').get(id)) return;
  db.prepare(`INSERT INTO doctors (user_id, specialty, license_number, bio, address, city, consultation_fee, currency, consultation_minutes, slot_step_minutes)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, d.specialty, d.license, d.bio, d.address, d.city, d.fee, 'MXN', d.minutes, d.step);
  for (const [w, s, e] of schedule) db.prepare('INSERT INTO schedules (doctor_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)').run(id, w, s, e);
  for (const [n, desc, min, price] of treatments) db.prepare('INSERT INTO treatments (doctor_id, name, description, duration_minutes, price) VALUES (?, ?, ?, ?, ?)').run(id, n, desc, min, price);
}

const ana = user('doctor', 'Dra. Ana López', 'ana@demo.com', '+52 55 1111 2222');
doctor(ana, { specialty: 'Odontología', license: '12345678', bio: 'Cirujana dentista con 12 años de experiencia.\nAtención a adultos y niños.', address: 'Av. Reforma 123, Consultorio 4', city: 'Ciudad de México', fee: 600, minutes: 30, step: 30 },
  [1, 2, 3, 4, 5].flatMap(w => [[w, '09:00', '14:00'], [w, '16:00', '19:00']]).concat([[6, '09:00', '13:00']]),
  [['Limpieza dental', 'Profilaxis y revisión', 45, 800], ['Resina', 'Por pieza', 60, 1200], ['Blanqueamiento', 'Sesión en consultorio', 90, 3500]]);

const luis = user('doctor', 'Dr. Luis Martínez', 'luis@demo.com', '+52 33 3333 4444');
doctor(luis, { specialty: 'Fisioterapia', license: '87654321', bio: 'Rehabilitación deportiva y dolor de espalda.', address: 'Calle Juárez 45', city: 'Guadalajara', fee: 500, minutes: 50, step: 60 },
  [[1, '08:00', '15:00'], [3, '08:00', '15:00'], [5, '08:00', '15:00']],
  [['Sesión de fisioterapia', 'Terapia manual y ejercicios', 50, 550], ['Valoración inicial', 'Evaluación completa', 60, 700]]);

user('patient', 'María García', 'maria@demo.com', '+52 55 9999 0000');
console.log('Datos de demo listos. Contraseña de todas las cuentas: demo1234');
console.log('  Médicos: ana@demo.com, luis@demo.com   Paciente: maria@demo.com');
