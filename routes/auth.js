// routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');

const router = express.Router();

// ---- Paso 1: comprobar el usuario antes de pedir contraseña ----
// El frontend usa esto para saber si debe mostrar "crear contraseña"
// (primera vez) o "ingresa tu contraseña" (ya la tiene).
router.get('/estado/:usuario', (req, res) => {
  const user = db.prepare('SELECT usuario, requiere_configuracion FROM users WHERE usuario = ? AND activo = 1')
    .get(req.params.usuario);
  if (!user) return res.status(404).json({ error: 'Ese usuario no existe.' });
  res.json({ existe: true, requiere_configuracion: !!user.requiere_configuracion });
});

// ---- Primera vez: el usuario crea su propia contraseña ----
router.post('/configurar-password', (req, res) => {
  const { usuario, password, confirmar } = req.body;
  if (!usuario || !password || !confirmar) {
    return res.status(400).json({ error: 'Faltan datos.' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres.' });
  }
  if (password !== confirmar) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE usuario = ? AND activo = 1').get(usuario);
  if (!user) return res.status(404).json({ error: 'Ese usuario no existe.' });
  if (!user.requiere_configuracion) {
    return res.status(400).json({ error: 'Esta cuenta ya tiene una contraseña. Usa "Iniciar sesión".' });
  }

  const hash = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password_hash = ?, requiere_configuracion = 0 WHERE id = ?')
    .run(hash, user.id);

  req.session.user = { id: user.id, nombre: user.nombre, usuario: user.usuario, rol: user.rol };
  res.json({ ok: true, user: req.session.user });
});

// ---- Login normal (cuentas que ya tienen contraseña creada) ----
router.post('/login', (req, res) => {
  const { usuario, password } = req.body;
  if (!usuario || !password) {
    return res.status(400).json({ error: 'Falta usuario o contraseña.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE usuario = ? AND activo = 1').get(usuario);
  if (!user) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }
  if (user.requiere_configuracion || !user.password_hash) {
    return res.status(400).json({ error: 'Esta cuenta todavía no tiene contraseña. Créala primero.', requiere_configuracion: true });
  }
  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  req.session.user = { id: user.id, nombre: user.nombre, usuario: user.usuario, rol: user.rol };
  res.json({ ok: true, user: req.session.user });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'No has iniciado sesión.' });
  res.json({ user: req.session.user });
});

// Lista de estudiantes/líderes, útil para el panel de asistencia y el simulador de huella
router.get('/estudiantes', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'No has iniciado sesión.' });
  const estudiantes = db
    .prepare("SELECT id, nombre, rol FROM users WHERE rol IN ('estudiante','lider') AND activo = 1 ORDER BY nombre")
    .all();
  res.json({ estudiantes });
});


// Acceso mediante sensor: el navegador crea un reto y el ESP32 lo recoge.
// El firmware debe consultar /fingerprint/pending y responder con el ID reconocido.
const crypto = require('crypto');
const ESP32_KEY = process.env.MEMORA_ESP32_KEY || 'memora-esp32-clave-temporal';
const retosHuella = new Map();
const asistencia = require('./attendance');

router.post('/fingerprint/challenge', (req, res) => {
  const id = crypto.randomUUID();
  retosHuella.set(id, { creado: Date.now(), userId: null, entregado: false });
  res.json({ ok: true, challenge_id: id, expires_in: 45 });
});

router.get('/fingerprint/status/:id', (req, res) => {
  const reto = retosHuella.get(req.params.id);
  if (!reto || Date.now() - reto.creado > 45000) {
    retosHuella.delete(req.params.id);
    return res.status(404).json({ error: 'La solicitud de huella expiró. Inténtalo nuevamente.' });
  }
  if (!reto.userId) return res.json({ status: 'pending' });
  const user = db.prepare('SELECT id,nombre,usuario,rol FROM users WHERE id=?').get(reto.userId);
  if (!user) {
    retosHuella.delete(req.params.id);
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }
  req.session.user = user;
  asistencia.registrarAsistenciaPorHuella(user.id);
  retosHuella.delete(req.params.id);
  res.json({ status: 'authenticated', user });
});

router.get('/fingerprint/pending', (req, res) => {
  if (req.header('x-memora-key') !== ESP32_KEY) {
    return res.status(401).json({ error: 'Llave del dispositivo inválida.' });
  }
  for (const [id, reto] of retosHuella.entries()) {
    if (Date.now() - reto.creado > 45000) {
      retosHuella.delete(id);
      continue;
    }
    if (!reto.entregado && !reto.userId) {
      reto.entregado = true;
      return res.json({ challenge_id: id });
    }
  }
  res.json({ challenge_id: null });
});

router.post('/fingerprint/identify', (req, res) => {
  if (req.header('x-memora-key') !== ESP32_KEY) {
    return res.status(401).json({ error: 'Llave del dispositivo inválida.' });
  }
  const { challenge_id, student_id } = req.body;
  const reto = retosHuella.get(challenge_id);
  if (!reto || Date.now() - reto.creado > 45000) {
    return res.status(404).json({ error: 'Solicitud de acceso vencida.' });
  }
  const user = db.prepare("SELECT id FROM users WHERE id=? AND rol IN ('estudiante','lider') AND activo=1").get(Number(student_id));
  if (!user) return res.status(404).json({ error: 'La huella no está asociada a un estudiante.' });
  reto.userId = user.id;
  res.json({ ok: true });
});

module.exports = router;
