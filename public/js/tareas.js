(async () => {
  const user = await cargarSesion();
  if (!user) return;
  const puedeAdministrar = user.rol === 'profesor' || user.rol === 'lider';
  const esDocente = user.rol === 'profesor';
  const formCard = document.getElementById('form-card');
  formCard.hidden = !puedeAdministrar;
  const lista = document.getElementById('lista-tareas');
  const panelEntregas = document.getElementById('panel-entregas');
  let tareas = [];

  function sugerirPasos(tarea) {
    const texto = `${tarea.materia} ${tarea.descripcion}`.toLowerCase();
    if (/expos|present|diapositiv/.test(texto)) return [
      'Identifica el tema y el objetivo de la exposición.',
      'Busca información en fuentes confiables.',
      'Selecciona las ideas principales.',
      'Organiza el contenido en una secuencia clara.',
      'Prepara el material y practica la explicación.',
      'Revisa que cumplas todas las indicaciones del docente.'
    ];
    if (/investig|ensayo|informe|consulta/.test(texto)) return [
      'Lee las instrucciones y delimita el tema.',
      'Busca información en fuentes confiables.',
      'Anota las ideas más importantes.',
      'Organiza la información en introducción, desarrollo y conclusión.',
      'Redacta con tus propias palabras.',
      'Revisa la ortografía y las fuentes consultadas.'
    ];
    if (/problema|ejercicio|resolver|matem|cálculo|calculo/.test(texto)) return [
      'Lee cada ejercicio con atención.',
      'Identifica los datos y lo que debes encontrar.',
      'Elige la regla o procedimiento que corresponde.',
      'Resuelve paso a paso y escribe el procedimiento.',
      'Comprueba los resultados.',
      'Revisa que hayas respondido todos los ejercicios.'
    ];
    if (/leer|lectura|capítulo|capitulo|resumen/.test(texto)) return [
      'Revisa el título y el propósito de la lectura.',
      'Lee el contenido por partes.',
      'Identifica las ideas principales.',
      'Anota palabras o conceptos que necesites aclarar.',
      'Redacta el resumen con tus propias palabras.',
      'Comprueba que incluya las ideas esenciales.'
    ];
    return [
      'Lee la descripción completa de la tarea.',
      'Identifica qué producto o respuesta debes entregar.',
      'Reúne los materiales y la información necesaria.',
      'Realiza la actividad siguiendo las indicaciones.',
      'Revisa tu trabajo antes de entregarlo.',
      'Envía tu respuesta al docente.'
    ];
  }

  async function cargar() {
    const resp = await fetch('/api/tasks');
    const data = await resp.json();
    tareas = data.tareas || [];
    pintar();
  }

  function pintar() {
    if (!tareas.length) {
      lista.innerHTML = '<div class="empty-state"><h3>No hay tareas publicadas</h3><p>Cuando el docente publique una actividad, aparecerá aquí.</p></div>';
      return;
    }
    lista.innerHTML = tareas.map(t => `
      <article class="task-card ${t.completada ? 'is-complete' : ''}" aria-labelledby="task-title-${t.id}">
        <div class="task-topline"><span class="task-subject">${escaparHTML(t.materia)}</span>
          <span class="task-status">${t.completada ? 'Completada' : 'Pendiente'}</span></div>
        <h3 id="task-title-${t.id}">${escaparHTML(t.materia)} · ${escaparHTML(t.dia)}</h3>
        <p class="task-description">${escaparHTML(t.descripcion)}</p>
        <p class="task-meta">${t.fecha_limite ? `Fecha de entrega: ${escaparHTML(t.fecha_limite)}` : 'Sin fecha límite indicada'}</p>
        <div class="task-actions">
          <button class="btn btn-outline btn-pasos" data-id="${t.id}" type="button">Pasos</button>
          <button class="btn btn-quiet btn-escuchar" data-id="${t.id}" type="button">Escuchar</button>
          ${!esDocente ? `<button class="btn ${t.completada ? 'btn-quiet' : 'btn-primary'} btn-completar" data-id="${t.id}" type="button">${t.completada ? 'Desmarcar' : 'Marcar completada'}</button>` : ''}
          ${puedeAdministrar ? `<button class="btn btn-quiet btn-editar" data-id="${t.id}" type="button">Editar</button>
            <button class="btn btn-quiet btn-eliminar" data-id="${t.id}" type="button">Eliminar</button>` : ''}
          ${esDocente ? `<button class="btn btn-outline btn-entregas" data-id="${t.id}" type="button">Ver entregas</button>` : ''}
        </div>
        <div class="steps-panel" id="pasos-${t.id}" hidden></div>
        ${!puedeAdministrar ? `
          <form class="submission-form" data-id="${t.id}">
            <label for="respuesta-${t.id}">Tu respuesta para el docente</label>
            <textarea id="respuesta-${t.id}" rows="4" placeholder="Redacta aquí tu tarea..." required>${escaparHTML(t.mi_respuesta || '')}</textarea>
            <div class="submission-footer">
              <span class="hint">${t.fecha_envio ? 'Ya enviaste una respuesta. Puedes actualizarla.' : 'Tu respuesta se guardará para que el docente la revise.'}</span>
              <button class="btn btn-primary" type="submit">Enviar respuesta</button>
            </div>
            <p class="status-msg" role="status" aria-live="polite"></p>
          </form>` : ''}
      </article>`).join('');

    lista.querySelectorAll('.btn-pasos').forEach(btn => btn.addEventListener('click', () => {
      const t = tareas.find(x => String(x.id) === btn.dataset.id);
      const panel = document.getElementById(`pasos-${t.id}`);
      if (!panel.hidden) { panel.hidden = true; btn.textContent = 'Pasos'; return; }
      const pasos = sugerirPasos(t);
      panel.innerHTML = `<h4>Guía sugerida para esta tarea</h4><p class="hint">La aplicación propone estos pasos como orientación. Puedes adaptarlos.</p>
        <ol>${pasos.map(p => `<li>${escaparHTML(p)}</li>`).join('')}</ol>
        <button class="btn btn-quiet btn-leer-pasos" type="button">Escuchar pasos</button>`;
      panel.hidden = false;
      panel.querySelector('.btn-leer-pasos').addEventListener('click', () => hablar(`Pasos sugeridos para ${t.materia}. ${pasos.map((p,i) => `Paso ${i+1}. ${p}`).join('. ')}`));
    }));

    lista.querySelectorAll('.btn-escuchar').forEach(btn => btn.addEventListener('click', () => {
      const t = tareas.find(x => String(x.id) === btn.dataset.id);
      hablar(`Asignatura ${t.materia}. Día ${t.dia}. ${t.descripcion}. ${t.fecha_limite ? `Fecha de entrega ${t.fecha_limite}.` : ''}`);
    }));
    lista.querySelectorAll('.btn-completar').forEach(btn => btn.addEventListener('click', async () => {
      await fetch(`/api/tasks/${btn.dataset.id}/completar`, { method: 'POST' }); cargar();
    }));
    lista.querySelectorAll('.submission-form').forEach(form => form.addEventListener('submit', async event => {
      event.preventDefault();
      const id = form.dataset.id;
      const respuesta = form.querySelector('textarea').value.trim();
      const status = form.querySelector('.status-msg');
      const resp = await fetch(`/api/tasks/${id}/entregar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ respuesta })
      });
      const data = await resp.json();
      status.textContent = resp.ok ? 'Respuesta enviada al docente.' : (data.error || 'No se pudo enviar.');
    }));
    if (puedeAdministrar) {
      lista.querySelectorAll('.btn-editar').forEach(btn => btn.addEventListener('click', () => editar(tareas.find(t => String(t.id) === btn.dataset.id))));
      lista.querySelectorAll('.btn-eliminar').forEach(btn => btn.addEventListener('click', async () => {
        if (confirm('¿Eliminar esta tarea?')) { await fetch(`/api/tasks/${btn.dataset.id}`, { method: 'DELETE' }); cargar(); }
      }));
    }
    if (esDocente) lista.querySelectorAll('.btn-entregas').forEach(btn => btn.addEventListener('click', () => verEntregas(btn.dataset.id)));
  }

  async function verEntregas(id) {
    const resp = await fetch(`/api/tasks/${id}/entregas`);
    const data = await resp.json();
    panelEntregas.hidden = false;
    document.getElementById('lista-entregas').innerHTML = data.entregas.length
      ? data.entregas.map(e => `<article class="submission-item"><h3>${escaparHTML(e.nombre)} (${escaparHTML(e.usuario)})</h3><p>${escaparHTML(e.respuesta)}</p><span class="hint">Enviada: ${new Date(e.submitted_at).toLocaleString('es-EC')}</span></article>`).join('')
      : '<p class="hint">Todavía no hay entregas para esta tarea.</p>';
    panelEntregas.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function editar(t) {
    document.getElementById('form-titulo').textContent = 'Editar tarea';
    document.getElementById('tarea-id').value = t.id;
    document.getElementById('f-materia').value = t.materia;
    document.getElementById('f-dia').value = t.dia;
    document.getElementById('f-fecha-limite').value = t.fecha_limite || '';
    document.getElementById('f-descripcion').value = t.descripcion;
    document.getElementById('btn-cancelar-edicion').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function limpiarForm() {
    document.getElementById('form-titulo').textContent = 'Publicar una tarea';
    document.getElementById('tarea-id').value = '';
    document.getElementById('f-materia').value = '';
    document.getElementById('f-dia').value = 'Lunes';
    document.getElementById('f-fecha-limite').value = '';
    document.getElementById('f-descripcion').value = '';
    document.getElementById('btn-cancelar-edicion').hidden = true;
  }

  if (puedeAdministrar) {
    document.getElementById('btn-cancelar-edicion').addEventListener('click', limpiarForm);
    document.getElementById('btn-guardar-tarea').addEventListener('click', async () => {
      const id = document.getElementById('tarea-id').value;
      const body = {
        materia: document.getElementById('f-materia').value.trim(),
        dia: document.getElementById('f-dia').value,
        fecha_limite: document.getElementById('f-fecha-limite').value || null,
        descripcion: document.getElementById('f-descripcion').value.trim(),
        fecha: formatoFechaISO(new Date())
      };
      const status = document.getElementById('estado-form');
      if (!body.materia || !body.descripcion) { status.textContent = 'Completa asignatura y descripción.'; return; }
      const resp = await fetch(id ? `/api/tasks/${id}` : '/api/tasks', {
        method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      const data = await resp.json();
      if (!resp.ok) { status.textContent = data.error || 'No se pudo guardar.'; return; }
      limpiarForm(); status.textContent = 'Tarea guardada.'; cargar();
    });
  }
  document.getElementById('btn-leer-tareas').addEventListener('click', () => hablar(lista.innerText));
  await cargar();
})();
