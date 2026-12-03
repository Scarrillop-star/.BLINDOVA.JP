let SESSION_USER = null;

async function cargarSesion() {
  const resp = await fetch('/api/auth/me');
  if (!resp.ok) {
    window.location.href = 'index.html';
    return null;
  }
  const data = await resp.json();
  SESSION_USER = data.user;
  pintarTopbar();
  return SESSION_USER;
}

function hablar(texto) {
  if (!('speechSynthesis' in window)) {
    alert('La lectura por voz no está disponible en este navegador.');
    return;
  }
  window.speechSynthesis.cancel();
  const voz = new SpeechSynthesisUtterance(String(texto || ''));
  voz.lang = 'es-419';
  voz.rate = 0.94;
  voz.pitch = 1;
  window.speechSynthesis.speak(voz);
}
function detenerVoz() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function pintarTopbar() {
  const el = document.getElementById('topbar');
  if (!el || !SESSION_USER) return;
  const actual = window.location.pathname.split('/').pop();
  const link = (href, texto) => `<a href="${href}" ${actual === href ? 'aria-current="page" class="active"' : ''}>${texto}</a>`;
  const rolTexto = { estudiante: 'Estudiante', lider: 'Estudiante', profesor: 'Docente' }[SESSION_USER.rol] || 'Usuario';
  el.innerHTML = `
    <a class="logo" href="dashboard.html" aria-label="BLINDOVA, inicio">BLINDOVA</a>
    <nav aria-label="Navegación principal">
      ${link('dashboard.html', 'Inicio')}
      ${link('calendario.html', 'Mi calendario')}
      ${link('tareas.html', 'Tareas')}
      ${link('asistencia.html', 'Asistencia')}
    </nav>
    <div class="user-box">
      <span class="user-name">${SESSION_USER.nombre}</span>
      <span class="rol-badge">${rolTexto}</span>
      <button class="btn btn-quiet" id="btn-leer-pagina" type="button">Escuchar página</button>
      <button class="btn btn-quiet" id="btn-parar-voz" type="button">Detener voz</button>
      <button class="btn btn-quiet" id="btn-logout" type="button">Salir</button>
    </div>`;
  document.getElementById('btn-logout').addEventListener('click', async () => {
    detenerVoz();
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = 'index.html';
  });
  document.getElementById('btn-leer-pagina').addEventListener('click', () => {
    const main = document.querySelector('main');
    hablar(main ? main.innerText : document.title);
  });
  document.getElementById('btn-parar-voz').addEventListener('click', detenerVoz);
}

function estadoBadge(estado) {
  const textos = { presente: 'Presente', atraso: 'Atraso', ausente: 'Ausente' };
  return `<span class="estado-badge estado-${estado}">${textos[estado] || estado}</span>`;
}
function formatoFechaISO(d) {
  const fecha = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return fecha.toISOString().slice(0, 10);
}
function escaparHTML(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
