import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Shell } from '../main.jsx';

export function CheckInPage() {
  const { eventId } = useParams();
  const [entries, setEntries] = useState([]);
  const [query, setQuery] = useState('');

  async function load() {
    const response = await api.get(`/events/${eventId}/entries`);
    setEntries(response.data);
  }

  useEffect(() => { load(); }, [eventId]);

  const filtered = useMemo(() => entries.filter((entry) => `${entry.checkInCode} ${entry.title} ${entry.modelist?.name}`.toLowerCase().includes(query.toLowerCase())), [entries, query]);

  async function checkIn(entryId) {
    await api.patch(`/events/${eventId}/entries/${entryId}/check-in`);
    load();
  }

  return (
    <Shell>
      <div className="card">
        <h1>Registro de llegada al evento</h1>
        <label>Buscar por código, título o modelista<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <table className="table">
          <thead><tr><th>Código</th><th>Modelo</th><th>Modelista</th><th>Estatus</th><th></th></tr></thead>
          <tbody>{filtered.map((entry) => <tr key={entry._id}><td>{entry.checkInCode}</td><td>{entry.title}</td><td>{entry.modelist?.name}</td><td>{entry.checkedIn ? 'Llegó' : 'Pendiente'}</td><td>{!entry.checkedIn && <button onClick={() => checkIn(entry._id)}>Marcar llegada</button>}</td></tr>)}</tbody>
        </table>
      </div>
    </Shell>
  );
}
