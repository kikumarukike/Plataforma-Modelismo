import { useEffect, useMemo, useRef, useState } from 'react';
import { api, openPdf } from '../api.js';
import { ConfirmModal, Modal } from '../components/Modal.jsx';
import { EntryFields } from '../components/EntryFields.jsx';
import { EntriesTable } from '../components/EntriesTable.jsx';
import { CheckInButton, EditEntryButton, PrintPapeletaButton, UncheckInButton } from '../components/IconButtons.jsx';
import { Shell } from '../main.jsx';
import { usePending } from '../hooks.js';
import { ellipsize, eventDateLabel } from '../text.js';

export function StaffRegistrationPage() {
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
  const [editingEntry, setEditingEntry] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [entryDirty, setEntryDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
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

  const [pending, run] = usePending();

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
      payload.modelistBirthDate = form.get('modelistBirthDate') || undefined;
    } else {
      return setMessage('Selecciona un modelista existente o crea uno nuevo.');
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/events/${eventId}/staff-register-entry`, payload);
      const code = res.data.entry.displayCode || res.data.entry.checkInCode;
      const name = res.data.modelist.name;
      setToast(`Modelo registrado para ${name}. Código: ${code}`);
      const modelist = res.data.modelist;
      if (!allModelists.find((m) => m._id === modelist._id)) {
        setAllModelists((prev) => [...prev, modelist]);
      }
      setSelectedModelist(modelist);
      setModelistQuery(modelist.name);
      setCreatingNew(false);
      setEntryDirty(false);
      loadEntries();
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo registrar el modelo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckIn(entryId) {
    await api.patch(`/events/${eventId}/entries/${entryId}/check-in`);
    loadEntries();
  }

  function handleUncheckIn(entry) {
    setPendingConfirm({
      title: 'Deshacer check-in',
      message: `¿Quitar el check-in de "${entry.title}" (${entry.displayCode || entry.checkInCode})?`,
      confirmLabel: 'Quitar check-in',
      danger: true,
      onConfirm: async () => {
        await api.patch(`/events/${eventId}/entries/${entry._id}/check-in`, { checkedIn: false });
        loadEntries();
      },
    });
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      await api.patch(`/events/${eventId}/entries/${editingEntry._id}`, {
        category: form.get('category'),
        title: form.get('title'),
        scale: form.get('scale'),
        kitManufacturer: form.get('kitManufacturer'),
        notes: form.get('notes'),
      });
      setToast('Modelo actualizado.');
      setEditingEntry(null);
      loadEntries();
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo actualizar el modelo.');
    }
  }

  function requestToggleRegistration() {
    const closing = selectedEvent.registrationOpen !== false;
    setPendingConfirm({
      title: closing ? 'Cerrar registro' : 'Reabrir registro',
      message: closing
        ? '¿Cerrar el registro de modelos? Ya no se podrán registrar modelos nuevos y el acceso de jueces quedará habilitado para este evento.'
        : '¿Reabrir el registro de modelos? Si el proceso de jueceo ya está en curso pueden suceder problemas inesperados: modelos recién llegados no tendrían votos ni calificaciones, y el acceso de jueces se deshabilitará de inmediato.',
      confirmLabel: closing ? 'Cerrar registro' : 'Reabrir registro',
      danger: !closing,
      onConfirm: async () => {
        try {
          const res = await api.patch(`/events/${eventId}/registration`, { registrationOpen: !closing });
          setEvents((prev) => prev.map((ev) => (ev._id === res.data._id ? res.data : ev)));
          setToast(res.data.registrationOpen ? 'Registro reabierto. El acceso de jueces se deshabilitó.' : 'Registro cerrado. El acceso de jueces está habilitado.');
        } catch (err) {
          setMessage(err.response?.data?.message || 'No se pudo actualizar el estado del registro.');
        }
      },
    });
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
        e.displayCode?.toLowerCase().includes(lower) ||
        e.title?.toLowerCase().includes(lower) ||
        e.modelist?.name?.toLowerCase().includes(lower) ||
        e.modelistCode?.toLowerCase().includes(lower) ||
        categoryName.toLowerCase().includes(lower)
      );
    });
  }

  return (
    <Shell>
      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      <h1>Mesa de registro</h1>

      <section className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
          <label style={{ flex: 1, minWidth: 220, margin: 0 }}>
            Evento
            <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Selecciona un evento…</option>
              {events.filter((ev) => !ev.resultsGenerated).map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ellipsize(`${ev.name} — ${eventDateLabel(ev)}`)}
                </option>
              ))}
            </select>
          </label>
          {selectedEvent && (
            <>
              <span className="badge" style={{ background: selectedEvent.registrationOpen !== false ? '#dcfce7' : '#fee2e2', color: selectedEvent.registrationOpen !== false ? '#166534' : '#991b1b' }}>
                {selectedEvent.registrationOpen !== false ? 'Registro abierto' : 'Registro cerrado'}
              </span>
              <button type="button" className="secondary compact" onClick={requestToggleRegistration}>
                {selectedEvent.registrationOpen !== false ? 'Cerrar registro' : 'Reabrir registro'}
              </button>
            </>
          )}
        </div>
        {events.length === 0 && <p style={{ color: 'var(--muted)', margin: '0.75rem 0 0' }}>No hay eventos programados para hoy.</p>}
      </section>

      {!eventId && events.length > 0 && (
        <p style={{ color: 'var(--muted)' }}>Selecciona un evento para ver el registro de modelos.</p>
      )}

      {eventId && selectedEvent && (
      <>
      {message && <p className="notice">{message}</p>}

      {editingEntry && (
        <Modal title={<>Editar modelo — <code>{editingEntry.displayCode || editingEntry.checkInCode}</code></>} onClose={() => setEditingEntry(null)}>
          <form className="form" onSubmit={(e) => run(() => handleEditSubmit(e))}>
            <EntryFields categories={selectedEvent.categories || []} disciplinesById={disciplinesById} entry={editingEntry} />
            {editingEntry.checkedIn && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--muted)' }}>
                Este modelo ya hizo check-in. Cambiar la categoría lo mueve de inmediato y limpia sus votos de preselección/calificación en la categoría anterior.
              </p>
            )}
            <div className="actions">
              <button disabled={pending}>Guardar cambios</button>
              <button type="button" className="secondary" onClick={() => setEditingEntry(null)}>Cancelar</button>
            </div>
          </form>
        </Modal>
      )}

      {pendingConfirm && (
        <ConfirmModal
          title={pendingConfirm.title}
          message={pendingConfirm.message}
          confirmLabel={pendingConfirm.confirmLabel}
          danger={pendingConfirm.danger}
          onClose={() => setPendingConfirm(null)}
          onConfirm={async () => {
            const action = pendingConfirm.onConfirm;
            setPendingConfirm(null);
            await action();
          }}
        />
      )}

      {selectedEvent.registrationOpen !== false ? (
      <section className="card" style={{ marginBottom: '1rem' }}>
        <h2>Registrar modelo</h2>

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
          <p className="notice" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            Modelista: <strong>{selectedModelist.name}</strong>
            {selectedModelist.email && ` · ${selectedModelist.email}`}
            {selectedModelist.country && ` · ${[selectedModelist.city, selectedModelist.state, selectedModelist.country].filter(Boolean).join(', ')}`}
            <button
              type="button"
              className="secondary compact"
              style={{ marginLeft: 'auto' }}
              title="Imprimir papeletas de todos los modelos de este concursante"
              onClick={() => openPdf(`/events/${eventId}/modelists/${selectedModelist._id}/papeletas`, setMessage)}
            >
              🖨 Papeletas
            </button>
            <button type="button" className="secondary compact" onClick={() => { setSelectedModelist(null); setModelistQuery(''); }}>✕</button>
          </p>
        )}

        <form className="form" onSubmit={(e) => run(() => handleSubmit(e))} onChange={() => setEntryDirty(true)}>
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
                <label>Fecha de nacimiento<input name="modelistBirthDate" type="date" /></label>
                <label>Ciudad<input name="modelistCity" /></label>
                <label>Estado<input name="modelistState" /></label>
                <label>País<input name="modelistCountry" /></label>
                <label>Club<input name="modelistClub" /></label>
              </div>
            </fieldset>
          )}

          <EntryFields categories={selectedEvent.categories || []} disciplinesById={disciplinesById} />

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600 }}>
            <input name="checkedIn" type="checkbox" defaultChecked style={{ width: 'auto', margin: 0 }} />
            Modelo presente en el evento (check-in inmediato)
          </label>

          <div className="actions">
            <button
              disabled={submitting || !entryDirty || (!selectedModelist && !creatingNew)}
              title={!entryDirty ? 'Llena o modifica el formulario para registrar un modelo' : undefined}
            >
              Registrar modelo
            </button>
          </div>
        </form>
      </section>
      ) : (
        <p className="notice" style={{ marginBottom: '1rem' }}>
          El registro de modelos está cerrado para este evento. No es posible dar de alta modelos nuevos.
        </p>
      )}

      <EntriesTable
        title="Pendientes de llegada"
        entries={pendingEntries}
        emptyMsg="Todos los modelos registrados ya han llegado."
        categories={selectedEvent?.categories}
        pageSize={PAGE_SIZE}
        filterFn={filterEntries}
        renderActions={(entry) => (
          <span style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <CheckInButton onClick={() => handleCheckIn(entry._id)} />
            <PrintPapeletaButton onClick={() => openPdf(`/events/${eventId}/entries/${entry._id}/papeleta`, setMessage)} />
            <EditEntryButton onClick={() => setEditingEntry(entry)} />
          </span>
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
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={{ whiteSpace: 'nowrap', color: 'var(--muted)', fontSize: '0.85rem' }}>
              {entry.checkedInAt ? new Date(entry.checkedInAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '—'}
            </span>
            <PrintPapeletaButton onClick={() => openPdf(`/events/${eventId}/entries/${entry._id}/papeleta`, setMessage)} />
            <EditEntryButton onClick={() => setEditingEntry(entry)} />
            <UncheckInButton onClick={() => handleUncheckIn(entry)} />
          </span>
        )}
        actionHeader="Hora / Acciones"
      />
      </>
      )}
    </Shell>
  );
}
