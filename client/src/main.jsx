import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { App } from './App.jsx';
import { api } from './api.js';
import { clearSession, getModelistProfile, getModelistRefreshToken, onSessionChange, setModelistSession } from './auth.js';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);

export function Shell({ children }) {
  const [modelistProfile, setModelistProfile] = useState(getModelistProfile);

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
          {modelistProfile && ['super_admin', 'admin'].includes(modelistProfile.systemRole) && <Link to="/admin">Administración</Link>}
          <Link to="/judge-login">Acceso jueces</Link>
          <Link to="/modelist-account">Cuenta de modelista</Link>
          {modelistProfile && <span className="session-name">{modelistProfile.name}</span>}
          {modelistProfile && <button className="secondary compact" onClick={logoutModelist}>Cerrar sesión</button>}
        </nav>
      </header>
      <main className="container">{children}</main>
    </div>
  );
}
