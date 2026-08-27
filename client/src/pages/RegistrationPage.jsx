import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shell } from '../main.jsx';
import { api } from '../api.js';
import { getModelistProfile, onSessionChange } from '../auth.js';

export function RegistrationPage() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [message, setMessage] = useState('');
  const [profile, setProfile] = useState(getModelistProfile);

  useEffect(() => onSessionChange(() => setProfile(getModelistProfile())), []);
  const selectedEvent = useMemo(() => events.find((event) => event._id === eventId), [events, eventId]);
  const disciplinesById = useMemo(() => new Map((selectedEvent?.disciplines || []).map((discipline) => [discipline._id, discipline])), [selectedEvent]);

  useEffect(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    api.get(`/events?from=${today.toISOString()}`).then((response) => {
      setEvents(response.data);
      setEventId(response.data[0]?._id || '');
    });
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      category: form.get('category'),
      title: form.get('title'),
      scale: form.get('scale'),
      kitManufacturer: form.get('kitManufacturer'),
      notes: form.get('notes'),
    };

    const response = await api.post(`/events/${eventId}/register-entry`, payload);
    setMessage(`Registro completado. Lleva el código de registro ${response.data.entry.checkInCode} al evento.`);
    event.currentTarget.reset();
  }

  return (
    <Shell>
      <div className="card">
        <h1>Registro de modelo</h1>
        {!profile && <p className="notice">Por favor <Link to="/modelist-account">inicia sesión o crea una cuenta de modelista</Link> antes de registrar un modelo.</p>}
        {profile && <p className="notice">Registrando como {profile.name} de {[profile.city, profile.state, profile.country].filter(Boolean).join(', ') || 'ubicación no proporcionada'}.</p>}
        {message && <p className="notice">{message}</p>}
        <form className="form" onSubmit={submit}>
          <label>Evento<select value={eventId} onChange={(event) => setEventId(event.target.value)}>{events.map((event) => <option key={event._id} value={event._id}>{event.name} — {new Date(event.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}</option>)}</select></label>
          <div className="grid">
            <label>Categoría<select name="category" required>{selectedEvent?.categories?.map((category) => <option key={category._id} value={category._id}>{category.name}{disciplinesById.get(category.discipline)?.name ? ` (${disciplinesById.get(category.discipline).name})` : ''}</option>)}</select></label>
            <label>Título del modelo<input name="title" required /></label>
            <label>Escala<input name="scale" placeholder="1/48" /></label>
            <label>Fabricante del kit<input name="kitManufacturer" /></label>
          </div>
          <label>Notas<textarea name="notes" rows="3" /></label>
          <button disabled={!profile}>Enviar registro</button>
        </form>
      </div>
    </Shell>
  );
}
