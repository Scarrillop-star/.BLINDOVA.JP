// routes/calendar.js
// Actividades personales del estudiante y tareas del docente en el calendario.
const express = require('express');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const router = express.Router();

const COLORES = ['azul', 'verde', 'violeta', 'naranja'];

router.get('/', requireLogin, (req, res) => {
  const userId = req.session.user.id;
  const eventos = db.prepare(`
    SELECT id, titulo, descripcion, fecha, color
    FROM calendar_events
    WHERE user_id = ?
    ORDER BY fecha ASC, id DESC
  `).all(userId);

  const tareas = db.prepare(`
    SELECT t.id, t.materia, t.descripcion, t.fecha, t.fecha_limite,
           CASE WHEN tc.id IS NULL THEN 0 ELSE 1 END AS completada
    FROM tasks t
    LEFT JOIN task_completions tc ON tc.task_id = t.id AND tc.user_id = ?
    WHERE t.fecha IS NOT NULL OR t.fecha_limite IS NOT NULL
    ORDER BY COALESCE(t.fecha_limite, t.fecha) ASC, t.id DESC
  `).all(userId);

  res.json({ eventos, tareas });
});

router.post('/', requireLogin, (req, res) => {
  const titulo = String(req.body.titulo || '').trim();
  const descripcion = String(req.body.descripcion || '').trim();
  const fecha = String(req.body.fecha || '').trim();
  const color = COLORES.includes(req.body.color) ? req.body.color : 'azul';

  if (!titulo || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return res.status(400).json({ error: 'Escribe una actividad y selecciona una fecha válida.' });
  }

  const result = db.prepare(`
    INSERT INTO calendar_events (user_id, titulo, descripcion, fecha, color)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.session.user.id, titulo, descripcion, fecha, color);

  res.status(201).json({ ok: true, id: result.lastInsertRowid });
});

router.delete('/:id', requireLogin, (req, res) => {
  const result = db.prepare('DELETE FROM calendar_events WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), req.session.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Actividad no encontrada.' });
  res.json({ ok: true });
});

module.exports = router;
