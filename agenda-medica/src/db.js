// Base de datos SQLite (módulo nativo de Node 22+, sin dependencias nativas que compilar)
process.removeAllListeners('warning'); // silencia el aviso "SQLite is experimental"
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

// En Railway se usa el volumen montado (RAILWAY_VOLUME_MOUNT_PATH) para que los datos no se pierdan al redesplegar
const dataDir = process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..', 'data');
const dbFile = process.env.DB_FILE || path.join(dataDir, 'agenda.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new DatabaseSync(dbFile);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  role          TEXT NOT NULL CHECK (role IN ('patient','doctor')),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS doctors (
  user_id            INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  specialty          TEXT NOT NULL DEFAULT '',
  license_number     TEXT DEFAULT '',
  bio                TEXT DEFAULT '',
  address            TEXT DEFAULT '',
  city               TEXT DEFAULT '',
  consultation_fee   REAL NOT NULL DEFAULT 0,
  currency           TEXT NOT NULL DEFAULT 'MXN',
  consultation_minutes INTEGER NOT NULL DEFAULT 30,
  slot_step_minutes  INTEGER NOT NULL DEFAULT 30,
  min_notice_hours   INTEGER NOT NULL DEFAULT 2,
  max_days_ahead     INTEGER NOT NULL DEFAULT 60,
  timezone           TEXT NOT NULL DEFAULT 'America/Mexico_City',
  auto_confirm       INTEGER NOT NULL DEFAULT 1,
  google_email          TEXT,
  google_calendar_id    TEXT,
  google_refresh_token  TEXT,
  google_access_token   TEXT,
  google_token_expiry   INTEGER
);

-- Horario semanal: varios bloques por día (ej. 09:00-14:00 y 16:00-19:00)
CREATE TABLE IF NOT EXISTS schedules (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id  INTEGER NOT NULL REFERENCES doctors(user_id) ON DELETE CASCADE,
  weekday    INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0 = domingo
  start_time TEXT NOT NULL, -- HH:MM
  end_time   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS treatments (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id        INTEGER NOT NULL REFERENCES doctors(user_id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  description      TEXT DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  price            REAL NOT NULL DEFAULT 0,
  active           INTEGER NOT NULL DEFAULT 1
);

-- Días no laborables (vacaciones, congresos, festivos)
CREATE TABLE IF NOT EXISTS time_off (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id INTEGER NOT NULL REFERENCES doctors(user_id) ON DELETE CASCADE,
  date      TEXT NOT NULL, -- YYYY-MM-DD
  reason    TEXT DEFAULT '',
  UNIQUE (doctor_id, date)
);

CREATE TABLE IF NOT EXISTS appointments (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id       INTEGER NOT NULL REFERENCES doctors(user_id) ON DELETE CASCADE,
  patient_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  treatment_id    INTEGER REFERENCES treatments(id) ON DELETE SET NULL,
  service_name    TEXT NOT NULL,
  start_at        TEXT NOT NULL, -- ISO UTC
  end_at          TEXT NOT NULL,
  price           REAL NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled','completed')),
  notes           TEXT DEFAULT '',
  cancelled_by    TEXT,
  google_event_id TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_appt_doctor_start ON appointments(doctor_id, start_at);

-- Solicitudes que un paciente envía a su médico para que se registre
CREATE TABLE IF NOT EXISTS invitations (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_name    TEXT NOT NULL,
  doctor_email   TEXT,
  doctor_phone   TEXT,
  message        TEXT DEFAULT '',
  token          TEXT NOT NULL UNIQUE,
  status         TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','accepted')),
  doctor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  accepted_at    TEXT
);

-- "Mis médicos" del paciente
CREATE TABLE IF NOT EXISTS patient_doctors (
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id  INTEGER NOT NULL REFERENCES doctors(user_id) ON DELETE CASCADE,
  PRIMARY KEY (patient_id, doctor_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  sid     TEXT PRIMARY KEY,
  data    TEXT NOT NULL,
  expires INTEGER NOT NULL
);
`);

/** Ejecuta fn dentro de una transacción. */
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { db, tx, dataDir: path.dirname(dbFile) };
