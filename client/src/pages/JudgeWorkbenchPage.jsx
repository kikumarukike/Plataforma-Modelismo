import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { judgeApi } from '../api.js';
import { getJudgeProfile } from '../auth.js';
import { ConfirmModal } from '../components/Modal.jsx';
import { ScoreButtons } from '../components/ScoreButtons.jsx';
import { Shell } from '../main.jsx';

export function JudgeWorkbenchPage() {
  const [assignments, setAssignments] = useState([]);
  const [categoryId, setCategoryId] = useState('');
  const [entries, setEntries] = useState([]);
  const [finalists, setFinalists] = useState([]);
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState('');
  const [preselStatus, setPreselStatus] = useState(null);
  const [scoresMap, setScoresMap] = useState(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [confirmPreselect, setConfirmPreselect] = useState(false);
  const profile = getJudgeProfile() || {};

  useEffect(() => {
    if (!profile.id) return;
    judgeApi.get('/judge/assignments').then((response) => {
      setAssignments(response.data);
      setCategoryId(response.data[0]?.category || '');
    });
  }, []);

  useEffect(() => {
    if (!categoryId) return;
    setSelected([]);
    setMessage('');
    setPreselStatus(null);
    setFinalists([]);
    setScoresMap(null);
    judgeApi.get(`/judge/categories/${categoryId}/entries`).then((response) => setEntries(response.data));
    judgeApi.get(`/judge/categories/${categoryId}/scores`).then((response) => {
      setScoresMap(Object.fromEntries(response.data.map((s) => [String(s.entry), s])));
    });
    judgeApi.get(`/judge/categories/${categoryId}/preselection-status`).then((response) => {
      setPreselStatus(response.data);
      if (response.data.finalistsReady) {
        judgeApi.get(`/judge/categories/${categoryId}/finalists`).then((r) => setFinalists(r.data));
      }
    });
  }, [categoryId]);

  const maxSelectable = Math.min(preselStatus?.preselectCount ?? 5, entries.length);

  const SCORE_CRITERIA = [
    { key: 'basicConstruction', label: 'Construcción básica' },
    { key: 'painting', label: 'Pintura' },
    { key: 'detailing', label: 'Detallado' },
    { key: 'presentation', label: 'Presentación' },
  ];
  function toggle(entryId) {
    setSelected((current) => current.includes(entryId) ? current.filter((id) => id !== entryId) : current.length < maxSelectable ? [...current, entryId] : current);
  }

  async function submitPreSelection() {
    const assignment = assignments.find((item) => item.category === categoryId);
    try {
      const { data } = await judgeApi.post(`/events/${assignment.event}/categories/${categoryId}/preselect`, { entries: selected });
      const statusRes = await judgeApi.get(`/judge/categories/${categoryId}/preselection-status`);
      setPreselStatus(statusRes.data);
      if (data.allSubmitted) {
        const finalistsRes = await judgeApi.get(`/judge/categories/${categoryId}/finalists`);
        setFinalists(finalistsRes.data);
      }
      setMessage('');
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudo enviar la preselección.');
    }
  }

  async function submitScore(event, entryId) {
    event.preventDefault();
    const assignment = assignments.find((item) => item.category === categoryId);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const criteria = SCORE_CRITERIA.map((c) => Number(data[c.key]));
    if (criteria.some((v) => !Number.isInteger(v) || v < 1 || v > 5)) {
      return setMessage('Selecciona un valor del 1 al 5 en cada criterio antes de guardar.');
    }
    try {
      const res = await judgeApi.post(`/events/${assignment.event}/categories/${categoryId}/scores`, {
        judge: profile.id,
        entry: entryId,
        basicConstruction: Number(data.basicConstruction),
        painting: Number(data.painting),
        detailing: Number(data.detailing),
        presentation: Number(data.presentation),
        comment: data.comment || undefined,
      });
      setScoresMap((prev) => ({ ...(prev || {}), [String(entryId)]: res.data }));
      setMessage('Calificación guardada. Puedes modificarla y volver a guardar mientras no cierres tus calificaciones de esta categoría.');
    } catch (err) {
      if (err.response?.status === 403) {
        const statusRes = await judgeApi.get(`/judge/categories/${categoryId}/preselection-status`).catch(() => null);
        if (statusRes) setPreselStatus(statusRes.data);
      }
      setMessage(err.response?.data?.message || 'No se pudo guardar la calificación.');
    }
  }

  async function finalizeScores() {
    const assignment = assignments.find((item) => item.category === categoryId);
    try {
      await judgeApi.post(`/events/${assignment.event}/categories/${categoryId}/finalize-scores`);
      const statusRes = await judgeApi.get(`/judge/categories/${categoryId}/preselection-status`);
      setPreselStatus(statusRes.data);
      setMessage('Calificaciones cerradas. Ya no es posible modificarlas.');
    } catch (err) {
      setMessage(err.response?.data?.message || 'No se pudieron cerrar las calificaciones.');
    }
  }

  if (!profile.id) return <Navigate to="/judge-login" replace />;

  return (
    <Shell>
      <h1>Mesa de trabajo del juez</h1>
      <p className="notice">Estás juzgando de forma anónima. Las identidades de los participantes se ocultan para reducir sesgos.</p>
      {message && <p className="notice">{message}</p>}
      <section className="card">
        <label>Categoría asignada<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{assignments.map((assignment) => <option key={assignment._id} value={assignment.category}>{assignment.categoryDetails?.name || assignment.category}{assignment.categoryDetails?.disciplineDetails?.name ? ` (${assignment.categoryDetails.disciplineDetails.name})` : ''}</option>)}</select></label>
      </section>
      <section className="card" style={{ marginTop: '1rem' }}>
        <h2>Paso 1: selecciona {preselStatus?.preselectCount ?? 5} modelos</h2>

        {preselStatus?.noCut ? (
          <p style={{ color: 'var(--muted)' }}>
            Este evento no usa corte de preselección — se califican todos los modelos presentes. Continúa al paso 2.
          </p>
        ) : preselStatus?.skipCut ? (
          <p style={{ color: 'var(--muted)' }}>
            Esta categoría no necesita corte: hay {preselStatus.present} modelo{preselStatus.present === 1 ? '' : 's'} presente{preselStatus.present === 1 ? '' : 's'} y el cupo es de {preselStatus.preselectCount} — todos avanzan. Continúa al paso 2.
          </p>
        ) : preselStatus?.alreadySubmitted ? (
          <>
            <p style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac', borderRadius: 6, padding: '0.6rem 1rem', fontWeight: 600 }}>
              ✓ Ya enviaste tu preselección para esta categoría.
            </p>
            {preselStatus.pendingCount > 0 && (
              <p style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047', borderRadius: 6, padding: '0.6rem 1rem' }}>
                ⏳ Faltan <strong>{preselStatus.pendingCount}</strong> de {preselStatus.totalJudges} {preselStatus.totalJudges === 1 ? 'juez' : 'jueces'} por enviar su preselección.
              </p>
            )}
          </>
        ) : (
          <>
            <p>{selected.length}/{maxSelectable} seleccionados</p>
            <div className="grid">
              {entries.map((entry) => {
                const isSelected = selected.includes(entry._id);
                return (
                  <button
                    type="button"
                    key={entry._id}
                    className={`select-card${isSelected ? ' selected' : ''}`}
                    onClick={() => toggle(entry._id)}
                    aria-pressed={isSelected}
                  >
                    <span className="select-check" aria-hidden="true">{isSelected ? '✓' : ''}</span>
                    <strong>{entry.displayCode || entry.checkInCode}</strong>
                    <span className="select-title">{entry.title}</span>
                    <span className="select-meta">{[entry.scale, entry.kitManufacturer].filter(Boolean).join(' · ')}</span>
                  </button>
                );
              })}
            </div>
            <button disabled={selected.length !== maxSelectable} onClick={() => setConfirmPreselect(true)}>Enviar preselección</button>
          </>
        )}
      </section>
      <section className="card" style={{ marginTop: '1rem' }}>
        <h2>Paso 2: {preselStatus?.noCut || preselStatus?.skipCut ? 'califica los modelos' : 'califica finalistas'}</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0 0 0.75rem' }}>
          Escala 1–5: <strong>1–2</strong> con fallas notables · <strong>3</strong> aceptable · <strong>4</strong> bueno · <strong>5</strong> excepcional
        </p>
        {preselStatus?.scoresSubmitted ? (
          <p style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac', borderRadius: 6, padding: '0.6rem 1rem', fontWeight: 600 }}>
            ✓ Tus calificaciones de esta categoría están cerradas y ya no se pueden modificar.
          </p>
        ) : scoresMap && finalists.length > 0 && finalists.every((f) => scoresMap[f._id]) ? (
          <div className="actions" style={{ marginBottom: '0.75rem' }}>
            <button type="button" onClick={() => setConfirmFinalize(true)}>Cerrar mis calificaciones</button>
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Ya calificaste todos los modelos. Al cerrar, no podrás modificarlas.</span>
          </div>
        ) : null}
        {!preselStatus?.finalistsReady ? (
          <p style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047', borderRadius: 6, padding: '0.6rem 1rem' }}>
            ⏳ Esperando a que los demás jueces terminen su pre-selección ({preselStatus ? `${preselStatus.submittedCount}/${preselStatus.totalJudges} enviadas` : '…'}).
          </p>
        ) : finalists.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No hay finalistas registrados para esta categoría.</p>
        ) : !scoresMap ? (
          <p style={{ color: 'var(--muted)' }}>Cargando calificaciones…</p>
        ) : (
          <div className="grid">
            {finalists.map((entry) => {
              const saved = scoresMap[entry._id];
              const closed = preselStatus?.scoresSubmitted;
              return (
              <form key={entry._id} className="card form" onSubmit={(event) => submitScore(event, entry._id)}>
                <h3>{entry.displayCode || entry.checkInCode}: {entry.title}
                  {saved && (
                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 600, color: '#166534', background: '#dcfce7', border: '1px solid #86efac', borderRadius: 6, padding: '0.1rem 0.5rem', verticalAlign: 'middle' }}>
                      ✓ Calificado
                    </span>
                  )}
                </h3>
                {entry.finalistByTie && (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#854d0e', background: '#fef9c3', border: '1px solid #fde047', borderRadius: 6, padding: '0.25rem 0.5rem', display: 'inline-block' }}>
                    Entró por empate en el corte
                  </p>
                )}
                {entry.votes != null && <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: 0 }}>Votos de preselección: {entry.votes}</p>}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  {SCORE_CRITERIA.map((c) => (
                    <label key={c.key} style={{ margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      {c.label}
                      <ScoreButtons name={c.key} defaultValue={saved?.[c.key]} disabled={closed} />
                    </label>
                  ))}
                </div>
                <label><span>Comentario <small style={{ color: 'var(--muted)', fontWeight: 400 }}>(opcional)</small></span><textarea name="comment" rows={2} maxLength={500} defaultValue={saved?.comment} disabled={closed} /></label>
                {!closed && <button>Guardar calificación</button>}
              </form>
              );
            })}
          </div>
        )}
      </section>
      {confirmPreselect && (
        <ConfirmModal
          title="Enviar preselección"
          message={`¿Confirmas tu selección de ${selected.length} modelo(s) para el corte de esta categoría?`}
          confirmLabel="Enviar preselección"
          onClose={() => setConfirmPreselect(false)}
          onConfirm={async () => {
            setConfirmPreselect(false);
            await submitPreSelection();
          }}
        />
      )}
      {confirmFinalize && (
        <ConfirmModal
          title="Cerrar calificaciones"
          message="¿Cerrar tus calificaciones para esta categoría? Una vez cerradas no podrás modificarlas."
          confirmLabel="Cerrar calificaciones"
          onClose={() => setConfirmFinalize(false)}
          onConfirm={async () => {
            setConfirmFinalize(false);
            await finalizeScores();
          }}
        />
      )}
    </Shell>
  );
}
