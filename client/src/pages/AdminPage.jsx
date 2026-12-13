import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, openPdf } from '../api.js';
import { getModelistProfile } from '../auth.js';
import { ConfirmModal, Modal } from '../components/Modal.jsx';
import { ModelistPicker } from '../components/ModelistPicker.jsx';
import { DisciplineChips } from '../components/DisciplineChips.jsx';
import { EventFields } from '../components/EventFields.jsx';
import { eventDateLabel, toDateInput } from '../text.js';
import { ScoringWeightsModal, SCORE_CRITERIA } from '../components/ScoringWeightsModal.jsx';
import { CancelButton, EditEntryButton, LockButton, PickWinnerButton, RemoveButton, SaveButton, UnlockButton } from '../components/IconButtons.jsx';
import { Shell } from '../main.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';

const ROLE_RANK = { super_admin: 3, admin: 2, event_admin: 1, modelist: 0 };
const ROLE_LABELS = { super_admin: 'Super Admin', admin: 'Admin', event_admin: 'Admin de evento', modelist: 'Modelista', judge: 'Juez', anon: 'Público' };

function CollapsibleSection({ title, defaultOpen = false, locked = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card" style={{ marginTop: '1rem' }}>
      <button
        className="secondary"
        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}
        onClick={() => setOpen((v) => !v)}
        type="button"
      >
        <span>{title}{locked ? ' 🔒' : ''}</span>
        <span style={{ fontSize: '1.1rem' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop: '1rem' }}>
          {locked
            ? <fieldset disabled style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>{children}</fieldset>
            : children}
        </div>
      )}
    </section>
  );
}

function ModelistEditModal({ modelist, actorRole, onSave, onClose }) {
  const [msg, setMsg] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwSending, setPwSending] = useState(false);
  const actorRank = ROLE_RANK[actorRole] ?? -1;
  const targetRank = ROLE_RANK[modelist.systemRole] ?? 0;
  const canEditRole = actorRank > targetRank || actorRank === ROLE_RANK.super_admin;
  const assignableRoles = Object.keys(ROLE_RANK).filter(
    (r) => actorRank >= ROLE_RANK.super_admin ? true : ROLE_RANK[r] < ROLE_RANK.super_admin
  );

  async function handleSendResetEmail() {
    setPwSending(true);
    setPwMsg('');
    try {
      const res = await api.post(`/modelists/${modelist._id}/password-reset-email`);
      setPwMsg(res.data.message);
    } catch (err) {
      setPwMsg(err.response?.data?.message || 'No se pudo enviar el correo de restablecimiento.');
    } finally {
      setPwSending(false);
    }
  }

  async function handlePasswordReset(e) {
    e.preventDefault();
    setPwMsg('');
    const form = new FormData(e.currentTarget);
    const newPassword = form.get('newPassword');
    const confirm = form.get('confirmPassword');

    if (newPassword !== confirm) return setPwMsg('Las contraseñas no coinciden.');

    try {
      const formEl = e.currentTarget;
      const res = await api.patch(`/modelists/${modelist._id}/password`, { newPassword });
      setPwMsg(res.data.message);
      formEl.reset();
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
            <label>Fecha de nacimiento<input name="birthDate" type="date" defaultValue={toDateInput(modelist.birthDate)} /></label>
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
            <h3 style={{ marginBottom: '0.5rem' }}>Restablecer contraseña</h3>
            {pwMsg && <p className="notice">{pwMsg}</p>}
            {modelist.email ? (
              <button type="button" onClick={handleSendResetEmail} disabled={pwSending}>
                {pwSending ? 'Enviando…' : `Enviar correo de restablecimiento a ${modelist.email}`}
              </button>
            ) : (
              <p className="notice">Este modelista no tiene correo registrado — solo es posible asignar la contraseña manualmente.</p>
            )}
            <details style={{ marginTop: '0.75rem' }}>
              <summary style={{ cursor: 'pointer' }}>Asignar contraseña manualmente</summary>
              <form className="form" onSubmit={handlePasswordReset} style={{ marginTop: '0.75rem' }}>
                <PasswordInput label="Nueva contraseña" name="newPassword" minLength="8" required />
                <PasswordInput label="Confirmar contraseña" name="confirmPassword" minLength="8" required />
                <button>Asignar nueva contraseña</button>
              </form>
            </details>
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

function JudgeEditModal({ judge, disciplines, eventId, onSave, onClose }) {
  const [selected, setSelected] = useState((judge.eligibleDisciplines || []).map(String));
  const [msg, setMsg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api.post(`/events/${eventId}/judges`, {
        modelist: judge.modelist?._id || judge.modelist,
        eligibleDisciplines: selected,
      });
      onSave();
    } catch (err) {
      setMsg(err.response?.data?.message || 'No se pudo actualizar el juez.');
    }
  }

  return (
    <Modal title={`Disciplinas de ${judge.modelist?.name || 'juez'}`} onClose={onClose} width={480}>
      {msg && <p className="notice">{msg}</p>}
      <form className="form" onSubmit={handleSubmit}>
        <DisciplineChips disciplines={disciplines} selected={selected} onChange={setSelected} />
        {selected.length === 0 && (
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#991b1b' }}>
            Sin disciplinas seleccionadas el juez no será elegible para ninguna categoría.
          </p>
        )}
        <div className="actions">
          <button disabled={selected.length === 0}>Guardar disciplinas</button>
          <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  );
}

function EventEditModal({ event, onSaved, onArchived, onClose }) {
  const [msg, setMsg] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await api.patch(`/events/${event._id}`, { ...data, judgesCount: Number(data.judgesCount), preselectCount: Number(data.preselectCount) });
      onSaved(res.data);
    } catch (err) {
      setMsg(err.response?.data?.message || 'No se pudo actualizar el evento.');
    }
  }

  async function handleArchive() {
    try {
      await api.delete(`/events/${event._id}`);
      onArchived();
    } catch (err) {
      setConfirmArchive(false);
      setMsg(err.response?.data?.message || 'No se pudo archivar el evento.');
    }
  }

  return (
    <Modal title="Editar evento" onClose={onClose} width={540}>
      {msg && <p className="notice">{msg}</p>}
      <form className="form" onSubmit={handleSubmit}>
        <EventFields initial={event} />
        <div className="actions" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="secondary" style={{ color: '#dc2626' }} onClick={() => setConfirmArchive(true)}>Archivar evento</button>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button>Guardar cambios</button>
            <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
          </div>
        </div>
      </form>
      {confirmArchive && (
        <ConfirmModal
          title="Archivar evento"
          message={`¿Archivar "${event.name}"? El evento dejará de aparecer en los listados y se cerrarán su registro y jueceo. Las entradas, asignaciones y resultados se conservan.`}
          confirmLabel="Archivar evento"
          danger
          onConfirm={handleArchive}
          onClose={() => setConfirmArchive(false)}
        />
      )}
    </Modal>
  );
}

function SpecialAwardModal({ award, eventId, disciplines, categories, onSaved, onClose }) {
  const [msg, setMsg] = useState('');

  const catsByDisc = useMemo(() => {
    const map = new Map((disciplines || []).map((d) => [String(d._id), []]));
    (categories || []).forEach((c) => {
      const key = String(c.discipline || '');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(c);
    });
    return map;
  }, [disciplines, categories]);

  const [selDiscs, setSelDiscs] = useState((award?.disciplines || []).map(String));
  const [selCats, setSelCats] = useState(() => {
    const s = new Set((award?.categories || []).map(String));
    (award?.disciplines || []).forEach((d) =>
      (catsByDisc.get(String(d)) || []).forEach((c) => s.add(String(c._id)))
    );
    return [...s];
  });

  const looseCats = useMemo(
    () => (categories || []).filter((c) => !(disciplines || []).some((d) => String(d._id) === String(c.discipline))),
    [categories, disciplines]
  );

  function toggleDisc(d) {
    const id = String(d._id);
    const catIds = (catsByDisc.get(id) || []).map((c) => String(c._id));
    if (catIds.length === 0) {
      setSelDiscs(selDiscs.includes(id) ? selDiscs.filter((x) => x !== id) : [...selDiscs, id]);
      return;
    }
    const allChecked = catIds.every((x) => selCats.includes(x));
    setSelCats(allChecked ? selCats.filter((x) => !catIds.includes(x)) : [...new Set([...selCats, ...catIds])]);
  }

  function toggleCat(c) {
    const id = String(c._id);
    setSelCats(selCats.includes(id) ? selCats.filter((x) => x !== id) : [...selCats, id]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const disciplinesPayload = (disciplines || [])
      .filter((d) => {
        const id = String(d._id);
        const catIds = (catsByDisc.get(id) || []).map((c) => String(c._id));
        return catIds.length === 0 ? selDiscs.includes(id) : catIds.every((x) => selCats.includes(x));
      })
      .map((d) => String(d._id));
    const payload = { name: data.name, sponsor: data.sponsor, disciplines: disciplinesPayload, categories: selCats };
    try {
      const res = award?._id
        ? await api.patch(`/events/${eventId}/special-awards/${award._id}`, payload)
        : await api.post(`/events/${eventId}/special-awards`, payload);
      onSaved(res.data);
    } catch (err) {
      setMsg(err.response?.data?.message || 'No se pudo guardar el premio.');
    }
  }

  return (
    <Modal title={award?._id ? 'Editar premio especial' : 'Nuevo premio especial'} onClose={onClose} width={560}>
      {msg && <p className="notice">{msg}</p>}
      <form className="form" onSubmit={handleSubmit}>
        <label>Nombre del premio<input name="name" defaultValue={award?.name || ''} required placeholder="Mejor modelo del evento" /></label>
        <label>Patrocinador / quién decide<input name="sponsor" defaultValue={award?.sponsor || ''} placeholder="Dueño del local, presidente del club…" /></label>
        <div>
          <p style={{ margin: '0 0 0.35rem', fontWeight: 600 }}>Alcance del premio</p>
          <p style={{ margin: '0 0 0.5rem', fontSize: '0.8rem', color: 'var(--muted)' }}>
            Sin selección = todos los modelos presentes del evento son candidatos. Marcar una disciplina incluye todas sus categorías; se pueden desmarcar categorías sueltas.
          </p>
          {(disciplines || []).length === 0 && looseCats.length === 0 ? (
            <p style={{ color: 'var(--muted)', margin: 0 }}>El evento aún no tiene disciplinas ni categorías — el premio aplicará a todo el evento.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {(disciplines || []).map((d) => {
                const discId = String(d._id);
                const cats = catsByDisc.get(discId) || [];
                const catIds = cats.map((c) => String(c._id));
                const nSel = catIds.filter((x) => selCats.includes(x)).length;
                const checked = catIds.length === 0 ? selDiscs.includes(discId) : nSel === catIds.length;
                const indeterminate = catIds.length > 0 && nSel > 0 && nSel < catIds.length;
                return (
                  <div key={discId}>
                    <label style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer',
                      background: checked ? 'var(--accent, #e0f2fe)' : 'var(--bg-subtle, #f1f5f9)',
                      border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.65rem',
                      fontWeight: checked || indeterminate ? 600 : 400,
                    }}>
                      <input
                        type="checkbox"
                        style={{ width: 'auto', margin: 0 }}
                        checked={checked}
                        ref={(el) => { if (el) el.indeterminate = indeterminate; }}
                        onChange={() => toggleDisc(d)}
                      />
                      {d.name}
                      {catIds.length > 0 && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--muted)', fontWeight: 400 }}>({nSel}/{catIds.length})</span>
                      )}
                    </label>
                    {cats.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', margin: '0.35rem 0 0 1.5rem' }}>
                        {cats.map((c) => {
                          const cid = String(c._id);
                          const on = selCats.includes(cid);
                          return (
                            <label key={cid} style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer',
                              background: on ? 'var(--accent, #e0f2fe)' : 'var(--bg-subtle, #f1f5f9)',
                              border: '1px solid var(--border)', borderRadius: 6, padding: '0.2rem 0.55rem',
                              fontSize: '0.85rem', fontWeight: on ? 600 : 400,
                            }}>
                              <input type="checkbox" style={{ width: 'auto', margin: 0 }} checked={on} onChange={() => toggleCat(c)} />
                              {c.name}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {looseCats.length > 0 && (
                <div>
                  <p style={{ margin: '0 0 0.3rem', fontSize: '0.85rem', fontWeight: 600 }}>Sin disciplina</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {looseCats.map((c) => {
                      const cid = String(c._id);
                      const on = selCats.includes(cid);
                      return (
                        <label key={cid} style={{
                          display: 'inline-flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer',
                          background: on ? 'var(--accent, #e0f2fe)' : 'var(--bg-subtle, #f1f5f9)',
                          border: '1px solid var(--border)', borderRadius: 6, padding: '0.2rem 0.55rem',
                          fontSize: '0.85rem', fontWeight: on ? 600 : 400,
                        }}>
                          <input type="checkbox" style={{ width: 'auto', margin: 0 }} checked={on} onChange={() => toggleCat(c)} />
                          {c.name}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="actions">
          <button>{award?._id ? 'Guardar cambios' : 'Crear premio'}</button>
          <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  );
}

function WinnerPickerModal({ award, eventId, onPicked, onClose }) {
  const [candidates, setCandidates] = useState(null);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get(`/events/${eventId}/special-awards/${award._id}/candidates?all=1`)
      .then((r) => setCandidates(r.data))
      .catch(() => setMsg('No se pudieron cargar los candidatos.'));
  }, [award._id, eventId]);

  const filtered = useMemo(() => {
    if (!candidates) return [];
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((e) =>
      [e.displayCode, e.title, e.modelist?.name, e.modelistCode, e.categoryName, e.scale, e.kitManufacturer]
        .some((v) => v && String(v).toLowerCase().includes(q))
    );
  }, [candidates, query]);

  async function pick(entryId) {
    try {
      const res = await api.post(`/events/${eventId}/special-awards/${award._id}/winner`, { entry: entryId });
      onPicked(res.data);
    } catch (err) {
      setMsg(err.response?.data?.message || 'No se pudo registrar el ganador.');
    }
  }

  return (
    <Modal title={`Ganador — ${award.name}`} onClose={onClose} width={640}>
      {msg && <p className="notice">{msg}</p>}
      {award.sponsor && (
        <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--muted)' }}>
          Decide: <strong>{award.sponsor}</strong>. Los candidatos aparecen ordenados por mérito (placement y votos del corte); los modelos fuera del alcance del premio van al final.
        </p>
      )}
      <input placeholder="Buscar por código, título, modelista, categoría…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ marginBottom: '0.75rem' }} />
      {award.winnerSnapshot && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fef9c3', border: '1px solid #fde047', borderRadius: 6, padding: '0.5rem 0.75rem', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: '0.9rem' }}>
            Ganador actual: <strong>{award.winnerSnapshot.checkInCode}</strong> — {award.winnerSnapshot.title}{award.winnerSnapshot.modelistName ? ` (${award.winnerSnapshot.modelistName})` : ''}
          </span>
          <button type="button" className="secondary compact" style={{ marginLeft: 'auto' }} onClick={() => pick(null)}>Quitar ganador</button>
        </div>
      )}
      {!candidates ? (
        <p style={{ color: 'var(--muted)' }}>Cargando candidatos…</p>
      ) : filtered.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Sin modelos que coincidan.</p>
      ) : (
        <div style={{ maxHeight: '55vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {filtered.map((e) => (
            <button
              key={e._id}
              type="button"
              className="secondary"
              onClick={() => pick(e._id)}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.6rem', textAlign: 'left', padding: '0.5rem 0.75rem',
                opacity: e.inScope ? 1 : 0.55,
              }}
            >
              {(e.catRank ?? e.placement) != null && (
                <span style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac', borderRadius: 6, padding: '0.1rem 0.45rem', fontSize: '0.8rem', fontWeight: 700 }}>
                  #{e.catRank ?? e.placement}
                </span>
              )}
              <strong style={{ whiteSpace: 'nowrap' }}>{e.displayCode || e.checkInCode}</strong>
              {e.modelistCode && <code style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{e.modelistCode}</code>}
              <span style={{ flex: 1, minWidth: 0 }}>{e.title} <small style={{ color: 'var(--muted)' }}>{[e.scale, e.kitManufacturer].filter(Boolean).join(' · ')}</small></span>
              <small style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{e.categoryName}</small>
              {!e.inScope && <small style={{ color: '#854d0e', whiteSpace: 'nowrap' }}>fuera de alcance</small>}
              {e.weightedAverage != null && <small style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{e.weightedAverage.toFixed(2)} pts</small>}
              {e.preselectVotes > 0 && <small style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{e.preselectVotes} voto{e.preselectVotes !== 1 ? 's' : ''}</small>}
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function AdminPage() {
  const profile = getModelistProfile();
  const systemRole = profile?.systemRole;
  const actorRank = ROLE_RANK[systemRole] ?? -1;
  const canCreateEvents = actorRank >= ROLE_RANK.event_admin;

  const [events, setEvents] = useState([]);
  const [modelists, setModelists] = useState([]);
  const [eventId, setEventId] = useState('');
  const [entries, setEntries] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [judgingStatus, setJudgingStatus] = useState(null);
  const [resultsData, setResultsData] = useState(null);
  const [awardModal, setAwardModal] = useState(null);
  const [pickingAward, setPickingAward] = useState(null);
  const [eventDetail, setEventDetail] = useState(null);
  const [judgeRemovedWarning, setJudgeRemovedWarning] = useState(false);
  const [selectedDisciplines, setSelectedDisciplines] = useState([]);
  const [pickedJudges, setPickedJudges] = useState([]);
  const [editingJudge, setEditingJudge] = useState(null);
  const [catSearch, setCatSearch] = useState('');
  const [catPage, setCatPage] = useState(1);
  const CAT_PAGE_SIZE = 5;
  const [modelistQuery, setModelistQuery] = useState('');
  const [modelistPage, setModelistPage] = useState(1);
  const MODELIST_PAGE_SIZE = 10;
  const [editingDisc, setEditingDisc] = useState(null);
  const [weightsModal, setWeightsModal] = useState(null); // 'create' | 'edit'
  const [createWeights, setCreateWeights] = useState(null);
  const [catDirty, setCatDirty] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [toast, setToast] = useState('');
  const [editingModelist, setEditingModelist] = useState(null);
  const [creatingModelist, setCreatingModelist] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditFilters, setAuditFilters] = useState({ q: '', actor: '', role: '', method: '', type: '', from: '', to: '' });
  const [auditSearched, setAuditSearched] = useState(false);
  const [auditNextCursor, setAuditNextCursor] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [editingEvent, setEditingEvent] = useState(false);
  const selectedEvent = useMemo(() => events.find((event) => event._id === eventId), [events, eventId]);
  const disciplines = selectedEvent?.disciplines || [];
  const disciplinesById = useMemo(() => new Map((disciplines).map((d) => [d._id, d])), [disciplines]);
  const sortedCategories = useMemo(
    () => [...(selectedEvent?.categories || [])].sort((a, b) => (a.number ?? 9999) - (b.number ?? 9999)),
    [selectedEvent]
  );
  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return sortedCategories;
    return sortedCategories.filter((c) => c.name.toLowerCase().includes(q) || disciplinesById.get(c.discipline)?.name.toLowerCase().includes(q));
  }, [sortedCategories, catSearch, disciplinesById]);
  const judgesNeeded = selectedEvent?.judgesCount ?? 3;
  const catCoverage = useMemo(
    () => (selectedEvent?.categories || []).map((cat) => ({
      cat,
      present: entries.filter((e) => String(e.category) === String(cat._id) && e.checkedIn).length,
      assigned: assignments.filter((a) => String(a.category) === String(cat._id)).length,
    })),
    [selectedEvent, entries, assignments]
  );
  const understaffedCats = useMemo(
    () => catCoverage.filter((c) => c.present > 0 && c.assigned < judgesNeeded),
    [catCoverage, judgesNeeded]
  );
  const overstaffedCats = useMemo(
    () => catCoverage.filter((c) => c.present > 0 && c.assigned > judgesNeeded),
    [catCoverage, judgesNeeded]
  );
  const overstaffedIds = useMemo(() => new Set(overstaffedCats.map((c) => String(c.cat._id))), [overstaffedCats]);
  function applyEventUpdate(updatedEvent) {
    setEventDetail(updatedEvent);
    setEvents((prev) => prev.map((e) => (e._id === updatedEvent._id ? { ...e, ...updatedEvent } : e)));
  }

  function awardScopeLabel(award) {
    const d = award.disciplines?.length || 0;
    const c = award.categories?.length || 0;
    if (!d && !c) return 'Todo el evento';
    return [
      d ? `${d} disciplina${d !== 1 ? 's' : ''}` : '',
      c ? `${c} categoría${c !== 1 ? 's' : ''}` : '',
    ].filter(Boolean).join(' · ');
  }

  const catTotalPages = Math.max(1, Math.ceil(filteredCategories.length / CAT_PAGE_SIZE));
  const pagedCategories = useMemo(() => filteredCategories.slice((catPage - 1) * CAT_PAGE_SIZE, catPage * CAT_PAGE_SIZE), [filteredCategories, catPage]);
  const filteredModelists = useMemo(() => {
    const q = modelistQuery.trim().toLowerCase();
    if (!q) return modelists;
    return modelists.filter((m) =>
      [m.name, m.email, m.phone, m.country].some((v) => v && v.toLowerCase().includes(q))
    );
  }, [modelists, modelistQuery]);
  const modelistTotalPages = Math.max(1, Math.ceil(filteredModelists.length / MODELIST_PAGE_SIZE));
  const pagedModelists = useMemo(() => filteredModelists.slice((modelistPage - 1) * MODELIST_PAGE_SIZE, modelistPage * MODELIST_PAGE_SIZE), [filteredModelists, modelistPage]);

  async function load() {
    const [eventResponse, modelistResponse] = await Promise.all([
      api.get('/events'),
      api.get('/modelists'),
    ]);
    setEvents(eventResponse.data);
    setModelists(modelistResponse.data);
    setEventId((current) => {
      const id = current || eventResponse.data[0]?._id || '';
      if (id) api.get(`/events/${id}/full`).then((r) => setEventDetail(r.data));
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
    setResultsData(null);
    api.get(`/events/${eventId}/entries`).then((response) => setEntries(response.data));
    api.get(`/events/${eventId}/assignments`).then((response) => setAssignments(response.data));
    api.get(`/events/${eventId}/judging-status`).then((response) => setJudgingStatus(response.data)).catch(() => setJudgingStatus(null));
    api.get(`/events/${eventId}/full`).then((response) => setEventDetail(response.data));
    api.get(`/events/${eventId}/results`).then((response) => setResultsData(response.data)).catch(() => setResultsData(null));
  }, [eventId]);

  async function createDiscipline(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    try {
      const rest = Object.fromEntries(new FormData(formElement));
      await api.post(`/events/${eventId}/disciplines`, rest);
      formElement.reset();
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
    try {
      const raw = Object.fromEntries(new FormData(formElement));
      const { allowedScales: rawScales, ...rest } = raw;
      const scoringWeights = createWeights || undefined;
      const allowedScales = String(rawScales || '').split(',').map((s) => s.trim()).filter(Boolean);
      await api.post(`/events/${eventId}/categories`, { ...rest, allowedScales, ...(scoringWeights ? { scoringWeights } : {}) });
      setCatDirty(false);
      load();
    } catch (err) {
      setToast(err.response?.data?.message || 'No se pudo agregar la categoría.');
    }
  }

  async function removeJudge(judgeId, modelistId) {
    const hadAssignments = assignments.some((a) => String(a.judge?._id) === String(modelistId));
    await api.delete(`/events/${eventId}/judges/${judgeId}`);
    setJudgeRemovedWarning(hadAssignments);
    api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
    api.get(`/events/${eventId}/assignments`).then((r) => setAssignments(r.data));
  }

  async function addJudge(event) {
    event.preventDefault();
    if (pickedJudges.length === 0 || selectedDisciplines.length === 0) return;
    try {
      const pins = [];
      const failed = [];
      for (const m of pickedJudges) {
        try {
          const res = await api.post(`/events/${eventId}/judges`, {
            modelist: m._id,
            eligibleDisciplines: selectedDisciplines,
          });
          pins.push(`${m.name}: ${res.data.pin}`);
        } catch {
          failed.push(m.name);
        }
      }
      setToast(pins.length === 1
        ? `${pickedJudges[0].name} agregado. NIP: ${pins[0].split(': ')[1]}`
        : `${pins.length} juez(es) agregados. NIPs: ${pins.join(' · ')}${failed.length ? ` — Fallaron: ${failed.join(', ')}` : ''}`);
      setPickedJudges([]);
      setSelectedDisciplines([]);
      api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
      load();
    } catch (err) {
      setToast(err.response?.data?.message || 'No se pudo agregar el juez.');
    }
  }


  async function assignJudges() {
    await api.post(`/events/${eventId}/assign-judges`);
    const response = await api.get(`/events/${eventId}/assignments`);
    setAssignments(response.data);
  }

  async function searchAudit(before) {
    setAuditLoading(true);
    try {
      const params = Object.fromEntries(
        Object.entries({ ...auditFilters, before }).filter(([, v]) => v)
      );
      const response = await api.get('/audit', { params });
      setAuditLogs((prev) => before ? [...prev, ...response.data.logs] : response.data.logs);
      setAuditNextCursor(response.data.nextCursor);
      setAuditSearched(true);
    } catch { /* ignore if not authorized */ }
    finally { setAuditLoading(false); }
  }

  function handleModelistSaved(updated) {
    setModelists((prev) => prev.map((m) => m._id === updated._id ? updated : m));
    setEditingModelist(null);
    setToast(`Modelista "${updated.name}" actualizado correctamente.`);
    if (auditSearched) searchAudit();
  }

  return (
    <Shell>
      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      <h1>Panel de administración</h1>

      {canCreateEvents && (
        <CollapsibleSection title="Crear evento">
          <form className="form" onSubmit={createEvent}>
            <EventFields />
            <button>Crear evento</button>
          </form>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Administrar evento" defaultOpen={true}>
        {events.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No hay eventos.</p>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
              <label style={{ flex: 1, minWidth: 220, margin: 0 }}>
                Evento
                <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                  {events.map((event) => (
                    <option key={event._id} value={event._id}>
                      {event.name} — {eventDateLabel(event)}
                    </option>
                  ))}
                </select>
              </label>
              {selectedEvent && (
                <>
                  <span className="badge" style={{ marginTop: '1.4rem', background: selectedEvent.registrationOpen !== false ? '#dcfce7' : '#fee2e2', color: selectedEvent.registrationOpen !== false ? '#166534' : '#991b1b' }}>
                    {selectedEvent.registrationOpen !== false ? 'Registro abierto' : 'Registro cerrado'}
                  </span>
                  {selectedEvent.resultsGenerated && (
                    <span className="badge" style={{ marginTop: '1.4rem', background: '#e0e7ff', color: '#3730a3', border: '1px solid #a5b4fc' }}>
                      Evento cerrado — resultados generados
                    </span>
                  )}
                  <button
                    type="button"
                    className="secondary compact"
                    style={{ marginTop: '1.4rem' }}
                    disabled={selectedEvent.resultsGenerated}
                    onClick={() => {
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
                            await api.patch(`/events/${eventId}/registration`, { registrationOpen: !closing });
                            setToast(closing ? 'Registro cerrado. El acceso de jueces está habilitado.' : 'Registro reabierto. El acceso de jueces se deshabilitó.');
                            load();
                          } catch (err) { setToast(err.response?.data?.message || 'No se pudo actualizar el registro.'); }
                        },
                      });
                    }}
                  >
                    {selectedEvent.registrationOpen !== false ? 'Cerrar registro' : 'Reabrir registro'}
                  </button>
                  {actorRank >= ROLE_RANK.super_admin && (
                    <button type="button" className="secondary compact" style={{ marginTop: '1.4rem' }} disabled={selectedEvent.resultsGenerated} onClick={() => setEditingEvent(true)}>
                      Editar evento
                    </button>
                  )}
                  <Link to={`/check-in/${selectedEvent._id}`} className="badge" style={{ marginTop: '1.4rem' }}>
                    Ver entradas registradas
                  </Link>
                </>
              )}
            </div>

            <CollapsibleSection title="Disciplinas" defaultOpen={false} locked={!!selectedEvent?.resultsGenerated}>
              {disciplines.length > 0 && (
                <table className="table" style={{ marginBottom: '1.25rem' }}>
                  <thead><tr><th>Nombre</th><th>Descripción</th><th></th></tr></thead>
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
                          <td style={{ whiteSpace: 'nowrap', display: 'flex', gap: '0.4rem' }}>
                            {isEditing ? (
                              <>
                                <SaveButton onClick={async () => {
                                  try {
                                    await api.patch(`/events/${eventId}/disciplines/${d._id}`, { name: editingDisc.name, description: editingDisc.description });
                                    setEditingDisc(null);
                                    load();
                                    api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
                                  } catch (err) { setToast(err.response?.data?.message || 'Error al guardar.'); }
                                }} />
                                <CancelButton onClick={() => setEditingDisc(null)} />
                              </>
                            ) : (
                              <>
                                <EditEntryButton onClick={() => { setEditingDisc({ _id: d._id, name: d.name, description: d.description || '' }); }} />
                                <RemoveButton title="Eliminar" onClick={() => {
                                  const affectedCats = (selectedEvent?.categories || []).filter((c) => c.discipline === d._id).length;
                                  setPendingConfirm({
                                    title: 'Eliminar disciplina',
                                    message: affectedCats > 0
                                      ? `¿Eliminar la disciplina "${d.name}"? Se eliminarán también ${affectedCats} categoría(s) asociada(s) y todas sus asignaciones, preselecciones y calificaciones.`
                                      : `¿Eliminar la disciplina "${d.name}"?`,
                                    confirmLabel: 'Eliminar',
                                    danger: true,
                                    onConfirm: async () => {
                                      try {
                                        const res = await api.delete(`/events/${eventId}/disciplines/${d._id}`);
                                        setToast(res.data.removedCategories > 0 ? `Disciplina eliminada junto con ${res.data.removedCategories} categoría(s) asociada(s).` : 'Disciplina eliminada.');
                                        load();
                                        api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
                                      } catch (err) { setToast(err.response?.data?.message || 'No se pudo eliminar la disciplina.'); }
                                    },
                                  });
                                }} />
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
                <button>Agregar disciplina</button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Categorías" defaultOpen={false} locked={!!selectedEvent?.resultsGenerated}>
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
                    <thead><tr><th>N°</th><th>Nombre</th><th>Disciplina</th><th>Escalas</th><th>Descripción</th><th></th></tr></thead>
                    <tbody>
                      {pagedCategories.length === 0
                        ? <tr><td colSpan={6} style={{ color: 'var(--muted)', textAlign: 'center' }}>Sin resultados.</td></tr>
                        : pagedCategories.map((c) => {
                          const isEditing = editingCat?._id === c._id;
                          return (
                            <tr key={c._id}>
                              <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{c.number ?? '—'}</td>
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
                                ? <input value={editingCat.allowedScales} onChange={(e) => setEditingCat({ ...editingCat, allowedScales: e.target.value })} placeholder="1:48, 1:72 — vacío = libre" style={{ width: '100%' }} />
                                : <span style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{c.allowedScales?.length ? c.allowedScales.join(', ') : 'Libre'}</span>}
                              </td>
                              <td>{isEditing
                                ? <input value={editingCat.description} onChange={(e) => setEditingCat({ ...editingCat, description: e.target.value })} style={{ width: '100%' }} />
                                : <span style={{ color: 'var(--muted)' }}>{c.description || '—'}</span>}
                              </td>
                              <td style={{ whiteSpace: 'nowrap', display: 'flex', gap: '0.4rem' }}>
                                {isEditing ? (
                                  <>
                                    <SaveButton onClick={async () => {
                                      try {
                                        await api.patch(`/events/${eventId}/categories/${c._id}`, { name: editingCat.name, description: editingCat.description, discipline: editingCat.discipline, allowedScales: String(editingCat.allowedScales || '').split(',').map((s) => s.trim()).filter(Boolean), scoringWeights: editingCat.scoringWeights });
                                        setEditingCat(null);
                                        load();
                                        api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
                                      } catch (err) { setToast(err.response?.data?.message || 'Error al guardar.'); }
                                    }} />
                                    <CancelButton onClick={() => setEditingCat(null)} />
                                    <button type="button" className="secondary compact" style={{ fontSize: '0.75rem' }} title="Pesos de calificación" onClick={() => setWeightsModal('edit')}>
                                      ⚖ Pesos
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <EditEntryButton onClick={() => { setEditingCat({ _id: c._id, name: c.name, description: c.description || '', discipline: c.discipline, allowedScales: (c.allowedScales || []).join(', '), scoringWeights: { basicConstruction: c.scoringWeights?.basicConstruction ?? 1, painting: c.scoringWeights?.painting ?? 1, detailing: c.scoringWeights?.detailing ?? 1, presentation: c.scoringWeights?.presentation ?? 1 } }); }} />
                                    <RemoveButton title="Eliminar" onClick={() => setPendingConfirm({
                                      title: 'Eliminar categoría',
                                      message: `¿Eliminar la categoría "${c.name}"? Se eliminarán también sus asignaciones de jueces, preselecciones y calificaciones.`,
                                      confirmLabel: 'Eliminar',
                                      danger: true,
                                      onConfirm: async () => {
                                        try {
                                          await api.delete(`/events/${eventId}/categories/${c._id}`);
                                          setToast(`Categoría "${c.name}" eliminada.`);
                                          load();
                                          api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
                                        } catch (err) { setToast(err.response?.data?.message || 'No se pudo eliminar la categoría.'); }
                                      },
                                    })} />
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
              <form className="form" onSubmit={addCategory} onChange={() => setCatDirty(true)}>
                <label>Nombre<input name="name" required /></label>
                <label>
                  Disciplina
                  <select name="discipline" required>
                    {disciplines.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                  </select>
                </label>
                <label>Descripción<textarea name="description" /></label>
                <label>
                  Escalas permitidas
                  <input name="allowedScales" placeholder="1:48, 1:72" />
                  <small style={{ color: 'var(--muted)', fontWeight: 400 }}>Separadas por coma. Una sola = escala fija, varias = lista cerrada, vacío = escala libre.</small>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button type="button" className="secondary compact" style={{ fontSize: '0.8rem' }} title="Pesos de calificación" onClick={() => setWeightsModal('create')}>
                    ⚖ Pesos de calificación
                  </button>
                  <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                    {createWeights
                      ? SCORE_CRITERIA.map((cr) => `${cr.label.split(' ')[0]} ${Math.round((createWeights[cr.key] / SCORE_CRITERIA.reduce((s, x) => s + createWeights[x.key], 0)) * 100)}%`).join(' · ')
                      : 'Uniforme (25% cada criterio)'}
                  </span>
                </div>
                <button disabled={!catDirty} title={!catDirty ? 'Modifica algún campo para agregar otra categoría' : undefined}>Agregar categoría</button>
              </form>
            </CollapsibleSection>

            <CollapsibleSection title="Premios especiales" defaultOpen={false} locked={!!selectedEvent?.resultsGenerated}>
              <div className="actions" style={{ marginBottom: '1rem' }}>
                <button type="button" onClick={() => setAwardModal({})}>+ Nuevo premio especial</button>
              </div>
              {(selectedEvent?.specialAwards || []).length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>Sin premios especiales configurados para este evento.</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr><th>Premio</th><th>Decide</th><th>Alcance</th><th>Ganador</th><th></th></tr>
                  </thead>
                  <tbody>
                    {selectedEvent.specialAwards.map((a) => (
                      <tr key={a._id}>
                        <td><strong>{a.name}</strong></td>
                        <td>{a.sponsor || '—'}</td>
                        <td>{awardScopeLabel(a)}</td>
                        <td>
                          {a.winnerSnapshot ? (
                            <span><strong>{a.winnerSnapshot.checkInCode}</strong> — {a.winnerSnapshot.title}</span>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>Pendiente</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'flex', gap: '0.4rem' }}>
                            <PickWinnerButton onClick={() => setPickingAward(a)} title={a.winnerSnapshot ? 'Cambiar ganador' : 'Elegir ganador'} />
                            <EditEntryButton onClick={() => setAwardModal(a)} />
                            <RemoveButton title="Eliminar premio" onClick={() => setPendingConfirm({
                              title: 'Eliminar premio especial',
                              message: `¿Eliminar el premio "${a.name}"?${a.winnerSnapshot ? ' Se perderá el registro de su ganador.' : ''}`,
                              confirmLabel: 'Eliminar',
                              danger: true,
                              onConfirm: async () => {
                                try {
                                  const res = await api.delete(`/events/${eventId}/special-awards/${a._id}`);
                                  applyEventUpdate(res.data);
                                  setToast(`Premio "${a.name}" eliminado.`);
                                } catch (err) {
                                  setToast(err.response?.data?.message || 'No se pudo eliminar el premio.');
                                }
                              },
                            })} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Administración de jueces" defaultOpen={false} locked={!!selectedEvent?.resultsGenerated}>
              {judgeRemovedWarning && (
                <p style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: 6, padding: '0.6rem 1rem', marginBottom: '0.75rem', fontWeight: 600 }}>
                  ⚠️ El juez eliminado tenía categorías asignadas. Las asignaciones de jueces han quedado incompletas — es necesario <strong>asignar nuevamente</strong>.
                  <button type="button" className="secondary compact" style={{ marginLeft: '0.75rem' }} onClick={() => setJudgeRemovedWarning(false)}>✕</button>
                </p>
              )}

              <form className="form" onSubmit={addJudge} style={{ marginBottom: '1.25rem' }}>
                <div>
                  <span style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>Agregar jueces</span>
                  <ModelistPicker
                    modelists={modelists}
                    multi
                    value={pickedJudges}
                    onChange={setPickedJudges}
                    excludeIds={(eventDetail?.judges || []).map((j) => j.modelist?._id || j.modelist)}
                    placeholder="Buscar por nombre, correo o teléfono…"
                  />
                </div>
                <div>
                  <span style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>Disciplinas elegibles</span>
                  <DisciplineChips disciplines={disciplines} selected={selectedDisciplines} onChange={setSelectedDisciplines} />
                </div>
                <button disabled={pickedJudges.length === 0 || selectedDisciplines.length === 0}>
                  {pickedJudges.length > 1 ? `Agregar ${pickedJudges.length} jueces` : 'Agregar juez'}
                </button>
              </form>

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
                        <td>{(j.eligibleDisciplines || []).map((id) => (eventDetail?.disciplines || []).find((d) => d._id === id)?.name).filter(Boolean).join(', ') || <span style={{ color: '#991b1b' }}>Ninguna</span>}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'flex', gap: '0.4rem' }}>
                            <EditEntryButton title="Editar disciplinas" onClick={() => setEditingJudge(j)} />
                            <RemoveButton title="Quitar juez" onClick={() => removeJudge(j._id, j.modelist?._id)} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Asignaciones de jueces" defaultOpen={false} locked={!!selectedEvent?.resultsGenerated}>
              {understaffedCats.length > 0 ? (
                <div style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047', borderRadius: 6, padding: '0.6rem 1rem', marginBottom: '1rem' }}>
                  <strong>⚠️ {understaffedCats.length} categoría(s) con modelos presentes sin cobertura completa de jueces:</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.5rem' }}>
                    {understaffedCats.map(({ cat, assigned, present }) => (
                      <span key={cat._id} style={{ background: '#fff', border: '1px solid #fde047', borderRadius: 6, padding: '0.2rem 0.6rem', fontSize: '0.85rem' }}>
                        {cat.number ? `${cat.number} · ` : ''}{cat.name} — <strong>{assigned}/{judgesNeeded}</strong> juez{judgesNeeded !== 1 ? 'es' : ''} ({present} modelo{present !== 1 ? 's' : ''})
                      </span>
                    ))}
                  </div>
                </div>
              ) : catCoverage.some((c) => c.present > 0) ? (
                <p style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac', borderRadius: 6, padding: '0.6rem 1rem', marginBottom: '1rem', fontWeight: 600 }}>
                  ✓ Todas las categorías con modelos presentes tienen su cobertura de jueces completa.
                </p>
              ) : null}
              {overstaffedCats.length > 0 && (
                <div style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047', borderRadius: 6, padding: '0.6rem 1rem', marginBottom: '1rem' }}>
                  <strong>⚠️ {overstaffedCats.length} categoría(s) con más jueces de los configurados ({judgesNeeded} por categoría):</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.5rem' }}>
                    {overstaffedCats.map(({ cat, assigned }) => (
                      <span key={cat._id} style={{ background: '#fff', border: '1px solid #fbbf24', borderRadius: 6, padding: '0.2rem 0.6rem', fontSize: '0.85rem' }}>
                        {cat.number ? `${cat.number} · ` : ''}{cat.name} — <strong>{assigned}/{judgesNeeded}</strong> jueces
                      </span>
                    ))}
                  </div>
                  <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem' }}>
                    La sobre-asignación es válida, pero la preselección esperará a que <strong>todos</strong> los jueces asignados envíen su selección. Si fue un error, des-asigna al juez extra.
                  </p>
                </div>
              )}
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
                    const conflictCatIds = new Set(
                      entries
                        .filter((e) => String(e.modelist?._id || e.modelist) === String(judgeId))
                        .map((e) => String(e.category))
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
                              const conflicted = conflictCatIds.has(String(cat._id));
                              const over = overstaffedIds.has(String(cat._id));
                              const presentCount = entries.filter((e) => String(e.category) === String(cat._id) && e.checkedIn).length;
                              return (
                                <button
                                  key={cat._id}
                                  type="button"
                                  disabled={conflicted && !assigned}
                                  title={conflicted
                                    ? 'No se puede asignar: el juez tiene un modelo inscrito en esta categoría.'
                                    : over
                                      ? `Sobre-asignada: la categoría ya tiene más de ${judgesNeeded} juez${judgesNeeded !== 1 ? 'es' : ''} asignado(s).`
                                      : undefined}
                                  onClick={async () => {
                                    if (conflicted && !assigned) return;
                                    if (assigned) {
                                      await api.delete(`/events/${eventId}/assignments/${existing._id}`);
                                    } else {
                                      await api.post(`/events/${eventId}/assignments`, { judge: judgeId, category: cat._id });
                                    }
                                    const r = await api.get(`/events/${eventId}/assignments`);
                                    setAssignments(r.data);
                                  }}
                                  style={{
                                    padding: '0.3rem 0.65rem', borderRadius: 6, fontSize: '0.85rem',
                                    cursor: conflicted ? 'not-allowed' : 'pointer',
                                    background: conflicted ? 'transparent' : assigned ? (over ? '#f59e0b' : 'var(--accent, #0ea5e9)') : over ? '#fef9c3' : 'var(--bg-subtle, #f1f5f9)',
                                    color: conflicted ? 'var(--muted)' : assigned ? '#fff' : over ? '#854d0e' : 'inherit',
                                    border: `1px ${conflicted ? 'dashed' : 'solid'} ${over ? '#f59e0b' : assigned && !conflicted ? 'var(--accent, #0ea5e9)' : 'var(--border)'}`,
                                    fontWeight: assigned ? 600 : 400,
                                    opacity: conflicted ? 0.6 : 1,
                                    transition: 'all 0.15s',
                                  }}
                                >
                                  {cat.number ? `${cat.number} · ` : ''}{cat.name}{disc ? ` · ${disc.name}` : ''} ({presentCount})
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

            <CollapsibleSection title="Estado del jueceo" defaultOpen={false}>
              <div className="actions" style={{ marginBottom: '1rem' }}>
                <button type="button" className="secondary compact" onClick={() => api.get(`/events/${eventId}/judging-status`).then((r) => setJudgingStatus(r.data))}>Actualizar estado</button>
                {!selectedEvent?.resultsGenerated && (
                  <button type="button" className="secondary compact" onClick={() => openPdf(`/events/${eventId}/results.pdf`, setToast)}>
                    Imprimir resultados actuales
                  </button>
                )}
                {(() => {
                  if (selectedEvent?.resultsGenerated) {
                    return <span className="badge" style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }}>✓ Resultados generados — evento cerrado</span>;
                  }
                  const allJudgingClosed = !!judgingStatus && judgingStatus.categories.every((row) => row.present === 0 || (row.judges.length > 0 && row.judges.every((j) => j.finalized)));
                  const awardsPending = (selectedEvent?.specialAwards || []).filter((a) => !a.winnerSnapshot?.checkInCode);
                  const ready = allJudgingClosed && awardsPending.length === 0;
                  const reason = !judgingStatus
                    ? 'Cargando estado del jueceo…'
                    : !allJudgingClosed
                      ? 'Faltan jueces por cerrar sus calificaciones (o categorías sin jueces con modelos presentes)'
                      : awardsPending.length > 0
                        ? `Premios sin ganador: ${awardsPending.map((a) => a.name).join(', ')}`
                        : 'Cierra el evento y genera los resultados — acción irreversible';
                  return (
                    <button
                      type="button"
                      className={ready ? '' : 'secondary compact'}
                      disabled={!ready}
                      title={reason}
                      onClick={() => setPendingConfirm({
                        title: 'Finalizar evento',
                        message: '¿Finalizar el evento y generar los resultados? ESTA ACCIÓN ES IRREVERSIBLE: las calificaciones, la asignación de jueces y los premios especiales ya no podrán modificarse.',
                        confirmLabel: 'Finalizar evento',
                        danger: true,
                        onConfirm: async () => {
                          try {
                            const res = await api.post(`/events/${eventId}/generate-results`);
                            applyEventUpdate(res.data);
                            const r = await api.get(`/events/${eventId}/results`);
                            setResultsData(r.data);
                            setToast('Evento finalizado. Los resultados quedaron cerrados.');
                          } catch (err) {
                            setToast(err.response?.data?.message || 'No se pudo finalizar el evento.');
                          }
                        },
                      })}
                    >
                      Finalizar evento
                    </button>
                  );
                })()}
              </div>
              {!judgingStatus ? (
                <p style={{ color: 'var(--muted)' }}>Cargando…</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr><th>Categoría</th><th>Presentes</th><th>Estado</th><th>Jueces</th><th></th></tr>
                  </thead>
                  <tbody>
                    {judgingStatus.categories.map((row) => {
                      const STATUS_META = {
                        sin_modelos: { label: 'Sin modelos', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
                        sin_jueces: { label: 'Sin jueces', bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' },
                        preseleccion: { label: 'Preselección', bg: '#dbeafe', color: '#1e40af', border: '#93c5fd' },
                        jueceo: { label: 'Jueceo en curso', bg: '#fef9c3', color: '#854d0e', border: '#fde047' },
                        terminada: { label: 'Terminada', bg: '#dcfce7', color: '#166534', border: '#86efac' },
                      };
                      const meta = STATUS_META[row.status];
                      return (
                        <tr key={row.category._id}>
                          <td>{row.category.number ? `${row.category.number} · ` : ''}{row.category.name}</td>
                          <td>{row.present}</td>
                          <td>
                            <span className="badge" style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}>
                              {meta.label}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                              {row.judges.length === 0 && <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>—</span>}
                              {row.judges.map((j) => {
                                const judgeDone = row.finalistCount > 0 && j.scored >= row.finalistCount;
                                const blocking = row.status === 'preseleccion' && !j.preselected;
                                return (
                                  <span
                                    key={j.judge?._id || j.judge}
                                    title={!judgingStatus.noCut && !row.skipCut ? `Corte: ${j.preselected ? 'enviado' : 'pendiente'} · Calificados: ${j.scored}/${row.finalistCount}` : `Calificados: ${j.scored}/${row.finalistCount}`}
                                    style={{
                                      fontSize: '0.85rem', borderRadius: 6, padding: '0.2rem 0.6rem',
                                      border: `1px solid ${blocking ? '#fca5a5' : judgeDone ? '#86efac' : 'var(--border)'}`,
                                      background: blocking ? '#fee2e2' : judgeDone ? '#dcfce7' : '#fff',
                                      color: blocking ? '#991b1b' : judgeDone ? '#166534' : 'inherit',
                                    }}
                                  >
                                    {j.judge?.name || 'Juez'}
                                    {!judgingStatus.noCut && !row.skipCut && ` · corte ${j.preselected ? '✓' : 'pendiente'}`}
                                    {' '}· {j.scored}/{row.finalistCount}
                                    {j.finalized && ' · cerrado 🔒'}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {(() => {
                              const anyFinalized = row.judges.some((j) => j.finalized);
                              const allScored = row.judges.length > 0 && row.finalistCount > 0 && row.judges.every((j) => j.scored >= row.finalistCount);
                              const reopen = () => setPendingConfirm({
                                title: 'Reabrir calificaciones',
                                message: `¿Reabrir las calificaciones de "${row.category.name}"? Los jueces que las cerraron podrán volver a modificarlas.`,
                                confirmLabel: 'Reabrir',
                                onConfirm: async () => {
                                  await api.post(`/events/${eventId}/categories/${row.category._id}/scores-lock`, { action: 'reopen' });
                                  const r = await api.get(`/events/${eventId}/judging-status`);
                                  setJudgingStatus(r.data);
                                  setToast(`Calificaciones de "${row.category.name}" reabiertas.`);
                                },
                              });
                              const close = () => setPendingConfirm({
                                title: 'Cerrar calificaciones',
                                message: `¿Cerrar las calificaciones de "${row.category.name}"? Los jueces ya no podrán modificarlas.`,
                                confirmLabel: 'Cerrar',
                                onConfirm: async () => {
                                  try {
                                    await api.post(`/events/${eventId}/categories/${row.category._id}/scores-lock`, { action: 'close' });
                                    const r = await api.get(`/events/${eventId}/judging-status`);
                                    setJudgingStatus(r.data);
                                    setToast(`Calificaciones de "${row.category.name}" cerradas.`);
                                  } catch (err) {
                                    setToast(err.response?.data?.message || 'No se pudieron cerrar las calificaciones.');
                                  }
                                },
                              });
                              if (selectedEvent?.resultsGenerated) return <LockButton disabled title="Evento cerrado — resultados generados" />;
                              if (anyFinalized) return <UnlockButton onClick={reopen} title="Reabrir calificaciones (algún juez las cerró)" />;
                              if (allScored) return <LockButton onClick={close} title="Cerrar calificaciones (todos los jueces terminaron)" />;
                              return <LockButton disabled title="Los jueces aún no terminan de calificar" />;
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CollapsibleSection>

            {selectedEvent?.resultsGenerated && (
              <CollapsibleSection title="Resultados del evento" defaultOpen={true}>
                {!resultsData ? (
                  <p style={{ color: 'var(--muted)' }}>Cargando resultados…</p>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0 0 1rem', flexWrap: 'wrap' }}>
                      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: 0 }}>
                        Generados el {resultsData.resultsGeneratedAt ? new Date(resultsData.resultsGeneratedAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                      </p>
                      <button type="button" className="secondary compact" onClick={() => openPdf(`/events/${eventId}/results.pdf`, setToast)}>
                        Descargar PDF
                      </button>
                    </div>
                    {resultsData.categories.map((cat) => (
                      <div key={cat.category._id} style={{ marginBottom: '1.25rem' }}>
                        <h3 style={{ margin: '0 0 0.4rem' }}>
                          {cat.category.number ? `${cat.category.number} · ` : ''}{cat.category.name}
                          <small style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: '0.5rem' }}>({cat.present} presentes)</small>
                        </h3>
                        {cat.placements.length === 0 && !(cat.disqualified || []).length ? (
                          <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.9rem' }}>Sin calificaciones.</p>
                        ) : (
                          <table className="table">
                            <thead><tr><th>Posición</th><th>Código</th><th>Modelo</th><th>Modelista</th><th>Puntaje</th></tr></thead>
                            <tbody>
                              {cat.placements.map((p) => (
                                <tr key={p.displayCode}>
                                  <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                                    {p.placement <= 3 ? ['🥇', '🥈', '🥉'][p.placement - 1] : ''} {p.placement}°
                                    {p.finalistByTie && <small style={{ color: '#854d0e', marginLeft: '0.3rem' }}>(empate)</small>}
                                  </td>
                                  <td><code>{p.displayCode}</code></td>
                                  <td>{p.title}</td>
                                  <td>{p.modelist}</td>
                                  <td>{p.weightedAverage != null ? p.weightedAverage.toFixed(2) : '—'}</td>
                                </tr>
                              ))}
                              {(cat.disqualified || []).map((d) => (
                                <tr key={`dq-${d.displayCode}`} style={{ color: '#991b1b' }}>
                                  <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>DQ</td>
                                  <td><code>{d.displayCode}</code></td>
                                  <td>{d.title} — Descalificado{d.reason && d.reason !== 'Descalificado' ? ` (${d.reason})` : ''}</td>
                                  <td>{d.modelist}</td>
                                  <td>—</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ))}
                    {resultsData.specialAwards.length > 0 && (
                      <div>
                        <h3 style={{ margin: '0 0 0.4rem' }}>Premios especiales</h3>
                        <table className="table">
                          <thead><tr><th>Premio</th><th>Decide</th><th>Ganador</th><th>Modelista</th></tr></thead>
                          <tbody>
                            {resultsData.specialAwards.map((a) => (
                              <tr key={a._id}>
                                <td><strong>{a.name}</strong></td>
                                <td>{a.sponsor || '—'}</td>
                                <td>{a.winner ? <><code>{a.winner.checkInCode}</code> — {a.winner.title}</> : '—'}</td>
                                <td>{a.winner?.modelistName || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </CollapsibleSection>
            )}

          </>
        )}
      </CollapsibleSection>

      <CollapsibleSection title="Gestión de modelistas" defaultOpen={false}>
        <div className="actions" style={{ marginBottom: '1rem', justifyContent: 'space-between' }}>
          <button type="button" onClick={() => setCreatingModelist(true)}>+ Nuevo modelista</button>
          <input
            placeholder="Buscar por nombre, correo, teléfono o país…"
            value={modelistQuery}
            onChange={(e) => { setModelistQuery(e.target.value); setModelistPage(1); }}
            style={{ maxWidth: 320 }}
          />
        </div>
        <table className="table">
          <thead>
            <tr><th>Nombre</th><th>Correo</th><th>Teléfono</th><th>País</th><th>Cumpleaños</th><th>Rol</th><th></th></tr>
          </thead>
          <tbody>
            {pagedModelists.length === 0 ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--muted)', padding: '1rem' }}>Sin modelistas que coincidan con la búsqueda.</td></tr>
            ) : pagedModelists.map((m) => {
              const targetRank = ROLE_RANK[m.systemRole] ?? 0;
              const canEdit = actorRank >= ROLE_RANK.admin && (actorRank >= ROLE_RANK.super_admin || targetRank < ROLE_RANK.super_admin);
              return (
                <tr key={m._id}>
                  <td>{m.name}</td>
                  <td>{m.email}</td>
                  <td>{m.phone || '—'}</td>
                  <td>{m.country || '—'}</td>
                  <td>{m.birthDate ? new Date(m.birthDate).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
                  <td><span className="badge">{ROLE_LABELS[m.systemRole] || m.systemRole}</span></td>
                  <td>
                    {canEdit && (
                      <EditEntryButton onClick={() => setEditingModelist(m)} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'flex-end', fontSize: '0.875rem' }}>
          <span style={{ color: 'var(--muted)', marginRight: 'auto' }}>{filteredModelists.length} modelista{filteredModelists.length === 1 ? '' : 's'}</span>
          <button type="button" className="secondary compact" disabled={modelistPage === 1} onClick={() => setModelistPage((p) => p - 1)}>‹ Anterior</button>
          <span>Página {modelistPage} de {modelistTotalPages}</span>
          <button type="button" className="secondary compact" disabled={modelistPage === modelistTotalPages} onClick={() => setModelistPage((p) => p + 1)}>Siguiente ›</button>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Auditoría" defaultOpen={false}>
        <form className="form" onSubmit={(e) => { e.preventDefault(); searchAudit(); }} style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <label>Texto
              <input value={auditFilters.q} onChange={(e) => setAuditFilters({ ...auditFilters, q: e.target.value })} placeholder="descripción, ruta, nombre…" />
            </label>
            <label>Actor (nombre o correo)
              <input value={auditFilters.actor} onChange={(e) => setAuditFilters({ ...auditFilters, actor: e.target.value })} />
            </label>
            <label>Rol
              <select value={auditFilters.role} onChange={(e) => setAuditFilters({ ...auditFilters, role: e.target.value })}>
                <option value="">Todos</option>
                <option value="super_admin">Super admin</option>
                <option value="admin">Admin</option>
                <option value="modelist">Modelista</option>
                <option value="judge">Juez</option>
                <option value="anon">Público/anónimo</option>
              </select>
            </label>
            <label>Método
              <select value={auditFilters.method} onChange={(e) => setAuditFilters({ ...auditFilters, method: e.target.value })}>
                <option value="">Todos</option>
                <option>POST</option><option>PATCH</option><option>PUT</option><option>DELETE</option>
              </select>
            </label>
            <label>Tipo
              <select value={auditFilters.type} onChange={(e) => setAuditFilters({ ...auditFilters, type: e.target.value })}>
                <option value="">Todos</option>
                <option value="change">Cambio detallado</option>
                <option value="request">Petición</option>
              </select>
            </label>
            <label>Desde
              <input type="date" value={auditFilters.from} onChange={(e) => setAuditFilters({ ...auditFilters, from: e.target.value })} />
            </label>
            <label>Hasta
              <input type="date" value={auditFilters.to} onChange={(e) => setAuditFilters({ ...auditFilters, to: e.target.value })} />
            </label>
          </div>
          <div className="actions" style={{ marginTop: '0.75rem' }}>
            <button type="submit" disabled={auditLoading}>{auditLoading ? 'Buscando…' : 'Buscar'}</button>
            <button type="button" className="secondary" onClick={() => { setAuditFilters({ q: '', actor: '', role: '', method: '', type: '', from: '', to: '' }); setAuditLogs([]); setAuditSearched(false); setAuditNextCursor(null); }}>Limpiar</button>
          </div>
        </form>
        {!auditSearched ? (
          <p style={{ color: 'var(--muted)' }}>Los registros se cargan solo cuando los buscas.</p>
        ) : auditLogs.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>Sin resultados para esos filtros.</p>
        ) : (
          <>
            <table className="table">
              <thead><tr><th>Fecha</th><th>Actor</th><th>Acción</th></tr></thead>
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
            {auditNextCursor && (
              <div className="actions" style={{ marginTop: '0.75rem' }}>
                <button type="button" className="secondary" onClick={() => searchAudit(auditNextCursor)} disabled={auditLoading}>
                  {auditLoading ? 'Cargando…' : 'Cargar más'}
                </button>
              </div>
            )}
          </>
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
      {editingJudge && (
        <JudgeEditModal
          judge={editingJudge}
          disciplines={disciplines}
          eventId={eventId}
          onClose={() => setEditingJudge(null)}
          onSave={() => {
            setEditingJudge(null);
            setToast(`Disciplinas de ${editingJudge.modelist?.name || 'juez'} actualizadas.`);
            api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
            load();
          }}
        />
      )}
      {editingEvent && selectedEvent && (
        <EventEditModal
          event={selectedEvent}
          onClose={() => setEditingEvent(false)}
          onSaved={(updated) => {
            setEditingEvent(false);
            setToast(`Evento "${updated.name}" actualizado.`);
            api.get(`/events/${eventId}/full`).then((r) => setEventDetail(r.data));
            load();
          }}
          onArchived={() => {
            setEditingEvent(false);
            setEventId('');
            setToast(`Evento "${selectedEvent.name}" archivado.`);
            load();
          }}
        />
      )}
      {weightsModal && (
        <ScoringWeightsModal
          initialWeights={weightsModal === 'edit' ? editingCat?.scoringWeights : createWeights}
          categories={selectedEvent?.categories || []}
          excludeId={weightsModal === 'edit' ? editingCat?._id : undefined}
          onClose={() => setWeightsModal(null)}
          onApply={(w) => {
            if (weightsModal === 'edit') setEditingCat((prev) => ({ ...prev, scoringWeights: w }));
            else { setCreateWeights(w); setCatDirty(true); }
            setWeightsModal(null);
          }}
        />
      )}
      {awardModal && (
        <SpecialAwardModal
          award={awardModal._id ? awardModal : null}
          eventId={eventId}
          disciplines={selectedEvent?.disciplines || []}
          categories={selectedEvent?.categories || []}
          onClose={() => setAwardModal(null)}
          onSaved={(ev) => {
            applyEventUpdate(ev);
            setAwardModal(null);
            setToast(`Premio especial ${awardModal._id ? 'actualizado' : 'creado'}.`);
          }}
        />
      )}
      {pickingAward && (
        <WinnerPickerModal
          award={pickingAward}
          eventId={eventId}
          onClose={() => setPickingAward(null)}
          onPicked={(ev) => {
            applyEventUpdate(ev);
            setPickingAward(null);
            setToast('Ganador registrado.');
          }}
        />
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
    </Shell>
  );
}
