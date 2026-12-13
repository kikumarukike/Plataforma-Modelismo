import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Menu, X } from 'lucide-react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { App } from './App.jsx';
import { PendingBar } from './components/PendingBar.jsx';
import { api } from './api.js';
import { clearSession, getAccessToken, getJudgeProfile, getModelistProfile, getModelistRefreshToken, onSessionChange, setModelistSession } from './auth.js';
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

const navClass = ({ isActive }) => (isActive ? 'active' : undefined);

export function Shell({ children }) {
  const [modelistProfile, setModelistProfile] = useState(getModelistProfile);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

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

  useEffect(() => setMenuOpen(false), [location.pathname]);

  useEffect(() => {
    if (!getModelistProfile() && !getJudgeProfile() && getModelistRefreshToken()) {
      api.post('/modelist-auth/refresh', { refreshToken: getModelistRefreshToken() }, { _retry: true })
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
        <Link to="/" className="brand">Concursos de Modelismo</Link>
        <span className="mobile-identity">
          {modelistProfile ? (
            <Link to="/modelist-account" className="session-chip" title={modelistProfile.email || modelistProfile.name}>
              <span className="session-avatar">
                {modelistProfile.name.split(' ').filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('')}
              </span>
              <span className="session-name">{modelistProfile.name}</span>
            </Link>
          ) : (
            <Link to="/modelist-account" className="mobile-identity-link">Registrar cuenta / Iniciar sesión</Link>
          )}
        </span>
        <nav className="nav-desktop">
          {modelistProfile && <NavLink to="/register" className={navClass}>Registrar modelo</NavLink>}
          {modelistProfile && (['super_admin', 'admin'].includes(modelistProfile.systemRole) || modelistProfile.isEventAdmin) && <NavLink to="/staff-registration" className={navClass}>Mesa de registro</NavLink>}
          {modelistProfile && ['super_admin', 'admin', 'event_admin'].includes(modelistProfile.systemRole) && <NavLink to="/admin" className={navClass}>Administración</NavLink>}
          <NavLink to="/judge-login" className={navClass}>Acceso jueces</NavLink>
          <NavLink to="/modelist-account" className={navClass}>Cuenta de modelista</NavLink>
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
        <button
          type="button"
          className="menu-toggle"
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>
      {menuOpen && (
        <div className="mobile-menu">
          <Link to="/" className="mobile-menu-brand" onClick={() => setMenuOpen(false)}>Concursos de Modelismo</Link>
          {modelistProfile && (
            <div className="menu-group">
              <p className="menu-group-label">Eventos</p>
              <NavLink to="/register" className={navClass}>Registrar modelo</NavLink>
              {(['super_admin', 'admin'].includes(modelistProfile.systemRole) || modelistProfile.isEventAdmin) && (
                <NavLink to="/staff-registration" className={navClass}>Mesa de registro</NavLink>
              )}
              {['super_admin', 'admin', 'event_admin'].includes(modelistProfile.systemRole) && (
                <NavLink to="/admin" className={navClass}>Administración</NavLink>
              )}
            </div>
          )}
          <div className="menu-group">
            <p className="menu-group-label">Cuenta</p>
            {modelistProfile ? (
              <NavLink to="/modelist-account" className={navClass}>Cuenta de modelista</NavLink>
            ) : (
              <>
                <NavLink to="/modelist-account" className={navClass}>Iniciar sesión</NavLink>
                <NavLink to="/modelist-account?mode=register" className={navClass}>Crear cuenta</NavLink>
              </>
            )}
          </div>
          <div className="menu-group">
            <p className="menu-group-label">Jueces</p>
            <NavLink to="/judge-login" className={navClass}>Acceso de jueces</NavLink>
          </div>
          {modelistProfile && <button className="secondary" style={{ marginTop: '0.5rem' }} onClick={logoutModelist}>Cerrar sesión</button>}
        </div>
      )}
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
