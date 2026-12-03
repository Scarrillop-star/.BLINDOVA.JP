(async () => {
  const user = await cargarSesion();
  if (!user) return;
  const form = document.getElementById('form-evento');
  const lista = document.getElementById('lista-calendario');
  const estado = document.getElementById('evento-estado');
  document.getElementById('evento-fecha').value = formatoFechaISO(new Date());

  function fechaBonita(fecha) {
    return new Date(`${fecha}T12:00:00`).toLocaleDateString('es-EC', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  }

  async function cargar() {
    const resp = await fetch('/api/calendar');
    const data = await resp.json();
    const items = [
      ...data.eventos.map(e => ({ tipo: 'personal', fecha: e.fecha, titulo: e.titulo,
        descripcion: e.descripcion, color: e.color, id: e.id })),
      ...data.tareas.map(t => ({ tipo: 'tarea', fecha: t.fecha_limite, titulo: t.materia,
        descripcion: t.descripcion, completada: !!t.completada, id: t.id }))
    ].filter(x => x.fecha).sort((a,b) => a.fecha.localeCompare(b.fecha));

    if (!items.length) {
      lista.innerHTML = '<div class="empty-state"><h3>No tienes actividades todavía</h3><p>Añade una actividad o revisa las tareas que publique tu docente.</p></div>';
      return;
    }
    lista.innerHTML = items.map(item => `
      <article class="agenda-item ${item.tipo === 'personal' ? `color-${item.color}` : 'color-tarea'}">
        <div class="agenda-date"><span>${escaparHTML(fechaBonita(item.fecha))}</span></div>
        <div class="agenda-content">
          <p class="agenda-type">${item.tipo === 'personal' ? 'Actividad personal' : 'Tarea del docente'}</p>
          <h3>${escaparHTML(item.titulo)}</h3>
          ${item.descripcion ? `<p>${escaparHTML(item.descripcion)}</p>` : ''}
          ${item.completada ? '<span class="state-text">Completada</span>' : ''}
        </div>
        <div class="agenda-actions">
          <button class="btn btn-quiet btn-escuchar" type="button">Escuchar</button>
          ${item.tipo === 'personal' ? `<button class="btn btn-quiet btn-borrar" data-id="${item.id}" type="button">Eliminar</button>` : ''}
        </div>
      </article>`).join('');

    lista.querySelectorAll('.btn-escuchar').forEach((btn, i) => {
      btn.addEventListener('click', () => {
        const x = items[i];
        hablar(`${fechaBonita(x.fecha)}. ${x.tipo === 'personal' ? 'Actividad personal' : 'Tarea del docente'}. ${x.titulo}. ${x.descripcion || ''}`);
      });
    });
    lista.querySelectorAll('.btn-borrar').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('¿Eliminar esta actividad de tu calendario?')) return;
        await fetch(`/api/calendar/${btn.dataset.id}`, { method: 'DELETE' });
        cargar();
      });
    });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    estado.textContent = '';
    const payload = {
      titulo: document.getElementById('evento-titulo').value.trim(),
      fecha: document.getElementById('evento-fecha').value,
      descripcion: document.getElementById('evento-descripcion').value.trim(),
      color: document.getElementById('evento-color').value
    };
    const resp = await fetch('/api/calendar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if (!resp.ok) { estado.textContent = data.error || 'No se pudo guardar.'; return; }
    form.reset();
    document.getElementById('evento-fecha').value = formatoFechaISO(new Date());
    estado.textContent = 'Actividad guardada.';
    cargar();
  });

  document.getElementById('btn-leer-calendario').addEventListener('click', () => {
    hablar('Mi calendario. ' + lista.innerText);
  });
  cargar();
})();
