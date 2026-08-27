import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { getAccessToken, getModelistProfile, getModelistRefreshToken, onSessionChange, setModelistSession } from '../auth.js';
import { Shell } from '../main.jsx';

export function ModelistAccountPage() {
  const [mode, setMode] = useState('login');
  const [message, setMessage] = useState('');
  const [pwMessage, setPwMessage] = useState('');
  const [profile, setProfile] = useState(getModelistProfile);
  const navigate = useNavigate();

  useEffect(() => onSessionChange(() => setProfile(getModelistProfile())), []);

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form);

    try {
      const response = await api.post(`/modelist-auth/${mode}`, payload);
      setModelistSession(response.data.accessToken, response.data.modelist, response.data.refreshToken);
      navigate('/register');
    } catch (error) {
      setMessage(error.response?.data?.message || 'No se pudo completar la solicitud de la cuenta.');
    }
  }

  async function updateProfile(event) {
    event.preventDefault();
    setMessage('');
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form);

    try {
      const response = await api.patch('/modelist-auth/me', payload);
      setModelistSession(getAccessToken(), response.data, getModelistRefreshToken());
      setMessage('Tus datos se actualizaron correctamente.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'No se pudieron actualizar tus datos.');
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setPwMessage('');
    const form = new FormData(event.currentTarget);
    const currentPassword = form.get('currentPassword');
    const newPassword = form.get('newPassword');
    const confirmPassword = form.get('confirmPassword');

    if (newPassword !== confirmPassword) {
      return setPwMessage('Las contraseñas nuevas no coinciden.');
    }

    try {
      const response = await api.patch('/modelist-auth/me/password', { currentPassword, newPassword });
      setPwMessage(response.data.message);
      event.currentTarget.reset();
    } catch (error) {
      setPwMessage(error.response?.data?.message || 'No se pudo cambiar la contraseña.');
    }
  }

  if (profile) {
    return (
      <Shell>
        <div className="card" style={{ maxWidth: 720 }}>
          <h1>Mi cuenta de modelista</h1>
          <p>Actualiza tus datos de modelista para mantener correcta la información de tus registros.</p>
          {message && <p className="notice">{message}</p>}
          <form className="form" onSubmit={updateProfile} style={{ marginTop: '1rem' }}>
            <label>Nombre<input name="name" defaultValue={profile.name || ''} required /></label>
            <label>Correo electrónico<input name="email" type="email" defaultValue={profile.email || ''} required /></label>
            <label>Número de teléfono<input name="phone" defaultValue={profile.phone || ''} /></label>
            <div className="grid">
              <label>Ciudad<input name="city" defaultValue={profile.city || ''} /></label>
              <label>Estado / Provincia<input name="state" defaultValue={profile.state || ''} /></label>
              <label>País<input name="country" defaultValue={profile.country || ''} required /></label>
              <label>Club<input name="club" defaultValue={profile.club || ''} /></label>
            </div>
            <button>Guardar cambios</button>
          </form>

          <hr style={{ margin: '1.5rem 0' }} />
          <h2>Cambiar contraseña</h2>
          {pwMessage && <p className="notice">{pwMessage}</p>}
          <form className="form" onSubmit={changePassword}>
            <label>Contraseña actual<input name="currentPassword" type="password" required /></label>
            <label>Nueva contraseña<input name="newPassword" type="password" minLength="8" required /></label>
            <label>Confirmar nueva contraseña<input name="confirmPassword" type="password" minLength="8" required /></label>
            <button>Cambiar contraseña</button>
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
        {message && <p className="notice">{message}</p>}
        <div className="actions">
          <button className={mode === 'login' ? '' : 'secondary'} onClick={() => setMode('login')}>Iniciar sesión</button>
          <button className={mode === 'register' ? '' : 'secondary'} onClick={() => setMode('register')}>Crear cuenta</button>
        </div>
        <form className="form" onSubmit={submit} style={{ marginTop: '1rem' }}>
          {mode === 'register' && <label>Nombre<input name="name" required /></label>}
          <label>Correo electrónico<input name="email" type="email" required /></label>
          {mode === 'register' && <label>Número de teléfono<input name="phone" /></label>}
          <label>Contraseña<input name="password" type="password" minLength="8" required /></label>
          {mode === 'register' && <div className="grid">
            <label>Ciudad<input name="city" /></label>
            <label>Estado / Provincia<input name="state" /></label>
            <label>País<input name="country" required /></label>
            <label>Club<input name="club" /></label>
          </div>}
          <button>{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</button>
        </form>
      </div>
    </Shell>
  );
}
