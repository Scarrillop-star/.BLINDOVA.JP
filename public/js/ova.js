/*!
 * OVA - Asistente de voz de BLINDOVA
 * Uso: agregar antes de </body>:  <script src="ova.js" defer></script>
 * No depende del HTML existente. Funciona con voz del navegador (SpeechSynthesis)
 * y reconocimiento de voz (SpeechRecognition, Chrome/Edge/Safari).
 *
 * Opcional para tareas paso a paso, en tu HTML:
 *   <div data-ova-steps>
 *     <div data-ova-step>Primer paso...</div>
 *     <div data-ova-step>Segundo paso...</div>
 *   </div>
 */
(function () {
  'use strict';
  if (window.OVA) return;

  var synth = window.speechSynthesis;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var KEY = 'ova-config';
  var cfg = { auto: true, rate: 0.95 };
  try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  var saveCfg = function () { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };

  var voice = null, rec = null, listening = false, stepIdx = 0, lastSpoken = '';

  function pickVoice() {
    if (!synth) return;
    var v = synth.getVoices();
    voice = v.find(function (x) { return /^es[-_](EC|MX|US|419)/i.test(x.lang); }) ||
            v.find(function (x) { return /^es/i.test(x.lang); }) || null;
  }
  if (synth) { synth.onvoiceschanged = pickVoice; pickVoice(); }

  /* ---------- Voz ---------- */
  function say(text, opts) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    lastSpoken = text;
    setStatus(text);
    if (!synth) return;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-ES'; if (voice) u.voice = voice;
    u.rate = cfg.rate;
    if (opts && opts.then) u.onend = opts.then;
    synth.speak(u);
  }
  function stop() { if (synth) synth.cancel(); }

  /* ---------- Lectura de pantalla ---------- */
  function visible(el) {
    if (!el || el.closest('#ova-root')) return false;
    var s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') return false;
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }
  function labelOf(el) {
    var l = el.getAttribute('aria-label');
    if (l) return l;
    if (el.id) { var lb = document.querySelector('label[for="' + el.id + '"]'); if (lb) return lb.innerText.trim(); }
    var p = el.closest('label'); if (p) return p.innerText.trim();
    return el.placeholder || el.name || '';
  }
  function describe(el) {
    var tag = el.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      var t = el.type === 'password' ? 'campo de contraseña' : tag === 'select' ? 'lista' : 'campo de texto';
      if (el.type === 'checkbox') return 'casilla ' + labelOf(el) + (el.checked ? ', marcada' : ', sin marcar');
      if (el.type === 'submit' || el.type === 'button') return 'botón ' + (el.value || '');
      return t + ' ' + labelOf(el) + (el.value && el.type !== 'password' ? ', contiene ' + el.value : ', vacío');
    }
    if (tag === 'button' || el.getAttribute('role') === 'button') return 'botón ' + (el.getAttribute('aria-label') || el.innerText.trim());
    if (tag === 'a') return 'enlace ' + (el.getAttribute('aria-label') || el.innerText.trim());
    return (el.getAttribute('aria-label') || el.innerText || '').trim();
  }
  function screenText() {
    var root = document.querySelector('main') || document.body;
    var out = [], title = document.title.replace(/^BLINDOVA\s*\|\s*/i, '');
    if (title) out.push('Pantalla ' + title + '.');
    var nodes = root.querySelectorAll('h1,h2,h3,h4,p,li,label,button,a,input,textarea,select,td,th,[role=button],[role=status],[role=alert]');
    var seen = new Set();
    nodes.forEach(function (n) {
      if (!visible(n)) return;
      if (/^(H|P|LI|TD|TH)/.test(n.tagName) && n.querySelector('button,a,input,select,textarea') && n.tagName !== 'P') return;
      var d = describe(n);
      if (!d || seen.has(d)) return; seen.add(d); out.push(d + '.');
    });
    return out.join(' ');
  }
  function readScreen() { say(screenText() || 'No hay contenido para leer.'); }

  /* ---------- Pasos de tareas ---------- */
  function steps() { return Array.prototype.slice.call(document.querySelectorAll('[data-ova-step]')).filter(visible); }
  function readStep(delta) {
    var s = steps();
    if (!s.length) { say('Aquí no hay una tarea con pasos.'); return; }
    stepIdx = Math.max(0, Math.min(s.length - 1, stepIdx + (delta || 0)));
    var el = s[stepIdx];
    el.scrollIntoView({ block: 'center' });
    say('Paso ' + (stepIdx + 1) + ' de ' + s.length + '. ' + el.innerText);
  }

  /* ---------- Navegación por voz ---------- */
  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function clickByText(q) {
    q = norm(q); if (!q) return false;
    var all = document.querySelectorAll('a,button,[role=button],[role=tab],input[type=submit],input[type=button],summary');
    var best = null;
    all.forEach(function (el) {
      if (!visible(el)) return;
      var t = norm(el.getAttribute('aria-label') || el.innerText || el.value || '');
      if (t && (t === q || t.indexOf(q) > -1 || (q.indexOf(t) > -1 && t.length > 3))) { if (!best || t.length < best.len) best = { el: el, len: t.length, t: t }; }
    });
    if (best) { say('Abriendo ' + best.t + '.'); best.el.click(); setTimeout(function () { if (cfg.auto) readScreen(); }, 700); return true; }
    return false;
  }
  function fillField(name, value) {
    var q = norm(name), found = null;
    document.querySelectorAll('input,textarea').forEach(function (el) {
      if (found || !visible(el) || el.type === 'hidden') return;
      if (norm(labelOf(el) + ' ' + el.name + ' ' + el.id).indexOf(q) > -1) found = el;
    });
    if (!found) return false;
    found.focus(); found.value = value; found.dispatchEvent(new Event('input', { bubbles: true })); found.dispatchEvent(new Event('change', { bubbles: true }));
    say('Escribí ' + (found.type === 'password' ? 'la contraseña' : value) + ' en ' + name + '.');
    return true;
  }
  function dictateInto(el) {
    if (!SR) { say('Tu navegador no permite dictado. Usa el teclado.'); return; }
    el.focus();
    var r = new SR(); r.lang = 'es-ES';
    r.onresult = function (e) { var t = e.results[0][0].transcript; el.value = (el.value ? el.value + ' ' : '') + t; el.dispatchEvent(new Event('input', { bubbles: true })); say('Escribí: ' + t); };
    r.onerror = function () { say('No te escuché. Inténtalo otra vez.'); };
    say('Te escucho, habla ahora.', { then: function () { try { r.start(); } catch (e) {} } });
  }

  function command(raw) {
    var c = norm(raw), m;
    setStatus('Escuché: ' + raw);
    if (/^(detente|para|silencio|calla|stop)/.test(c)) return stop();
    if (/(repite|otra vez|de nuevo)/.test(c)) return say(lastSpoken || 'No hay nada que repetir.');
    if (/(lee|leer|que hay|donde estoy|describe).*(pantalla|pagina|aqui)|^(lee|leer)$/.test(c)) return readScreen();
    if (/(siguiente|adelante|proximo)/.test(c) && steps().length) return readStep(1);
    if (/(anterior|atras|regresa un paso)/.test(c) && steps().length) return readStep(-1);
    if (/(primer paso|empezar|comenzar|inicio de la tarea)/.test(c) && steps().length) { stepIdx = 0; return readStep(0); }
    if (/(volver|regresar|atras)$/.test(c)) { history.back(); return say('Volviendo.'); }
    if (/(huella)/.test(c) && clickByText('huella')) return;
    if (/(escribir|dictar|dictado|responder)/.test(c)) {
      var t = document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName) ? document.activeElement : document.querySelector('textarea');
      if (t) return dictateInto(t); return say('No encuentro dónde escribir.');
    }
    if ((m = c.match(/^(?:escribe|pon|ingresa|mi)?\s*(usuario|contrasena|clave|password)\s+(?:es\s+)?(.+)$/))) {
      var val = m[2].replace(/\s+/g, ''); var name = m[1] === 'usuario' ? 'usuario' : 'contrasena';
      if (fillField(name, val)) return; if (name === 'contrasena' && fillField('password', val)) return;
    }
    if (/^(entrar|ingresar|iniciar sesion|enviar|entregar|guardar|publicar)/.test(c) && clickByText(c.split(' ')[0])) return;
    if (/(ayuda|que puedo decir|comandos)/.test(c)) return say('Puedes decir: lee la pantalla, siguiente, anterior, repite, detente, escribir, o el nombre de un botón o sección, como tareas, calendario o asistencias.');
    if ((m = c.match(/^(?:ir a|abre|abrir|ve a|muestrame|quiero ver|entra a)\s+(.+)$/)) && clickByText(m[1])) return;
    if (clickByText(c)) return;
    say('No entendí. Di ayuda para escuchar los comandos.');
  }

  function listen() {
    if (!SR) { say('Tu navegador no permite reconocimiento de voz. Puedes usar el botón de leer pantalla y el teclado.'); return; }
    if (listening) { try { rec.stop(); } catch (e) {} return; }
    stop();
    rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false;
    rec.onstart = function () { listening = true; ui.mic.setAttribute('aria-pressed', 'true'); ui.mic.textContent = '🎤 Escuchando…'; };
    rec.onend = function () { listening = false; ui.mic.setAttribute('aria-pressed', 'false'); ui.mic.textContent = '🎤 Hablar'; };
    rec.onerror = function (e) { say(e.error === 'not-allowed' ? 'Necesito permiso para usar el micrófono.' : 'No te escuché. Inténtalo otra vez.'); };
    rec.onresult = function (e) { command(e.results[0][0].transcript); };
    // Pequeña pausa para no captar la propia voz de OVA
    setTimeout(function () { try { rec.start(); } catch (e) {} }, 250);
  }

  /* ---------- Interfaz ---------- */
  var ui = {};
  function setStatus(t) { if (ui.status) ui.status.textContent = t; }
  function build() {
    var css = document.createElement('style');
    css.textContent =
      '#ova-root{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#0b3d2e;color:#fff;border-top:4px solid #4fd1a5;font:600 16px/1.4 system-ui,sans-serif;padding:10px max(12px,env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}' +
      '#ova-root .in{max-width:900px;margin:0 auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
      '#ova-root button{font:inherit;min-height:48px;padding:8px 16px;border-radius:12px;border:2px solid #4fd1a5;background:#fff;color:#0b3d2e;cursor:pointer}' +
      '#ova-root button.p{background:#4fd1a5;color:#06241b}' +
      '#ova-root button:focus-visible,#ova-root input:focus-visible{outline:4px solid #ffb02e;outline-offset:2px}' +
      '#ova-root [aria-pressed="true"]{background:#ffb02e;border-color:#ffb02e}' +
      '#ova-status{flex:1;min-width:160px;max-height:3em;overflow:auto;font-weight:400;font-size:15px}' +
      '#ova-root label{display:flex;gap:6px;align-items:center;font-weight:400}' +
      '#ova-root input{width:24px;height:24px}' +
      'body{padding-bottom:110px!important}';
    document.head.appendChild(css);
    var root = document.createElement('div');
    root.id = 'ova-root'; root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Asistente de voz OVA');
    root.innerHTML = '<div class="in"><button class="p" id="ova-read" aria-label="OVA, leer esta pantalla en voz alta">🔊 Leer pantalla</button>' +
      '<button id="ova-mic" aria-pressed="false" aria-label="Hablar con OVA, di un comando">🎤 Hablar</button>' +
      '<button id="ova-stop" aria-label="Detener la voz">Detener</button>' +
      '<label><input type="checkbox" id="ova-auto"> Leer solo</label>' +
      '<p id="ova-status" role="status" aria-live="polite" style="margin:0">OVA lista. Pulsa Alt + O para hablar.</p></div>';
    document.body.appendChild(root);
    ui.mic = root.querySelector('#ova-mic'); ui.status = root.querySelector('#ova-status');
    root.querySelector('#ova-read').onclick = readScreen;
    root.querySelector('#ova-stop').onclick = stop;
    ui.mic.onclick = listen;
    var a = root.querySelector('#ova-auto'); a.checked = !!cfg.auto;
    a.onchange = function () { cfg.auto = a.checked; saveCfg(); say(a.checked ? 'Lectura automática activada.' : 'Lectura automática desactivada.'); };
  }

  /* ---------- Eventos globales ---------- */
  function wire() {
    document.addEventListener('keydown', function (e) {
      if (e.altKey && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); listen(); }
      else if (e.altKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); readScreen(); }
      else if (e.key === 'Escape') stop();
    });
    // Leer cada campo o botón al enfocarlo (ayuda al navegar con Tab)
    document.addEventListener('focusin', function (e) {
      if (!cfg.auto || e.target.closest('#ova-root')) return;
      var d = describe(e.target); if (d && /^(campo|lista|casilla|bot|enlace)/.test(d)) say(d);
    });
    // Leer de nuevo cuando la pantalla cambia (app de una sola página)
    var t = null, first = true;
    new MutationObserver(function (muts) {
      if (muts.every(function (m) { return m.target.closest && m.target.closest('#ova-root'); })) return;
      clearTimeout(t); t = setTimeout(function () { stepIdx = 0; if (cfg.auto && !first) say(announceChange()); first = false; }, 900);
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pageshow', function () { setTimeout(welcome, 600); });
  }
  function announceChange() {
    var h = document.querySelector('main h1,main h2,h1');
    return (h ? h.innerText + '. ' : '') + 'La pantalla cambió. Di leer pantalla para escucharla completa.';
  }
  function welcome() {
    if (!cfg.auto) return;
    var h = document.querySelector('h1');
    say('Hola, soy OVA, tu asistente de voz. ' + (h ? 'Estás en ' + h.innerText + '. ' : '') + 'Pulsa Alt y O para hablarme, o di ayuda para conocer los comandos.');
  }

  function init() { build(); wire(); setTimeout(welcome, 800); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.OVA = { say: say, stop: stop, readScreen: readScreen, readStep: readStep, listen: listen, command: command };
})();
