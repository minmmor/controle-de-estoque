(function () {
  if (localStorage.getItem('inv_token')) {
    window.location.replace('/app');
  }
})();

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const errEl = document.getElementById('error-msg');
  const btn = document.getElementById('btn-login');

  errEl.textContent = '';
  btn.disabled = true;
  btn.textContent = 'Entrando...';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.error || 'Erro ao fazer login';
      btn.disabled = false;
      btn.textContent = 'Entrar';
      return;
    }
    localStorage.setItem('inv_token', data.token);
    localStorage.setItem('inv_user', JSON.stringify(data.user));
    window.location.replace('/app');
  } catch {
    errEl.textContent = 'Erro de conexão. Tente novamente.';
    btn.disabled = false;
    btn.textContent = 'Entrar';
  }
}
