import { CalendarDays, ClipboardCheck, Medal, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { getJudgeProfile, getModelistProfile, getModelistRefreshToken, onSessionChange, setModelistSession } from './auth.js';
import { Shell } from './main.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { CheckInPage } from './pages/CheckInPage.jsx';
import { JudgeLoginPage } from './pages/JudgeLoginPage.jsx';
import { JudgeWorkbenchPage } from './pages/JudgeWorkbenchPage.jsx';
import { ModelistAccountPage } from './pages/ModelistAccountPage.jsx';
import { RegistrationPage } from './pages/RegistrationPage.jsx';
import { VerifyEmailPage } from './pages/VerifyEmailPage.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx';
import { StaffRegistrationPage } from './pages/StaffRegistrationPage.jsx';

function RequireAuth({ children, requireRole }) {
  const location = useLocation();
  const [status, setStatus] = useState(() => getModelistProfile() ? 'ok' : 'checking');
  const [profile, setProfile] = useState(getModelistProfile);

  useEffect(() => {
    const unsub = onSessionChange(() => {
      const p = getModelistProfile();
      setProfile(p);
      setStatus(p ? 'ok' : 'denied');
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (status !== 'checking') return;
    const refreshToken = getModelistRefreshToken();
    if (!refreshToken || getJudgeProfile()) { setStatus('denied'); return; }
    api.post('/modelist-auth/refresh', { refreshToken }, { _retry: true })
      .then(({ data }) => {
        setModelistSession(data.accessToken, data.modelist, data.refreshToken);
        setProfile(data.modelist);
        setStatus('ok');
      })
      .catch(() => setStatus('denied'));
  }, [status]);

  if (status === 'checking') return null;
  if (status === 'denied') {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/modelist-account?next=${next}`} replace />;
  }

  if (requireRole && !requireRole(profile)) return <Navigate to="/" replace />;

  return children;
}

function HomePage() {
  const [profile, setProfile] = useState(getModelistProfile);
  useEffect(() => onSessionChange(() => setProfile(getModelistProfile())), []);

  return (
    <Shell>
      <section className="hero">
        <p className="badge">Registro y jueceo inspirado en IPMS</p>
        <h1>Registra tus modelos antes del evento y lleva el historial de tus participaciones.</h1>
        <p>Crea tu cuenta de modelista, inscribe tus modelos al concurso, lleva tu código de registro el día del evento y conserva el registro de tus participaciones y resultados.</p>
        <div className="actions">
          {profile ? (
            <>
              <Link to="/register"><button>Registrar un modelo</button></Link>
              <Link to="/modelist-account"><button className="secondary">Mi cuenta</button></Link>
            </>
          ) : (
            <>
              <Link to="/modelist-account?mode=register"><button>Registrar cuenta</button></Link>
              <Link to="/modelist-account"><button className="secondary">Iniciar sesión</button></Link>
            </>
          )}
        </div>
      </section>
      <section className="judge-promo">
        <div className="judge-promo-text">
          <strong><ShieldCheck size={18} />¿Vas a juzgar un evento?</strong>
          <p>Asignación equitativa, anonimato y calificación en dos pasos.</p>
        </div>
        <Link to="/judge-login"><button>Acceso de jueces</button></Link>
      </section>
      <section className="grid features" style={{ marginTop: '1rem' }}>
        <div className="card"><CalendarDays /><h3>Eventos y categorías</h3><p>Crea disciplinas por evento como Gundam, aviones, tanques, autos, barcos y más.</p></div>
        <div className="card"><Users /><h3>Jueces equilibrados</h3><p>Asigna jueces de la forma más pareja posible, respetando conflictos y disciplinas aptas.</p></div>
        <div className="card"><ShieldCheck /><h3>Jueceo anónimo</h3><p>Las pantallas de jueces ocultan la identidad del modelista y muestran sólo la información del modelo y el código de registro.</p></div>
        <div className="card"><ClipboardCheck /><h3>Jueceo en dos pasos</h3><p>Los jueces preseleccionan cinco entradas y después califican finalistas con criterios estilo IPMS.</p></div>
        <div className="card"><Medal /><h3>Resultados</h3><p>Calcula posiciones por categoría sin exponer las calificaciones individuales de los jueces.</p></div>
      </section>
    </Shell>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/register" element={<RequireAuth><RegistrationPage /></RequireAuth>} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/modelist-account" element={<ModelistAccountPage />} />
      <Route path="/admin" element={<RequireAuth requireRole={(p) => ['super_admin', 'admin', 'event_admin'].includes(p?.systemRole)}><AdminPage /></RequireAuth>} />
      <Route path="/staff-registration" element={<RequireAuth requireRole={(p) => ['super_admin', 'admin'].includes(p?.systemRole) || p?.isEventAdmin}><StaffRegistrationPage /></RequireAuth>} />
      <Route path="/check-in/:eventId" element={<RequireAuth requireRole={(p) => ['super_admin', 'admin'].includes(p?.systemRole) || p?.isEventAdmin}><CheckInPage /></RequireAuth>} />
      <Route path="/judge-login" element={<JudgeLoginPage />} />
      <Route path="/judge" element={<JudgeWorkbenchPage />} />
    </Routes>
  );
}
