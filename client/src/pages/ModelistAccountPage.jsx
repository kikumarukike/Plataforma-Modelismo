import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { getAccessToken, getModelistProfile, getModelistRefreshToken, onSessionChange, setModelistSession } from '../auth.js';
import { Shell } from '../main.jsx';
import { Turnstile } from '../components/Turnstile.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { usePending } from '../hooks.js';
import { toDateInput } from '../text.js';

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';

export function ModelistAccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const setMode = (m) => setSearchParams((prev) => {
    const params = {};
    if (m === 'register') params.mode = 'register';
    if (prev.get('next')) params.next = prev.get('next');
    return params;
  }, { replace: true });
  const [message, setMessage] = useState({ text: '', error: false });
  const [pwMessage, setPwMessage] = useState({ text: '', error: false });
  const [profile, setProfile] = useState(getModelistProfile);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaError, setCaptchaError] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [formValid, setFormValid] = useState(false);
  const turnstileRef = useRef(null);
  const formRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => onSessionChange(() => setProfile(getModelistProfile())), []);
  useEffect(() => setFormValid(formRef.current?.checkValidity() ?? false), [mode]);

  const [pending, run] = usePending();

  async function submit(event) {
    event.preventDefault();
    setMessage({ text: '', error: false });
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form);

    if (mode === 'register' && TURNSTILE_SITE_KEY && !captchaToken) {
      return setMessage({ text: 'Completa la verificación anti-bot para crear tu cuenta.', error: true });
    }
    payload.captchaToken = captchaToken;

    try {
      const response = await api.post(`/modelist-auth/${mode}`, payload);
      setModelistSession(response.data.accessToken, response.data.modelist, response.data.refreshToken);
      const next = searchParams.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/register');
    } catch (error) {
      setMessage({ text: error.response?.data?.message || 'No se pudo completar la solicitud de la cuenta.', error: true });
      setCaptchaToken('');
      if (turnstileRef.current != null) window.turnstile?.reset(turnstileRef.current);
    }
  }

  async function forgotPassword(event) {
    event.preventDefault();
    setMessage({ text: '', error: false });
    try {
      const r = await api.post('/modelist-auth/forgot-password', { email: new FormData(event.currentTarget).get('email') });
      setMessage({ text: r.data.message, error: false });
    } catch {
      setMessage({ text: 'No se pudo procesar la solicitud. Intenta más tarde.', error: true });
    }
  }

  async function updateProfile(event) {
    event.preventDefault();
    setMessage({ text: '', error: false });
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form);

    try {
      const response = await api.patch('/modelist-auth/me', payload);
      setModelistSession(getAccessToken(), response.data, getModelistRefreshToken());
      setMessage({
        text: response.data.emailChanged && !response.data.emailVerified
          ? 'Tus datos se actualizaron. Tu correo nuevo requiere verificación — revisa tu bandeja.'
          : 'Tus datos se actualizaron correctamente.',
        error: false,
      });
    } catch (error) {
      setMessage({ text: error.response?.data?.message || 'No se pudieron actualizar tus datos.', error: true });
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setPwMessage({ text: '', error: false });
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const currentPassword = form.get('currentPassword');
    const newPassword = form.get('newPassword');
    const confirmPassword = form.get('confirmPassword');

    if (newPassword !== confirmPassword) {
      return setPwMessage({ text: 'Las contraseñas nuevas no coinciden.', error: true });
    }

    try {
      const response = await api.patch('/modelist-auth/me/password', { currentPassword, newPassword });
      setPwMessage({ text: response.data.message, error: false });
      formEl.reset();
    } catch (error) {
      setPwMessage({ text: error.response?.data?.message || 'No se pudo cambiar la contraseña.', error: true });
    }
  }

  if (profile) {
    return (
      <Shell>
        <div className="card" style={{ maxWidth: 720 }}>
          <h1>Mi cuenta de modelista</h1>
          <p>Actualiza tus datos de modelista para mantener correcta la información de tus registros.</p>
          {message.text && <p className={message.error ? 'notice error' : 'notice'}>{message.text}</p>}
          <form className="form" onSubmit={(e) => run(() => updateProfile(e))} style={{ marginTop: '1rem' }}>
            <label>Nombre<input name="name" defaultValue={profile.name || ''} required /></label>
            <label>Correo electrónico<input name="email" type="email" defaultValue={profile.email || ''} required /></label>
            <p style={{ margin: '-0.5rem 0 0', fontSize: '0.85rem' }}>
              {profile.emailVerified
                ? <span className="badge" style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }}>✓ Correo verificado</span>
                : <span className="badge" style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047' }}>⚠ Pendiente de verificación — no podrás registrar modelos hasta confirmarlo</span>}
            </p>
            <label>Número de teléfono<input name="phone" defaultValue={profile.phone || ''} /></label>
            <div className="grid">
              <label>Fecha de nacimiento<input name="birthDate" type="date" defaultValue={toDateInput(profile.birthDate)} /></label>
              <label>Ciudad<input name="city" defaultValue={profile.city || ''} /></label>
              <label>Estado / Provincia<input name="state" defaultValue={profile.state || ''} /></label>
              <label>País<input name="country" defaultValue={profile.country || ''} required /></label>
              <label>Club<input name="club" defaultValue={profile.club || ''} /></label>
            </div>
            <button disabled={pending}>Guardar cambios</button>
          </form>

          <hr style={{ margin: '1.5rem 0' }} />
          <h2>Cambiar contraseña</h2>
          {pwMessage.text && <p className={pwMessage.error ? 'notice error' : 'notice'}>{pwMessage.text}</p>}
          <form className="form" onSubmit={(e) => run(() => changePassword(e))}>
            <PasswordInput label="Contraseña actual" name="currentPassword" required />
            <PasswordInput label="Nueva contraseña" name="newPassword" minLength="8" required />
            <PasswordInput label="Confirmar nueva contraseña" name="confirmPassword" minLength="8" required />
            <button disabled={pending}>Cambiar contraseña</button>
          </form>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="card" style={{ maxWidth: 720 }}>
        <h1>{mode === 'login' ? 'Acceso de modelista' : 'Crear cuenta de modelista'}</h1>
        <p>Usa tu cuenta para mantener correcto tu historial de modelista y evitar errores en tu nombre al registrarte.</p>
        {message.text && <p className={message.error ? 'notice error' : 'notice'}>{message.text}</p>}
        <div className="actions">
          <button className={mode === 'login' ? '' : 'secondary'} onClick={() => setMode('login')}>Iniciar sesión</button>
          <button className={mode === 'register' ? '' : 'secondary'} onClick={() => setMode('register')}>Crear cuenta</button>
        </div>
        {mode === 'login' && forgotMode ? (
          <form className="form" onSubmit={(e) => run(() => forgotPassword(e))} style={{ marginTop: '1rem' }}>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
              Te enviaremos un enlace para restablecer tu contraseña.
            </p>
            <label>Correo electrónico<input name="email" type="email" required /></label>
            <div className="actions">
              <button disabled={pending}>Enviar enlace</button>
              <button type="button" className="secondary" onClick={() => setForgotMode(false)}>Volver</button>
            </div>
          </form>
        ) : (
        <form ref={formRef} className="form" onChange={(e) => setFormValid(e.currentTarget.checkValidity())} onSubmit={(e) => run(() => submit(e))} style={{ marginTop: '1rem' }}>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--muted, #64748b)' }}>
            Los campos marcados con <span className="req">*</span> son obligatorios.
          </p>
          {mode === 'register' && <label><span>Nombre<span className="req">*</span></span><input name="name" required /></label>}
          <label><span>Correo electrónico<span className="req">*</span></span><input name="email" type="email" required /></label>
          {mode === 'register' && <label>Número de teléfono<input name="phone" /></label>}
          <PasswordInput label={<span>Contraseña<span className="req">*</span></span>} name="password" minLength="8" required />
          {mode === 'register' && <div className="grid">
            <label>Fecha de nacimiento<input name="birthDate" type="date" /></label>
            <label>Ciudad<input name="city" /></label>
            <label>Estado / Provincia<input name="state" /></label>
            <label><span>País<span className="req">*</span></span><input name="country" required /></label>
            <label>Club<input name="club" /></label>
          </div>}
          {mode === 'register' && TURNSTILE_SITE_KEY && (
            <div style={{ marginTop: '0.25rem' }}>
              <Turnstile
                siteKey={TURNSTILE_SITE_KEY}
                widgetRef={turnstileRef}
                onVerify={(t) => { setCaptchaToken(t); setCaptchaError(false); }}
                onExpire={() => setCaptchaToken('')}
                onError={() => { setCaptchaToken(''); setCaptchaError(true); }}
              />
              {captchaError && (
                <p className="notice error" style={{ marginTop: '0.5rem' }}>
                  No se pudo cargar la verificación anti-bot. Recarga la página; si continúa, avisa al administrador.
                </p>
              )}
            </div>
          )}
          <button disabled={pending || !formValid || (mode === 'register' && TURNSTILE_SITE_KEY && !captchaToken)}>
            {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
          </button>
          {mode === 'login' && (
            <button type="button" className="secondary compact" style={{ marginTop: '0.5rem', padding: 0, background: 'none', border: 'none', color: 'var(--primary, #2563eb)', textDecoration: 'underline', fontWeight: 400 }} onClick={() => setForgotMode(true)}>
              ¿Olvidaste tu contraseña?
            </button>
          )}
        </form>
        )}
      </div>
    </Shell>
  );
}
