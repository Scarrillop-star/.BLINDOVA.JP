// Base de datos BLINDOVA. Conserva las tablas originales de asistencia y tareas.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

// Si algún día usas un disco persistente en Render, define MEMORA_DB_PATH
// (por ejemplo /var/data/memora.db). Si no, se usa data/memora.db.
const dbPath = process.env.MEMORA_DB_PATH || path.join(__dirname, 'data', 'memora.db');
// GitHub no guarda carpetas vacías: si "data" no existe, se crea aquí.
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  usuario TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  requiere_configuracion INTEGER NOT NULL DEFAULT 1,
  rol TEXT NOT NULL CHECK (rol IN ('estudiante','lider','profesor')),
  activo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT,
  estado TEXT NOT NULL CHECK (estado IN ('presente','atraso','ausente')),
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE(user_id, fecha)
);
CREATE TABLE IF NOT EXISTS config (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  materia TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  dia TEXT NOT NULL CHECK (dia IN ('Lunes','Martes','Miércoles','Jueves','Viernes')),
  fecha TEXT,
  fecha_limite TEXT,
  creado_por INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (creado_por) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS task_completions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  completed_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE(task_id, user_id)
);
CREATE TABLE IF NOT EXISTS calendar_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  titulo TEXT NOT NULL,
  descripcion TEXT DEFAULT '',
  fecha TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'azul',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS task_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  respuesta TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(task_id, user_id)
);
`);

// Compatibilidad con la base de datos MEMORA anterior.
const columnasUsuarios = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
if (!columnasUsuarios.includes('activo')) {
  db.exec('ALTER TABLE users ADD COLUMN activo INTEGER NOT NULL DEFAULT 1');
}

const defaults = { hora_inicio: '07:15', hora_fin_presente: '08:00', hora_fin_atraso: '13:45' };
const getConfig = db.prepare('SELECT valor FROM config WHERE clave = ?');
const setConfig = db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)');
for (const [clave, valor] of Object.entries(defaults)) {
  if (!getConfig.get(clave)) setConfig.run(clave, valor);
}

// Migración de nombres de usuario anteriores, conservando los mismos IDs y asistencias.
const migraciones = [
  ['estudiante1', 'usuario1', 'Usuario 1', 'estudiante'],
  ['estudiante2', 'usuario2', 'Usuario 2', 'estudiante'],
  ['estudiante3', 'usuario3', 'Usuario 3', 'estudiante'],
  ['profesor', 'docente', 'Docente', 'profesor']
];
for (const [anterior, nuevo, nombre, rol] of migraciones) {
  const oldUser = db.prepare('SELECT id FROM users WHERE usuario = ?').get(anterior);
  const newUser = db.prepare('SELECT id FROM users WHERE usuario = ?').get(nuevo);
  if (oldUser && !newUser) {
    db.prepare('UPDATE users SET usuario = ?, nombre = ?, rol = ? WHERE id = ?').run(nuevo, nombre, rol, oldUser.id);
  }
}

const cuentas = [
  ['Usuario 1', 'usuario1', 'estudiante'],
  ['Usuario 2', 'usuario2', 'estudiante'],
  ['Usuario 3', 'usuario3', 'estudiante'],
  ['Docente', 'docente', 'profesor']
];
const hashDemo = bcrypt.hashSync('1234', 10);
const buscarUsuario = db.prepare('SELECT id FROM users WHERE usuario = ?');
const insertarUsuario = db.prepare(
  'INSERT INTO users (nombre, usuario, password_hash, requiere_configuracion, rol, activo) VALUES (?, ?, ?, 0, ?, 1)'
);
const actualizarCuenta = db.prepare(
  'UPDATE users SET nombre = ?, password_hash = ?, requiere_configuracion = 0, rol = ?, activo = 1 WHERE usuario = ?'
);
db.prepare('UPDATE users SET activo = 0').run();
for (const [nombre, usuario, rol] of cuentas) {
  if (buscarUsuario.get(usuario)) actualizarCuenta.run(nombre, hashDemo, rol, usuario);
  else insertarUsuario.run(nombre, usuario, hashDemo, rol);
}

module.exports = db;
