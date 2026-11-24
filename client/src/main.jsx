import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { App } from './App.jsx';
import { PendingBar } from './components/PendingBar.jsx';
import { api } from './api.js';
import { clearSession, getAccessToken, getModelistProfile, getModelistRefreshToken, onSessionChange, setModelistSession } from './auth.js';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <PendingBar />
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);

export function Shell({ children }) {
  const [modelistProfile, setModelistProfile] = useState(getModelistProfile);
  const [verifyMsg, setVerifyMsg] = useState('');

  async function resendVerification() {
    setVerifyMsg('');
    try {
      const r = await api.post('/modelist-auth/resend-verification', { email: modelistProfile?.email });
      setVerifyMsg(r.data.message);
    } catch {
      setVerifyMsg('No se pudo enviar el correo. Intenta más tarde.');
    }
  }

  useEffect(() => {
    const unsub = onSessionChange(() => setModelistProfile(getModelistProfile()));
    return unsub;
  }, []);

  useEffect(() => {
    if (!getModelistProfile()) {
      const refreshToken = getModelistRefreshToken();
      api.post('/modelist-auth/refresh', refreshToken ? { refreshToken } : {}, { _retry: true })
        .then(({ data }) => setModelistSession(data.accessToken, data.modelist, data.refreshToken))
        .catch(() => {});
    }
  }, []);

  // Si el banner de correo sin verificar está visible, refresca el perfil al volver
  // a la pestaña — cubre el caso de verificar el correo desde otro dispositivo.
  useEffect(() => {
    function onFocus() {
      if (getModelistProfile()?.email && !getModelistProfile()?.emailVerified) {
        api.get('/modelist-auth/me')
          .then(({ data }) => setModelistSession(getAccessToken(), data, getModelistRefreshToken()))
          .catch(() => {});
      }
    }
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  async function logoutModelist() {
    try { await api.post('/modelist-auth/logout'); } catch { /* ignore */ }
    clearSession();
    window.location.href = '/modelist-account';
  }

  return (
    <div>
      <header className="topbar">
        <Link to="/" className="brand">Jueceo de Eventos de Modelismo</Link>
        <nav>
          {modelistProfile && <Link to="/register">Registrar modelo</Link>}
          {modelistProfile && (['super_admin', 'admin'].includes(modelistProfile.systemRole) || modelistProfile.isEventAdmin) && <Link to="/staff-registration">Mesa de registro</Link>}
          {modelistProfile && ['super_admin', 'admin', 'event_admin'].includes(modelistProfile.systemRole) && <Link to="/admin">Administración</Link>}
          <Link to="/judge-login">Acceso jueces</Link>
          <Link to="/modelist-account">Cuenta de modelista</Link>
          {modelistProfile && (
            <Link to="/modelist-account" className="session-chip" title={modelistProfile.email || modelistProfile.name}>
              <span className="session-avatar">
                {modelistProfile.name.split(' ').filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('')}
              </span>
              <span className="session-name">{modelistProfile.name}</span>
            </Link>
          )}
          {modelistProfile && <button className="secondary compact" onClick={logoutModelist}>Cerrar sesión</button>}
        </nav>
      </header>
      {modelistProfile?.email && !modelistProfile.emailVerified && (
        <div style={{ background: '#fef9c3', borderBottom: '1px solid #fde047', padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.9rem', color: '#854d0e' }}>
          <span>Tu correo aún no está verificado — revisa tu bandeja para poder registrar modelos.</span>
          <button type="button" className="secondary compact" onClick={resendVerification}>Reenviar correo</button>
          {verifyMsg && <span style={{ fontSize: '0.85rem' }}>{verifyMsg}</span>}
        </div>
      )}
      <main className="container">{children}</main>
    </div>
  );
}
