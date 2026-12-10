import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { setJudgeSession } from '../auth.js';
import { Shell } from '../main.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { usePending } from '../hooks.js';
import { ellipsize } from '../text.js';

export function JudgeLoginPage() {
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const to = new Date(); to.setHours(23, 59, 59, 999);
    api.get(`/events?from=${from.toISOString()}&to=${to.toISOString()}`).then((r) => setEvents(r.data));
  }, []);

  const [pending, run] = usePending();

  async function submit(event) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);

    try {
      const response = await api.post('/judge-auth/login', {
        eventId: form.get('eventId'),
        email: form.get('email'),
        pin: form.get('pin'),
      });
      setJudgeSession(response.data.accessToken, response.data.judge, response.data.event, response.data.refreshToken);
      navigate('/judge');
    } catch (loginError) {
      setError(loginError.response?.data?.message || 'No se pudo iniciar sesión.');
    }
  }

  return (
    <Shell>
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>Acceso de jueces</h1>
        {error && <p className="notice error">{error}</p>}
        <form className="form" onSubmit={(e) => run(() => submit(e))}>
          <label>
            Evento
            {events.length === 0
              ? <p style={{ color: 'var(--muted)', margin: '0.25rem 0 0' }}>No hay eventos programados para hoy.</p>
              : <select name="eventId" required>
                  {events.map((e) => <option key={e._id} value={e._id}>{ellipsize(`${e.name} — ${new Date(e.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}`)}</option>)}
                </select>
            }
          </label>
          <label>Correo electrónico<input name="email" type="email" required /></label>
          <PasswordInput label="PIN" name="pin" required />
          <button disabled={pending}>Entrar al portal de jueces</button>
        </form>
      </div>
    </Shell>
  );
}
