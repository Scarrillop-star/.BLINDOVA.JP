const express = require('express');
const db = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const router = express.Router();
const DIAS_LIMITE_VISIBLE = 3;

router.get('/', requireLogin, (req, res) => {
  const userId = req.session.user.id;
  const tareas = db.prepare(`
    SELECT t.*, tc.completed_at,
      ts.respuesta AS mi_respuesta, ts.submitted_at AS fecha_envio
    FROM tasks t
    LEFT JOIN task_completions tc ON tc.task_id = t.id AND tc.user_id = ?
    LEFT JOIN task_submissions ts ON ts.task_id = t.id AND ts.user_id = ?
    ORDER BY CASE t.dia
      WHEN 'Lunes' THEN 1 WHEN 'Martes' THEN 2 WHEN 'Miércoles' THEN 3
      WHEN 'Jueves' THEN 4 WHEN 'Viernes' THEN 5 END, t.id DESC
  `).all(userId, userId);
  const ahora = Date.now();
  const visibles = tareas.filter(t => !t.completed_at ||
    (ahora - new Date(t.completed_at).getTime()) / 86400000 <= DIAS_LIMITE_VISIBLE);
  res.json({ tareas: visibles.map(t => ({
    id: t.id, materia: t.materia, descripcion: t.descripcion, dia: t.dia,
    fecha: t.fecha, fecha_limite: t.fecha_limite, completada: !!t.completed_at,
    mi_respuesta: t.mi_respuesta || '', fecha_envio: t.fecha_envio || null
  })) });
});

router.post('/', requireRole('lider', 'profesor'), (req, res) => {
  const { materia, descripcion, dia, fecha, fecha_limite } = req.body;
  const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
  if (!materia || !descripcion || !dias.includes(dia)) {
    return res.status(400).json({ error: 'Completa materia, día y descripción.' });
  }
  const info = db.prepare(`INSERT INTO tasks
    (materia, descripcion, dia, fecha, fecha_limite, creado_por)
    VALUES (?, ?, ?, ?, ?, ?)`).run(
      materia.trim(), descripcion.trim(), dia, fecha || null, fecha_limite || null, req.session.user.id
    );
  res.json({ ok: true, id: info.lastInsertRowid });
});

router.put('/:id', requireRole('lider', 'profesor'), (req, res) => {
  const { materia, descripcion, dia, fecha, fecha_limite } = req.body;
  const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
  if (!materia || !descripcion || !dias.includes(dia)) {
    return res.status(400).json({ error: 'Datos de tarea incompletos.' });
  }
  const result = db.prepare(`UPDATE tasks SET materia=?, descripcion=?, dia=?, fecha=?, fecha_limite=?
    WHERE id=?`).run(materia.trim(), descripcion.trim(), dia, fecha || null, fecha_limite || null, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Tarea no encontrada.' });
  res.json({ ok: true });
});

router.delete('/:id', requireRole('lider', 'profesor'), (req, res) => {
  db.prepare('DELETE FROM task_completions WHERE task_id = ?').run(req.params.id);
  db.prepare('DELETE FROM task_submissions WHERE task_id = ?').run(req.params.id);
  const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Tarea no encontrada.' });
  res.json({ ok: true });
});

router.post('/:id/completar', requireLogin, (req, res) => {
  const id = Number(req.params.id);
  const userId = req.session.user.id;
  if (!db.prepare('SELECT id FROM tasks WHERE id=?').get(id)) {
    return res.status(404).json({ error: 'Tarea no encontrada.' });
  }
  const existente = db.prepare('SELECT id FROM task_completions WHERE task_id=? AND user_id=?').get(id, userId);
  if (existente) {
    db.prepare('DELETE FROM task_completions WHERE id=?').run(existente.id);
    return res.json({ ok: true, completada: false });
  }
  db.prepare('INSERT INTO task_completions (task_id,user_id,completed_at) VALUES (?,?,?)')
    .run(id, userId, new Date().toISOString());
  res.json({ ok: true, completada: true });
});

// El estudiante redacta y envía su desarrollo al docente.
router.post('/:id/entregar', requireRole('estudiante', 'lider'), (req, res) => {
  const respuesta = String(req.body.respuesta || '').trim();
  if (!respuesta) return res.status(400).json({ error: 'Escribe tu respuesta antes de enviarla.' });
  if (!db.prepare('SELECT id FROM tasks WHERE id=?').get(req.params.id)) {
    return res.status(404).json({ error: 'Tarea no encontrada.' });
  }
  db.prepare(`INSERT INTO task_submissions (task_id,user_id,respuesta,submitted_at)
    VALUES (?,?,?,?)
    ON CONFLICT(task_id,user_id) DO UPDATE SET respuesta=excluded.respuesta, submitted_at=excluded.submitted_at
  `).run(req.params.id, req.session.user.id, respuesta, new Date().toISOString());
  res.json({ ok: true });
});

// Solo el docente puede consultar las entregas de cada tarea.
router.get('/:id/entregas', requireRole('profesor'), (req, res) => {
  const entregas = db.prepare(`
    SELECT ts.id, ts.respuesta, ts.submitted_at, u.nombre, u.usuario
    FROM task_submissions ts JOIN users u ON u.id=ts.user_id
    WHERE ts.task_id=? ORDER BY ts.submitted_at DESC
  `).all(req.params.id);
  res.json({ entregas });
});

module.exports = router;
