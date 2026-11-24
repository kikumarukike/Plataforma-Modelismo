import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { getAccessToken, getModelistRefreshToken, setModelistSession } from '../auth.js';
import { Shell } from '../main.jsx';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const token = params.get('token');
    if (!token) {
      setStatus('error');
      setMessage('El enlace de verificación no es válido.');
      return;
    }
    api.post('/modelist-auth/verify-email', { token })
      .then(async (r) => {
        setStatus('ok');
        setMessage(r.data.message);
        // Si hay sesión abierta, refresca el perfil para quitar el banner sin re-login.
        api.get('/modelist-auth/me')
          .then(({ data }) => setModelistSession(getAccessToken(), data, getModelistRefreshToken()))
          .catch(() => {});
      })
      .catch((err) => { setStatus('error'); setMessage(err.response?.data?.message || 'No se pudo verificar el correo.'); });
  }, [params]);

  return (
    <Shell>
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>Verificación de correo</h1>
        {status === 'loading' && <p>Verificando tu correo…</p>}
        {status !== 'loading' && (
          <>
            <p className="notice" style={status === 'ok' ? { background: '#dcfce7', color: '#166534', border: '1px solid #86efac' } : {}}>{message}</p>
            <div className="actions">
              <Link to={status === 'ok' ? '/register' : '/modelist-account'}>
                <button>{status === 'ok' ? 'Registrar un modelo' : 'Ir a mi cuenta'}</button>
              </Link>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
