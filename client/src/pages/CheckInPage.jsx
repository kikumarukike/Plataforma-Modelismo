import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, openPdf } from '../api.js';
import { ConfirmModal, Modal } from '../components/Modal.jsx';
import { EntryFields } from '../components/EntryFields.jsx';
import { EntriesTable } from '../components/EntriesTable.jsx';
import { CheckInButton, EditEntryButton, PrintPapeletaButton, UncheckInButton } from '../components/IconButtons.jsx';
import { Shell } from '../main.jsx';

const PAGE_SIZE = 20;

export function CheckInPage() {
  const { eventId } = useParams();
  const [event, setEvent] = useState(null);
  const [entries, setEntries] = useState([]);
  const [toast, setToast] = useState('');
  const [message, setMessage] = useState('');
  const [editingEntry, setEditingEntry] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const disciplinesById = useMemo(
    () => new Map((event?.disciplines || []).map((d) => [d._id, d])),
    [event]
  );

  function load() {
    api.get(`/events/${eventId}/entries`).then((r) => setEntries(r.data));
  }

  useEffect(() => {
    api.get(`/events/${eventId}`).then((r) => setEvent(r.data));
    load();
  }, [eventId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function handleCheckIn(entryId) {
    await api.patch(`/events/${eventId}/entries/${entryId}/check-in`);
    load();
  }

  function handleUncheckIn(entry) {
    setPendingConfirm({
      title: 'Deshacer check-in',
      message: `¿Quitar el check-in de "${entry.title}" (${entry.displayCode || entry.checkInCode})?`,
      confirmLabel: 'Quitar check-in',
      danger: true,
      onConfirm: async () => {
        await api.patch(`/events/${eventId}/entries/${entry._id}/check-in`, { checkedIn: false });
        load();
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
      load();
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo actualizar el modelo.');
    }
  }

  function filterEntries(list, q) {
    if (!q.trim()) return list;
    const lower = q.toLowerCase();
    return list.filter((e) => {
      const categoryName = event?.categories?.find((c) => c._id === e.category)?.name || '';
      return (
        e.displayCode?.toLowerCase().includes(lower) ||
        e.title?.toLowerCase().includes(lower) ||
        e.modelist?.name?.toLowerCase().includes(lower) ||
        e.modelistCode?.toLowerCase().includes(lower) ||
        categoryName.toLowerCase().includes(lower)
      );
    });
  }

  const pendingEntries = entries.filter((e) => !e.checkedIn);
  const checkedInEntries = entries.filter((e) => e.checkedIn);

  return (
    <Shell>
      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      <h1>Entradas registradas{event ? ` — ${event.name}` : ''}</h1>
      {event?.resultsGenerated && (
        <p className="notice" style={{ background: '#e0e7ff', border: '1px solid #a5b4fc', color: '#3730a3', padding: '0.6rem 0.75rem', borderRadius: 6 }}>
          Este evento está cerrado — los resultados ya fueron generados. Solo se pueden reimprimir papeletas.
        </p>
      )}
      {message && <p className="notice">{message}</p>}

      {editingEntry && (
        <Modal title={<>Editar modelo — <code>{editingEntry.displayCode || editingEntry.checkInCode}</code></>} onClose={() => setEditingEntry(null)}>
          <form className="form" onSubmit={handleEditSubmit}>
            <EntryFields categories={event?.categories || []} disciplinesById={disciplinesById} entry={editingEntry} />
            {editingEntry.checkedIn && (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--muted)' }}>
                Este modelo ya hizo check-in. Cambiar la categoría lo mueve de inmediato y limpia sus votos de preselección/calificación en la categoría anterior.
              </p>
            )}
            <div className="actions">
              <button>Guardar cambios</button>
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

      <EntriesTable
        title="Pendientes de llegada"
        entries={pendingEntries}
        emptyMsg="Todos los modelos registrados ya han llegado."
        categories={event?.categories}
        pageSize={PAGE_SIZE}
        filterFn={filterEntries}
        renderActions={(entry) => (
          <span style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {!event?.resultsGenerated && <CheckInButton onClick={() => handleCheckIn(entry._id)} />}
            <PrintPapeletaButton onClick={() => openPdf(`/events/${eventId}/entries/${entry._id}/papeleta`, setMessage)} />
            {!event?.resultsGenerated && <EditEntryButton onClick={() => setEditingEntry(entry)} />}
          </span>
        )}
      />

      <EntriesTable
        title="Ya presentes"
        entries={checkedInEntries}
        emptyMsg="Aún no hay modelos confirmados."
        categories={event?.categories}
        pageSize={PAGE_SIZE}
        filterFn={filterEntries}
        renderActions={(entry) => (
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={{ whiteSpace: 'nowrap', color: 'var(--muted)', fontSize: '0.85rem' }}>
              {entry.checkedInAt ? new Date(entry.checkedInAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '—'}
            </span>
            <PrintPapeletaButton onClick={() => openPdf(`/events/${eventId}/entries/${entry._id}/papeleta`, setMessage)} />
            {!event?.resultsGenerated && <EditEntryButton onClick={() => setEditingEntry(entry)} />}
            {!event?.resultsGenerated && <UncheckInButton onClick={() => handleUncheckIn(entry)} />}
          </span>
        )}
        actionHeader="Hora / Acciones"
      />
    </Shell>
  );
}
