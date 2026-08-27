import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { getModelistProfile } from '../auth.js';
import { Shell } from '../main.jsx';

const ROLE_RANK = { super_admin: 2, admin: 1, modelist: 0 };
const ROLE_LABELS = { super_admin: 'Super Admin', admin: 'Admin', modelist: 'Modelista' };

function CollapsibleSection({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card" style={{ marginTop: '1rem' }}>
      <button
        className="secondary"
        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}
        onClick={() => setOpen((v) => !v)}
        type="button"
      >
        <span>{title}</span>
        <span style={{ fontSize: '1.1rem' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && <div style={{ marginTop: '1rem' }}>{children}</div>}
    </section>
  );
}

function ModelistEditModal({ modelist, actorRole, onSave, onClose }) {
  const [msg, setMsg] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const actorRank = ROLE_RANK[actorRole] ?? -1;
  const targetRank = ROLE_RANK[modelist.systemRole] ?? 0;
  const canEditRole = actorRank > targetRank || actorRank === ROLE_RANK.super_admin;
  const assignableRoles = Object.keys(ROLE_RANK).filter(
    (r) => actorRank >= ROLE_RANK.super_admin ? true : ROLE_RANK[r] < ROLE_RANK.super_admin
  );

  async function handlePasswordReset(e) {
    e.preventDefault();
    setPwMsg('');
    const form = new FormData(e.currentTarget);
    const newPassword = form.get('newPassword');
    const confirm = form.get('confirmPassword');

    if (newPassword !== confirm) return setPwMsg('Las contraseñas no coinciden.');

    try {
      const res = await api.patch(`/modelists/${modelist._id}/password`, { newPassword });
      setPwMsg(res.data.message);
      e.currentTarget.reset();
    } catch (err) {
      setPwMsg(err.response?.data?.message || 'No se pudo resetear la contraseña.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await api.patch(`/modelists/${modelist._id}`, data);
      onSave(res.data);
    } catch (err) {
      setMsg(err.response?.data?.message || 'No se pudo guardar.');
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }} onClick={onClose}>
      <div className="card" style={{ width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Editar modelista</h2>
          <button className="secondary compact" type="button" onClick={onClose}>✕</button>
        </div>
        {msg && <p className="notice">{msg}</p>}
        <form className="form" onSubmit={handleSubmit}>
          <label>Nombre<input name="name" defaultValue={modelist.name || ''} required /></label>
          <label>Correo electrónico<input name="email" type="email" defaultValue={modelist.email || ''} /></label>
          <label>Teléfono<input name="phone" defaultValue={modelist.phone || ''} /></label>
          <div className="grid">
            <label>Ciudad<input name="city" defaultValue={modelist.city || ''} /></label>
            <label>Estado<input name="state" defaultValue={modelist.state || ''} /></label>
            <label>País<input name="country" defaultValue={modelist.country || ''} /></label>
            <label>Club<input name="club" defaultValue={modelist.club || ''} /></label>
          </div>
          {canEditRole && (
            <label>
              Rol del sistema
              <select name="systemRole" defaultValue={modelist.systemRole || 'modelist'}>
                {assignableRoles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </label>
          )}
          <div className="actions">
            <button>Guardar cambios</button>
            <button className="secondary" type="button" onClick={onClose}>Cancelar</button>
          </div>
        </form>

        {actorRank >= ROLE_RANK.super_admin && (
          <>
            <hr style={{ margin: '1.25rem 0' }} />
            <h3 style={{ marginBottom: '0.5rem' }}>Resetear contraseña</h3>
            {pwMsg && <p className="notice">{pwMsg}</p>}
            <form className="form" onSubmit={handlePasswordReset}>
              <label>Nueva contraseña<input name="newPassword" type="password" minLength="8" required /></label>
              <label>Confirmar contraseña<input name="confirmPassword" type="password" minLength="8" required /></label>
              <button>Asignar nueva contraseña</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

function ModelistCreateModal({ onSave, onClose }) {
  const [msg, setMsg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await api.post('/modelists', data);
      onSave(res.data);
    } catch (err) {
      setMsg(err.response?.data?.message || 'No se pudo crear el modelista.');
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }} onClick={onClose}>
      <div className="card" style={{ width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Nuevo modelista</h2>
          <button className="secondary compact" type="button" onClick={onClose}>✕</button>
        </div>
        {msg && <p className="notice">{msg}</p>}
        <form className="form" onSubmit={handleSubmit}>
          <label>Nombre<input name="name" required /></label>
          <label>Correo electrónico<input name="email" type="email" /></label>
          <label>Teléfono<input name="phone" /></label>
          <div className="grid">
            <label>Ciudad<input name="city" /></label>
            <label>Estado<input name="state" /></label>
            <label>País<input name="country" /></label>
            <label>Club<input name="club" /></label>
          </div>
          <div className="actions">
            <button>Crear modelista</button>
            <button className="secondary" type="button" onClick={onClose}>Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminPage() {
  const profile = getModelistProfile();
  const systemRole = profile?.systemRole;
  const actorRank = ROLE_RANK[systemRole] ?? -1;
  const canCreateEvents = actorRank >= ROLE_RANK.admin;

  const [events, setEvents] = useState([]);
  const [modelists, setModelists] = useState([]);
  const [eventId, setEventId] = useState('');
  const [entries, setEntries] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [eventDetail, setEventDetail] = useState(null);
  const [judgeRemovedWarning, setJudgeRemovedWarning] = useState(false);
  const [selectedDisciplines, setSelectedDisciplines] = useState([]);
  const [catSearch, setCatSearch] = useState('');
  const [catPage, setCatPage] = useState(1);
  const CAT_PAGE_SIZE = 5;
  const [editingDisc, setEditingDisc] = useState(null);
  const [showDiscWeights, setShowDiscWeights] = useState(false);
  const [showCreateWeights, setShowCreateWeights] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [toast, setToast] = useState('');
  const [editingModelist, setEditingModelist] = useState(null);
  const [creatingModelist, setCreatingModelist] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const selectedEvent = useMemo(() => events.find((event) => event._id === eventId), [events, eventId]);
  const disciplines = selectedEvent?.disciplines || [];
  const disciplinesById = useMemo(() => new Map((disciplines).map((d) => [d._id, d])), [disciplines]);
  const sortedCategories = useMemo(() => [...(selectedEvent?.categories || [])].reverse(), [selectedEvent]);
  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return sortedCategories;
    return sortedCategories.filter((c) => c.name.toLowerCase().includes(q) || disciplinesById.get(c.discipline)?.name.toLowerCase().includes(q));
  }, [sortedCategories, catSearch, disciplinesById]);
  const catTotalPages = Math.max(1, Math.ceil(filteredCategories.length / CAT_PAGE_SIZE));
  const pagedCategories = useMemo(() => filteredCategories.slice((catPage - 1) * CAT_PAGE_SIZE, catPage * CAT_PAGE_SIZE), [filteredCategories, catPage]);

  async function load() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const [eventResponse, modelistResponse] = await Promise.all([
      api.get(`/events?from=${today.toISOString()}`),
      api.get('/modelists'),
    ]);
    setEvents(eventResponse.data);
    setModelists(modelistResponse.data);
    setEventId((current) => {
      const id = current || eventResponse.data[0]?._id || '';
      if (id) api.get(`/events/${id}`).then((r) => setEventDetail(r.data));
      return id;
    });
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!toast) return;
    const timeoutId = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(timeoutId);
  }, [toast]);
  useEffect(() => {
    if (!eventId) return;
    api.get(`/events/${eventId}/entries`).then((response) => setEntries(response.data));
    api.get(`/events/${eventId}/assignments`).then((response) => setAssignments(response.data));
    api.get(`/events/${eventId}`).then((response) => setEventDetail(response.data));
  }, [eventId]);

  async function createDiscipline(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    try {
      const raw = Object.fromEntries(new FormData(formElement));
      const { w_basicConstruction, w_painting, w_detailing, w_presentation, ...rest } = raw;
      const scoringWeights = showCreateWeights
        ? { basicConstruction: Number(w_basicConstruction) || 1, painting: Number(w_painting) || 1, detailing: Number(w_detailing) || 1, presentation: Number(w_presentation) || 1 }
        : undefined;
      await api.post(`/events/${eventId}/disciplines`, { ...rest, ...(scoringWeights ? { scoringWeights } : {}) });
      formElement.reset();
      setShowCreateWeights(false);
      load();
    } catch (err) {
      setToast(err.response?.data?.message || 'No se pudo agregar la disciplina.');
    }
  }

  async function createEvent(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = Object.fromEntries(new FormData(formElement));
    await api.post('/events', { ...formData, disciplines: [], categories: [] });
    formElement.reset();
    setToast(`Evento "${formData.name}" creado correctamente.`);
    load();
  }

  async function addCategory(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    await api.post(`/events/${eventId}/categories`, Object.fromEntries(new FormData(formElement)));
    formElement.reset();
    load();
  }

  async function removeJudge(judgeId, modelistId) {
    const hadAssignments = assignments.some((a) => String(a.judge?._id) === String(modelistId));
    await api.delete(`/events/${eventId}/judges/${judgeId}`);
    setJudgeRemovedWarning(hadAssignments);
    api.get(`/events/${eventId}`).then((r) => setEventDetail(r.data));
    api.get(`/events/${eventId}/assignments`).then((r) => setAssignments(r.data));
  }

  async function addJudge(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const res = await api.post(`/events/${eventId}/judges`, {
      modelist: form.get('modelist'),
      eligibleDisciplines: selectedDisciplines,
    });
    const judgeName = modelists.find((m) => m._id === form.get('modelist'))?.name || 'Juez';
    setToast(res.data.updated
      ? `Disciplinas de ${judgeName} actualizadas.`
      : `${judgeName} agregado. NIP: ${res.data.pin}`);
    formElement.reset();
    setSelectedDisciplines([]);
    api.get(`/events/${eventId}`).then((r) => setEventDetail(r.data));
    load();
  }

  function toggleDiscipline(id) {
    setSelectedDisciplines((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    );
  }

  async function assignJudges() {
    await api.post(`/events/${eventId}/assign-judges`);
    const response = await api.get(`/events/${eventId}/assignments`);
    setAssignments(response.data);
  }

  async function loadAuditLogs() {
    try {
      const response = await api.get('/audit');
      setAuditLogs(response.data);
    } catch { /* ignore if not authorized */ }
  }

  function handleModelistSaved(updated) {
    setModelists((prev) => prev.map((m) => m._id === updated._id ? updated : m));
    setEditingModelist(null);
    setToast(`Modelista "${updated.name}" actualizado correctamente.`);
    loadAuditLogs();
  }

  return (
    <Shell>
      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      <h1>Panel de administración</h1>

      {canCreateEvents && (
        <CollapsibleSection title="Crear evento">
          <form className="form" onSubmit={createEvent}>
            <div className="grid">
              <label>Nombre<input name="name" required /></label>
              <label>Fecha<input name="date" type="date" required /></label>
            </div>
            <label>Sede<input name="location" required /></label>
            <button>Crear evento</button>
          </form>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Administrar evento" defaultOpen={true}>
        {events.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No hay eventos próximos. Los eventos pasados no pueden modificarse.</p>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
              <label style={{ flex: 1, minWidth: 220, margin: 0 }}>
                Evento
                <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                  {events.map((event) => (
                    <option key={event._id} value={event._id}>
                      {event.name} — {new Date(event.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </option>
                  ))}
                </select>
              </label>
              {selectedEvent && (
                <Link to={`/check-in/${selectedEvent._id}`} className="badge" style={{ marginTop: '1.4rem' }}>
                  Abrir mesa de registro
                </Link>
              )}
            </div>

            <CollapsibleSection title="Disciplinas" defaultOpen={false}>
              {disciplines.length > 0 && (
                <table className="table" style={{ marginBottom: '1.25rem' }}>
                  <thead><tr><th>Nombre</th><th>Descripción</th><th>Jueces</th><th></th></tr></thead>
                  <tbody>
                    {disciplines.map((d) => {
                      const isEditing = editingDisc?._id === d._id;
                      return (
                        <tr key={d._id}>
                          <td>{isEditing
                            ? <input value={editingDisc.name} onChange={(e) => setEditingDisc({ ...editingDisc, name: e.target.value })} style={{ width: '100%' }} />
                            : d.name}
                          </td>
                          <td>{isEditing
                            ? <input value={editingDisc.description} onChange={(e) => setEditingDisc({ ...editingDisc, description: e.target.value })} style={{ width: '100%' }} />
                            : <span style={{ color: 'var(--muted)' }}>{d.description || '—'}</span>}
                          </td>
                          <td>
                            {isEditing ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                <input type="number" min="1" value={editingDisc.judgesCount} onChange={(e) => setEditingDisc({ ...editingDisc, judgesCount: Number(e.target.value) })} style={{ width: '5rem' }} />
                                <button type="button" className="secondary compact" style={{ fontSize: '0.75rem' }} onClick={() => setShowDiscWeights((v) => !v)}>
                                  {showDiscWeights ? '▲' : '▼'} Pesos
                                </button>
                                {showDiscWeights && (
                                  <div style={{ display: 'grid', gap: '0.3rem', background: 'var(--surface, #f8fafc)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem', minWidth: 180 }}>
                                    {['basicConstruction', 'painting', 'detailing', 'presentation'].map((k) => (
                                      <label key={k} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.3rem', alignItems: 'center', fontSize: '0.78rem' }}>
                                        {{ basicConstruction: 'Construcción', painting: 'Pintura', detailing: 'Detallado', presentation: 'Presentación' }[k]}
                                        <input type="number" min="0" step="0.1" value={editingDisc.scoringWeights?.[k] ?? 1} onChange={(e) => setEditingDisc({ ...editingDisc, scoringWeights: { ...editingDisc.scoringWeights, [k]: Number(e.target.value) } })} style={{ width: '4rem' }} />
                                      </label>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : d.judgesCount ?? 3}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', display: 'flex', gap: '0.4rem' }}>
                            {isEditing ? (
                              <>
                                <button type="button" className="secondary compact" onClick={async () => {
                                  try {
                                    await api.patch(`/events/${eventId}/disciplines/${d._id}`, { name: editingDisc.name, description: editingDisc.description, judgesCount: editingDisc.judgesCount, scoringWeights: editingDisc.scoringWeights });
                                    setEditingDisc(null);
                                    setShowDiscWeights(false);
                                    load();
                                    api.get(`/events/${eventId}`).then((r) => setEventDetail(r.data));
                                  } catch (err) { setToast(err.response?.data?.message || 'Error al guardar.'); }
                                }}>Guardar</button>
                                <button type="button" className="secondary compact" onClick={() => { setEditingDisc(null); setShowDiscWeights(false); }}>Cancelar</button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="secondary compact" onClick={() => { setEditingDisc({ _id: d._id, name: d.name, description: d.description || '', judgesCount: d.judgesCount ?? 3, scoringWeights: { basicConstruction: d.scoringWeights?.basicConstruction ?? 1, painting: d.scoringWeights?.painting ?? 1, detailing: d.scoringWeights?.detailing ?? 1, presentation: d.scoringWeights?.presentation ?? 1 } }); setShowDiscWeights(false); }}>Editar</button>
                                <button type="button" className="secondary compact" style={{ color: '#dc2626' }} onClick={async () => {
                                  const affectedCats = (selectedEvent?.categories || []).filter((c) => c.discipline === d._id).length;
                                  const msg = affectedCats > 0
                                    ? `¿Eliminar la disciplina "${d.name}"? Se eliminarán también ${affectedCats} categoría(s) asociada(s) y todas sus asignaciones, preselecciones y calificaciones.`
                                    : `¿Eliminar la disciplina "${d.name}"?`;
                                  if (!window.confirm(msg)) return;
                                  const res = await api.delete(`/events/${eventId}/disciplines/${d._id}`);
                                  setToast(res.data.removedCategories > 0 ? `Disciplina eliminada junto con ${res.data.removedCategories} categoría(s) asociada(s).` : 'Disciplina eliminada.');
                                  load();
                                  api.get(`/events/${eventId}`).then((r) => setEventDetail(r.data));
                                }}>Eliminar</button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              <form className="form" onSubmit={createDiscipline}>
                <label>Nombre<input name="name" placeholder="Gundam" required /></label>
                <label>Descripción<textarea name="description" /></label>
                <label>Número de jueces<input name="judgesCount" type="number" min="1" defaultValue={3} required /></label>
                <div>
                  <button type="button" className="secondary compact" style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }} onClick={() => setShowCreateWeights((v) => !v)}>
                    {showCreateWeights ? '▲' : '▼'} Configuración avanzada de puntaje
                  </button>
                  {showCreateWeights && (
                    <div className="grid" style={{ background: 'var(--surface, #f8fafc)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem', gap: '0.5rem' }}>
                      <p style={{ gridColumn: '1/-1', margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }}>Pesos relativos de cada criterio (default: todos igual). Un criterio con peso 2 vale el doble que uno con peso 1.</p>
                      <label style={{ gap: '0.2rem' }}>Construcción básica<input name="w_basicConstruction" type="number" min="0" step="0.1" defaultValue={1} /></label>
                      <label style={{ gap: '0.2rem' }}>Pintura<input name="w_painting" type="number" min="0" step="0.1" defaultValue={1} /></label>
                      <label style={{ gap: '0.2rem' }}>Detallado<input name="w_detailing" type="number" min="0" step="0.1" defaultValue={1} /></label>
                      <label style={{ gap: '0.2rem' }}>Presentación<input name="w_presentation" type="number" min="0" step="0.1" defaultValue={1} /></label>
                    </div>
                  )}
                </div>
                <button>Agregar disciplina</button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Categorías" defaultOpen={false}>
              {sortedCategories.length > 0 && (
                <>
                  <input
                    type="search"
                    placeholder="Buscar por nombre o disciplina…"
                    value={catSearch}
                    onChange={(e) => { setCatSearch(e.target.value); setCatPage(1); }}
                    style={{ marginBottom: '0.75rem', width: '100%' }}
                  />
                  <table className="table" style={{ marginBottom: '0.75rem' }}>
                    <thead><tr><th>Nombre</th><th>Disciplina</th><th>Descripción</th><th></th></tr></thead>
                    <tbody>
                      {pagedCategories.length === 0
                        ? <tr><td colSpan={4} style={{ color: 'var(--muted)', textAlign: 'center' }}>Sin resultados.</td></tr>
                        : pagedCategories.map((c) => {
                          const isEditing = editingCat?._id === c._id;
                          return (
                            <tr key={c._id}>
                              <td>{isEditing
                                ? <input value={editingCat.name} onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })} style={{ width: '100%' }} />
                                : c.name}
                              </td>
                              <td>{isEditing
                                ? <select value={editingCat.discipline} onChange={(e) => setEditingCat({ ...editingCat, discipline: e.target.value })} style={{ width: '100%' }}>
                                    {disciplines.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                                  </select>
                                : disciplinesById.get(c.discipline)?.name || '—'}
                              </td>
                              <td>{isEditing
                                ? <input value={editingCat.description} onChange={(e) => setEditingCat({ ...editingCat, description: e.target.value })} style={{ width: '100%' }} />
                                : <span style={{ color: 'var(--muted)' }}>{c.description || '—'}</span>}
                              </td>
                              <td style={{ whiteSpace: 'nowrap', display: 'flex', gap: '0.4rem' }}>
                                {isEditing ? (
                                  <>
                                    <button type="button" className="secondary compact" onClick={async () => {
                                      try {
                                        await api.patch(`/events/${eventId}/categories/${c._id}`, { name: editingCat.name, description: editingCat.description, discipline: editingCat.discipline });
                                        setEditingCat(null);
                                        load();
                                        api.get(`/events/${eventId}`).then((r) => setEventDetail(r.data));
                                      } catch (err) { setToast(err.response?.data?.message || 'Error al guardar.'); }
                                    }}>Guardar</button>
                                    <button type="button" className="secondary compact" onClick={() => setEditingCat(null)}>Cancelar</button>
                                  </>
                                ) : (
                                  <>
                                    <button type="button" className="secondary compact" onClick={() => setEditingCat({ _id: c._id, name: c.name, description: c.description || '', discipline: c.discipline })}>Editar</button>
                                    <button type="button" className="secondary compact" style={{ color: '#dc2626' }} onClick={async () => {
                                      if (!window.confirm(`¿Eliminar la categoría "${c.name}"? Se eliminarán también sus asignaciones de jueces, preselecciones y calificaciones.`)) return;
                                      await api.delete(`/events/${eventId}/categories/${c._id}`);
                                      setToast(`Categoría "${c.name}" eliminada.`);
                                      load();
                                      api.get(`/events/${eventId}`).then((r) => setEventDetail(r.data));
                                    }}>Eliminar</button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      }
                    </tbody>
                  </table>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'flex-end', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
                    <button type="button" className="secondary compact" disabled={catPage === 1} onClick={() => setCatPage((p) => p - 1)}>‹ Anterior</button>
                    <span>Página {catPage} de {catTotalPages}</span>
                    <button type="button" className="secondary compact" disabled={catPage === catTotalPages} onClick={() => setCatPage((p) => p + 1)}>Siguiente ›</button>
                  </div>
                </>
              )}
              <form className="form" onSubmit={addCategory}>
                <label>Nombre<input name="name" required /></label>
                <label>
                  Disciplina
                  <select name="discipline" required>
                    {disciplines.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                  </select>
                </label>
                <label>Descripción<textarea name="description" /></label>
                <button>Agregar categoría</button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Jueces" defaultOpen={false}>
              <form className="form" onSubmit={addJudge}>
                <label>
                  Modelista
                  <select name="modelist" required>
                    {modelists.map((m) => <option key={m._id} value={m._id}>{m.name}{m.email ? ` (${m.email})` : ''}</option>)}
                  </select>
                </label>
                <div>
                  <span style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>Disciplinas elegibles</span>
                  {disciplines.length === 0
                    ? <p style={{ color: 'var(--muted)', margin: 0 }}>No hay disciplinas registradas para este evento.</p>
                    : <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {disciplines.map((d) => (
                          <label key={d._id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', background: selectedDisciplines.includes(d._id) ? 'var(--accent, #e0f2fe)' : 'var(--bg-subtle, #f1f5f9)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.65rem', fontWeight: selectedDisciplines.includes(d._id) ? 600 : 400, transition: 'all 0.15s' }}>
                            <input
                              type="checkbox"
                              style={{ width: 'auto', margin: 0 }}
                              checked={selectedDisciplines.includes(d._id)}
                              onChange={() => toggleDiscipline(d._id)}
                            />
                            {d.name}
                          </label>
                        ))}
                      </div>
                  }
                </div>
                <button disabled={selectedDisciplines.length === 0}>Agregar juez</button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Jueces registrados" defaultOpen={false}>
              {judgeRemovedWarning && (
                <p style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: 6, padding: '0.6rem 1rem', marginBottom: '0.75rem', fontWeight: 600 }}>
                  ⚠️ El juez eliminado tenía categorías asignadas. Las asignaciones de jueces han quedado incompletas — es necesario <strong>asignar nuevamente</strong>.
                  <button type="button" className="secondary compact" style={{ marginLeft: '0.75rem' }} onClick={() => setJudgeRemovedWarning(false)}>✕</button>
                </p>
              )}
              {(!eventDetail?.judges || eventDetail.judges.length === 0) ? (
                <p style={{ color: 'var(--muted)' }}>No hay jueces registrados para este evento.</p>
              ) : (
                <table className="table">
                  <thead><tr><th>Juez</th><th>Correo</th><th>NIP</th><th>Disciplinas elegibles</th><th></th></tr></thead>
                  <tbody>
                    {eventDetail.judges.map((j) => (
                      <tr key={j._id}>
                        <td>{j.modelist?.name || '—'}</td>
                        <td>{j.modelist?.email || '—'}</td>
                        <td><code style={{ fontSize: '1rem', letterSpacing: '0.1em' }}>{j.pin}</code></td>
                        <td>{(j.eligibleDisciplines || []).map((id) => (eventDetail?.disciplines || []).find((d) => d._id === id)?.name).filter(Boolean).join(', ') || 'Todas'}</td>
                        <td><button type="button" className="secondary compact" style={{ color: '#dc2626' }} onClick={() => removeJudge(j._id, j.modelist?._id)}>Quitar</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Asignaciones de jueces" defaultOpen={false}>
              <div className="actions" style={{ marginBottom: '1rem' }}>
                <button onClick={assignJudges} type="button">Asignar automáticamente</button>
              </div>
              {(!eventDetail?.judges || eventDetail.judges.length === 0) ? (
                <p style={{ color: 'var(--muted)' }}>Agrega jueces primero para poder asignarlos.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {eventDetail.judges.map((j) => {
                    const judgeId = j.modelist?._id;
                    const judgeName = j.modelist?.name || '—';
                    const eligibleCats = (selectedEvent?.categories || []).filter((cat) =>
                      (j.eligibleDisciplines || []).some((d) => String(d) === String(cat.discipline))
                    );
                    return (
                      <div key={j._id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem 1rem' }}>
                        <div style={{ marginBottom: '0.5rem' }}>
                          <span style={{ fontWeight: 600 }}>{judgeName}</span>
                          {j.modelist?.email && <span style={{ color: 'var(--muted)', fontSize: '0.85rem', marginLeft: '0.5rem' }}>{j.modelist.email}</span>}
                        </div>
                        {eligibleCats.length === 0 ? (
                          <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.875rem' }}>Sin categorías elegibles.</p>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                            {eligibleCats.map((cat) => {
                              const disc = disciplines.find((d) => String(d._id) === String(cat.discipline));
                              const existing = assignments.find((a) => String(a.judge?._id) === String(judgeId) && String(a.category) === String(cat._id));
                              const assigned = !!existing;
                              return (
                                <button
                                  key={cat._id}
                                  type="button"
                                  onClick={async () => {
                                    if (assigned) {
                                      await api.delete(`/events/${eventId}/assignments/${existing._id}`);
                                    } else {
                                      await api.post(`/events/${eventId}/assignments`, { judge: judgeId, category: cat._id });
                                    }
                                    const r = await api.get(`/events/${eventId}/assignments`);
                                    setAssignments(r.data);
                                  }}
                                  style={{
                                    padding: '0.3rem 0.65rem', borderRadius: 6, fontSize: '0.85rem', cursor: 'pointer',
                                    background: assigned ? 'var(--accent, #0ea5e9)' : 'var(--bg-subtle, #f1f5f9)',
                                    color: assigned ? '#fff' : 'inherit',
                                    border: `1px solid ${assigned ? 'var(--accent, #0ea5e9)' : 'var(--border)'}`,
                                    fontWeight: assigned ? 600 : 400,
                                    transition: 'all 0.15s',
                                  }}
                                >
                                  {cat.name}{disc ? ` · ${disc.name}` : ''}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Entradas registradas" defaultOpen={false}>
              <table className="table">
                <thead><tr><th>Código</th><th>Título</th><th>Disciplina</th><th>Categoría</th><th>Modelista</th><th>Origen</th><th>Presente</th></tr></thead>
                <tbody>
                  {entries.map((entry) => {
                    const cat = selectedEvent?.categories?.find((c) => c._id === entry.category);
                    const disc = disciplines.find((d) => d._id === cat?.discipline);
                    return (
                    <tr key={entry._id}>
                      <td>{entry.checkInCode}</td>
                      <td>{entry.title}</td>
                      <td>{disc?.name || '—'}</td>
                      <td>{cat?.name || '—'}</td>
                      <td>{entry.modelist?.name}</td>
                      <td>{[entry.modelist?.city, entry.modelist?.state, entry.modelist?.country].filter(Boolean).join(', ')}</td>
                      <td>{entry.checkedIn ? 'Sí' : 'No'}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </CollapsibleSection>
          </>
        )}
      </CollapsibleSection>

      <CollapsibleSection title="Gestión de modelistas" defaultOpen={false}>
        <div className="actions" style={{ marginBottom: '1rem' }}>
          <button type="button" onClick={() => setCreatingModelist(true)}>+ Nuevo modelista</button>
        </div>
        <table className="table">
          <thead>
            <tr><th>Nombre</th><th>Correo</th><th>Teléfono</th><th>País</th><th>Rol</th><th></th></tr>
          </thead>
          <tbody>
            {modelists.map((m) => {
              const targetRank = ROLE_RANK[m.systemRole] ?? 0;
              const canEdit = actorRank >= ROLE_RANK.admin && (actorRank >= ROLE_RANK.super_admin || targetRank < ROLE_RANK.super_admin);
              return (
                <tr key={m._id}>
                  <td>{m.name}</td>
                  <td>{m.email}</td>
                  <td>{m.phone || '—'}</td>
                  <td>{m.country || '—'}</td>
                  <td><span className="badge">{ROLE_LABELS[m.systemRole] || m.systemRole}</span></td>
                  <td>
                    {canEdit && (
                      <button className="secondary compact" type="button" onClick={() => setEditingModelist(m)}>Editar</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </CollapsibleSection>

      <CollapsibleSection title="Historial de cambios" defaultOpen={false}>
        <div className="actions" style={{ marginBottom: '1rem' }}>
          <button type="button" onClick={loadAuditLogs}>Actualizar historial</button>
        </div>
        {auditLogs.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>Sin registros. Haz clic en "Actualizar historial" para cargar.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Fecha</th><th>Administrador</th><th>Descripción</th></tr></thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log._id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(log.createdAt).toLocaleString('es-MX')}</td>
                  <td>{log.actor?.name}<br /><small>{log.actor?.email}</small><br /><small style={{ color: 'var(--muted)' }}>{ROLE_LABELS[log.actor?.systemRole] || log.actor?.systemRole}</small></td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>{log.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CollapsibleSection>

      {creatingModelist && (
        <ModelistCreateModal
          onSave={(created) => {
            setModelists((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
            setCreatingModelist(false);
            setToast(`Modelista "${created.name}" creado correctamente.`);
          }}
          onClose={() => setCreatingModelist(false)}
        />
      )}
      {editingModelist && (
        <ModelistEditModal
          modelist={editingModelist}
          actorRole={systemRole}
          onSave={handleModelistSaved}
          onClose={() => setEditingModelist(null)}
        />
      )}
    </Shell>
  );
}
