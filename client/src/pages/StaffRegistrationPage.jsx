import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { getModelistProfile } from '../auth.js';
import { Shell } from '../main.jsx';

const ROLE_RANK = { super_admin: 2, admin: 1, event_admin: 0.5, modelist: 0 };

function EntriesTable({ title, entries, emptyMsg, categories, pageSize, filterFn, renderActions, actionHeader = '' }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => filterFn(entries, search), [entries, search, filterFn]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function handleSearch(q) { setSearch(q); setPage(1); }

  return (
    <section className="card" style={{ marginBottom: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
        <h2 style={{ margin: 0 }}>{title} ({entries.length})</h2>
        <input
          style={{ flex: 1, minWidth: 200, margin: 0 }}
          placeholder="Buscar por modelista, modelo, código o categoría…"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        {search && <button type="button" className="secondary compact" onClick={() => handleSearch('')}>✕</button>}
      </div>

      {entries.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>{emptyMsg}</p>
      ) : filtered.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Sin resultados para "{search}".</p>
      ) : (
        <>
          <table className="table">
            <thead><tr><th>Código</th><th>Título</th><th>Modelista</th><th>Categoría</th><th>{actionHeader}</th></tr></thead>
            <tbody>
              {pageItems.map((entry) => (
                <tr key={entry._id}>
                  <td><code>{entry.checkInCode}</code></td>
                  <td>{entry.title}</td>
                  <td>{entry.modelist?.name}</td>
                  <td>{categories?.find((c) => c._id === entry.category)?.name || '—'}</td>
                  <td>{renderActions(entry)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" className="secondary compact" onClick={() => setPage(1)} disabled={safePage === 1}>«</button>
              <button type="button" className="secondary compact" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage === 1}>‹</button>
              <span style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
                Página {safePage} de {totalPages}
                {search && ` · ${filtered.length} resultado${filtered.length !== 1 ? 's' : ''}`}
              </span>
              <button type="button" className="secondary compact" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage === totalPages}>›</button>
              <button type="button" className="secondary compact" onClick={() => setPage(totalPages)} disabled={safePage === totalPages}>»</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function StaffRegistrationPage() {
  const profile = getModelistProfile();

  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [entries, setEntries] = useState([]);
  const [toast, setToast] = useState('');
  const [message, setMessage] = useState('');

  const [modelistQuery, setModelistQuery] = useState('');
  const [modelistResults, setModelistResults] = useState([]);
  const [allModelists, setAllModelists] = useState([]);
  const [selectedModelist, setSelectedModelist] = useState(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const searchRef = useRef(null);

  const selectedEvent = useMemo(() => events.find((e) => e._id === eventId), [events, eventId]);
  const disciplinesById = useMemo(
    () => new Map((selectedEvent?.disciplines || []).map((d) => [d._id, d])),
    [selectedEvent]
  );

  useEffect(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(23, 59, 59, 999);
    Promise.all([
      api.get(`/events?from=${start.toISOString()}&to=${end.toISOString()}`),
      api.get('/modelists'),
    ]).then(([evRes, mRes]) => {
      setEvents(evRes.data);
      setEventId(evRes.data[0]?._id || '');
      setAllModelists(mRes.data);
    });
  }, []);

  useEffect(() => {
    if (!eventId) return;
    loadEntries();
  }, [eventId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function loadEntries() {
    api.get(`/events/${eventId}/entries`).then((r) => setEntries(r.data));
  }

  function handleModelistSearch(q) {
    setModelistQuery(q);
    setSelectedModelist(null);
    setCreatingNew(false);
    if (!q.trim()) { setModelistResults([]); return; }
    const lower = q.toLowerCase();
    setModelistResults(
      allModelists.filter(
        (m) => m.name?.toLowerCase().includes(lower) || m.email?.toLowerCase().includes(lower)
      ).slice(0, 8)
    );
  }

  function selectModelist(m) {
    setSelectedModelist(m);
    setModelistQuery(m.name);
    setModelistResults([]);
    setCreatingNew(false);
  }

  function startCreatingNew() {
    setSelectedModelist(null);
    setCreatingNew(true);
    setModelistResults([]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');
    const form = new FormData(e.currentTarget);
    const payload = {
      category: form.get('category'),
      title: form.get('title'),
      scale: form.get('scale'),
      kitManufacturer: form.get('kitManufacturer'),
      notes: form.get('notes'),
      checkedIn: form.get('checkedIn') === 'on',
    };

    if (selectedModelist) {
      payload.modelistEmail = selectedModelist.email;
      payload.modelistName = selectedModelist.name;
    } else if (creatingNew) {
      payload.modelistName = form.get('modelistName');
      payload.modelistEmail = form.get('modelistEmail');
      payload.modelistPhone = form.get('modelistPhone');
      payload.modelistCity = form.get('modelistCity');
      payload.modelistState = form.get('modelistState');
      payload.modelistCountry = form.get('modelistCountry');
      payload.modelistClub = form.get('modelistClub');
    } else {
      return setMessage('Selecciona un modelista existente o crea uno nuevo.');
    }

    try {
      const res = await api.post(`/events/${eventId}/staff-register-entry`, payload);
      const code = res.data.entry.checkInCode;
      const name = res.data.modelist.name;
      setToast(`Modelo registrado para ${name}. Código: ${code}`);
      e.currentTarget.reset();
      setModelistQuery('');
      setSelectedModelist(null);
      setCreatingNew(false);
      if (!allModelists.find((m) => m._id === res.data.modelist._id)) {
        setAllModelists((prev) => [...prev, res.data.modelist]);
      }
      loadEntries();
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo registrar el modelo.');
    }
  }

  async function handleCheckIn(entryId) {
    await api.patch(`/events/${eventId}/entries/${entryId}/check-in`);
    loadEntries();
  }

  const PAGE_SIZE = 20;

  const pendingEntries = entries.filter((e) => !e.checkedIn);
  const checkedInEntries = entries.filter((e) => e.checkedIn);

  function filterEntries(list, q) {
    if (!q.trim()) return list;
    const lower = q.toLowerCase();
    return list.filter((e) => {
      const categoryName = selectedEvent?.categories?.find((c) => c._id === e.category)?.name || '';
      return (
        e.checkInCode?.toLowerCase().includes(lower) ||
        e.title?.toLowerCase().includes(lower) ||
        e.modelist?.name?.toLowerCase().includes(lower) ||
        categoryName.toLowerCase().includes(lower)
      );
    });
  }

  return (
    <Shell>
      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      <h1>Mesa de registro</h1>

      <section className="card" style={{ marginBottom: '1rem' }}>
        <label>
          Evento
          <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {events.length === 0
              ? <option value="">Sin eventos hoy</option>
              : events.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.name} — {new Date(ev.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                </option>
              ))
            }
          </select>
        </label>
      </section>

      <section className="card" style={{ marginBottom: '1rem' }}>
        <h2>Registrar modelo</h2>
        {message && <p className="notice">{message}</p>}

        <div style={{ position: 'relative', marginBottom: '1rem' }}>
          <label>
            Buscar modelista (nombre o correo)
            <input
              ref={searchRef}
              value={modelistQuery}
              onChange={(e) => handleModelistSearch(e.target.value)}
              placeholder="Escribe para buscar..."
              autoComplete="off"
            />
          </label>
          {modelistResults.length > 0 && (
            <ul style={{ position: 'absolute', zIndex: 10, background: 'var(--card-bg, #fff)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.25rem 0', margin: 0, listStyle: 'none', width: '100%', maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }}>
              {modelistResults.map((m) => (
                <li key={m._id}>
                  <button
                    type="button"
                    className="secondary"
                    style={{ width: '100%', textAlign: 'left', borderRadius: 0, border: 'none', padding: '0.5rem 0.75rem' }}
                    onClick={() => selectModelist(m)}
                  >
                    <strong>{m.name}</strong>
                    {m.email && <span style={{ color: 'var(--muted)', marginLeft: '0.5rem', fontSize: '0.85rem' }}>{m.email}</span>}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className="secondary"
                  style={{ width: '100%', textAlign: 'left', borderRadius: 0, border: 'none', borderTop: '1px solid var(--border)', padding: '0.5rem 0.75rem', fontStyle: 'italic' }}
                  onClick={startCreatingNew}
                >
                  + Crear nuevo modelista
                </button>
              </li>
            </ul>
          )}
          {modelistQuery.trim() && modelistResults.length === 0 && !selectedModelist && !creatingNew && (
            <button type="button" onClick={startCreatingNew} style={{ marginTop: '0.4rem' }}>
              + Crear nuevo modelista "{modelistQuery}"
            </button>
          )}
        </div>

        {selectedModelist && (
          <p className="notice" style={{ marginBottom: '1rem' }}>
            Modelista: <strong>{selectedModelist.name}</strong>
            {selectedModelist.email && ` · ${selectedModelist.email}`}
            {selectedModelist.country && ` · ${[selectedModelist.city, selectedModelist.state, selectedModelist.country].filter(Boolean).join(', ')}`}
            {' '}<button type="button" className="secondary compact" onClick={() => { setSelectedModelist(null); setModelistQuery(''); }}>✕</button>
          </p>
        )}

        <form className="form" onSubmit={handleSubmit}>
          {creatingNew && (
            <fieldset style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.75rem', marginBottom: '0.75rem' }}>
              <legend style={{ padding: '0 0.5rem', fontWeight: 600 }}>Datos del nuevo modelista</legend>
              <p style={{ margin: '0 0 0.75rem', fontSize: '0.875rem', color: 'var(--muted)' }}>
                Si proporcionas un correo electrónico, el modelista podrá crear su cuenta más adelante en "Cuenta de modelista" usando ese mismo correo — su historial de modelos quedará vinculado automáticamente.
              </p>
              <label>Nombre<input name="modelistName" defaultValue={modelistQuery} required /></label>
              <label>Correo electrónico<input name="modelistEmail" type="email" /></label>
              <label>Teléfono<input name="modelistPhone" /></label>
              <div className="grid">
                <label>Ciudad<input name="modelistCity" /></label>
                <label>Estado<input name="modelistState" /></label>
                <label>País<input name="modelistCountry" /></label>
                <label>Club<input name="modelistClub" /></label>
              </div>
            </fieldset>
          )}

          <div className="grid">
            <label>
              Categoría
              <select name="category" required>
                {selectedEvent?.categories?.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}{disciplinesById.get(cat.discipline)?.name ? ` (${disciplinesById.get(cat.discipline).name})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>Título del modelo<input name="title" required /></label>
            <label>Escala<input name="scale" placeholder="1/48" /></label>
            <label>Fabricante del kit<input name="kitManufacturer" /></label>
          </div>
          <label>Notas<textarea name="notes" rows="2" /></label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600 }}>
            <input name="checkedIn" type="checkbox" style={{ width: 'auto', margin: 0 }} />
            Modelo presente en el evento (check-in inmediato)
          </label>

          <div className="actions">
            <button disabled={!selectedModelist && !creatingNew}>Registrar modelo</button>
          </div>
        </form>
      </section>

      <EntriesTable
        title="Pendientes de llegada"
        entries={pendingEntries}
        emptyMsg="Todos los modelos registrados ya han llegado."
        categories={selectedEvent?.categories}
        pageSize={PAGE_SIZE}
        filterFn={filterEntries}
        renderActions={(entry) => (
          <button type="button" onClick={() => handleCheckIn(entry._id)}>✓ Check-in</button>
        )}
      />

      <EntriesTable
        title="Ya presentes"
        entries={checkedInEntries}
        emptyMsg="Aún no hay modelos confirmados."
        categories={selectedEvent?.categories}
        pageSize={PAGE_SIZE}
        filterFn={filterEntries}
        renderActions={(entry) => (
          <span style={{ whiteSpace: 'nowrap', color: 'var(--muted)', fontSize: '0.85rem' }}>
            {entry.checkedInAt ? new Date(entry.checkedInAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '—'}
          </span>
        )}
        actionHeader="Hora"
      />
    </Shell>
  );
}
