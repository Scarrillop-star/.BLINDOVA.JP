(async () => {
  const user = await cargarSesion();
  if (!user) return;
  document.getElementById('saludo').textContent = `Hola, ${user.nombre}`;
  const esDocente = user.rol === 'profesor';
  const tarjetas = [
    { icono: '▦', titulo: 'Mi calendario', texto: 'Organiza tus actividades y fechas importantes.', href: 'calendario.html' },
    { icono: '✓', titulo: esDocente ? 'Publicar y revisar tareas' : 'Mis tareas', texto: esDocente ? 'Publica actividades y revisa las respuestas.' : 'Consulta, desarrolla y entrega tus tareas.', href: 'tareas.html' },
    { icono: '◷', titulo: 'Asistencia', texto: esDocente ? 'Consulta y administra el registro de asistencia.' : 'Consulta tu registro de asistencia.', href: 'asistencia.html' }
  ];
  document.getElementById('tarjetas').innerHTML = tarjetas.map(t => `
    <a href="${t.href}" class="home-card">
      <span class="home-icon" aria-hidden="true">${t.icono}</span>
      <h2>${t.titulo}</h2><p>${t.texto}</p><span class="card-link">Abrir apartado →</span>
    </a>`).join('');
})();
