import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Shell } from '../main.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { usePending } from '../hooks.js';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [message, setMessage] = useState({ text: '', error: false });
  const [done, setDone] = useState(false);

  const [pending, run] = usePending();

  async function submit(e) {
    e.preventDefault();
    setMessage({ text: '', error: false });
    const form = new FormData(e.currentTarget);
    const password = form.get('password');
    if (password !== form.get('confirmPassword')) {
      return setMessage({ text: 'Las contraseñas no coinciden.', error: true });
    }
    try {
      const r = await api.post('/modelist-auth/reset-password', { token, password });
      setMessage({ text: r.data.message, error: false });
      setDone(true);
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'No se pudo restablecer la contraseña.', error: true });
    }
  }

  return (
    <Shell>
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>Restablecer contraseña</h1>
        {message.text && <p className={message.error ? 'notice error' : 'notice'}>{message.text}</p>}
        {!token ? (
          <p className="notice error">El enlace no es válido — falta el token.</p>
        ) : done ? (
          <div className="actions">
            <Link to="/modelist-account"><button>Ir a iniciar sesión</button></Link>
          </div>
        ) : (
          <form className="form" onSubmit={(e) => run(() => submit(e))} style={{ marginTop: '1rem' }}>
            <PasswordInput label="Nueva contraseña" name="password" minLength="8" required />
            <PasswordInput label="Confirmar contraseña" name="confirmPassword" minLength="8" required />
            <button disabled={pending}>Restablecer contraseña</button>
          </form>
        )}
      </div>
    </Shell>
  );
}
