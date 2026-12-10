import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shell } from '../main.jsx';
import { api } from '../api.js';
import { getModelistProfile, onSessionChange } from '../auth.js';
import { EntryFields } from '../components/EntryFields.jsx';
import { usePending } from '../hooks.js';
import { ellipsize } from '../text.js';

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

  const [pending, run] = usePending();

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

    const formEl = event.currentTarget;
    const response = await api.post(`/events/${eventId}/register-entry`, payload);
    setMessage(`Registro completado. Lleva el código de registro ${response.data.entry.displayCode || response.data.entry.checkInCode} al evento.`);
    formEl.reset();
  }

  return (
    <Shell>
      <div className="card">
        <h1>Registro de modelo</h1>
        {!profile && <p className="notice">Por favor <Link to="/modelist-account">inicia sesión o crea una cuenta de modelista</Link> antes de registrar un modelo.</p>}
        {profile && <p className="notice">Registrando como {profile.name} de {[profile.city, profile.state, profile.country].filter(Boolean).join(', ') || 'ubicación no proporcionada'}.</p>}
        {message && <p className="notice">{message}</p>}
        <form className="form" onSubmit={(e) => run(() => submit(e))}>
          <label>Evento<select value={eventId} onChange={(event) => setEventId(event.target.value)}>{events.filter((event) => !event.resultsGenerated).map((event) => <option key={event._id} value={event._id}>{ellipsize(`${event.name} — ${new Date(event.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}`)}</option>)}</select></label>
          {events.filter((event) => !event.resultsGenerated).length === 0 ? (
            <p className="notice">No hay eventos con registro de modelos disponible por ahora.</p>
          ) : selectedEvent && selectedEvent.registrationOpen === false ? (
            <p className="notice">
              El registro de modelos para <strong>{selectedEvent.name}</strong> está cerrado.
              Si necesitas registrar un modelo o corregir un registro, acude a la mesa de registro del evento o contacta a un administrador.
            </p>
          ) : (
            <>
              <EntryFields categories={selectedEvent?.categories || []} disciplinesById={disciplinesById} notesRows={3} />
              <button disabled={!profile || pending || !eventId}>Enviar registro</button>
            </>
          )}
        </form>
      </div>
    </Shell>
  );
}
