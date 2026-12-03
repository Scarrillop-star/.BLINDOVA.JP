(() => {
  const form = document.getElementById('form-login');
  const error = document.getElementById('error-login');
  const btnHuella = document.getElementById('btn-huella');
  const estadoHuella = document.getElementById('huella-estado');
  let polling = null;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuario: document.getElementById('usuario').value.trim(),
          password: document.getElementById('password').value
        })
      });
      const data = await response.json();
      if (!response.ok) {
        error.textContent = data.error || 'No se pudo iniciar sesión.';
        return;
      }
      window.location.href = 'dashboard.html';
    } catch {
      error.textContent = 'No se pudo conectar con el servidor.';
    }
  });

  btnHuella.addEventListener('click', async () => {
    btnHuella.disabled = true;
    estadoHuella.textContent = 'Esperando al lector de huellas. Tienes 45 segundos.';
    try {
      const response = await fetch('/api/auth/fingerprint/challenge', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo iniciar el acceso.');
      const challengeId = data.challenge_id;
      const inicio = Date.now();
      polling = setInterval(async () => {
        try {
          const statusResponse = await fetch(`/api/auth/fingerprint/status/${encodeURIComponent(challengeId)}`);
          const status = await statusResponse.json();
          if (status.status === 'authenticated') {
            clearInterval(polling);
            estadoHuella.textContent = 'Huella reconocida. Abriendo tu cuenta.';
            window.location.href = 'dashboard.html';
          } else if (Date.now() - inicio > 45000 || !statusResponse.ok) {
            clearInterval(polling);
            estadoHuella.textContent = status.error || 'No se recibió una huella. Inténtalo otra vez.';
            btnHuella.disabled = false;
          }
        } catch {
          clearInterval(polling);
          estadoHuella.textContent = 'Se perdió la conexión. Inténtalo nuevamente.';
          btnHuella.disabled = false;
        }
      }, 1200);
    } catch (err) {
      estadoHuella.textContent = err.message;
      btnHuella.disabled = false;
    }
  });
})();
