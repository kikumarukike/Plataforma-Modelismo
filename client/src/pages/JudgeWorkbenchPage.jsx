import { useEffect, useState } from 'react';
import { judgeApi } from '../api.js';
import { getJudgeProfile } from '../auth.js';
import { Shell } from '../main.jsx';

export function JudgeWorkbenchPage() {
  const [assignments, setAssignments] = useState([]);
  const [categoryId, setCategoryId] = useState('');
  const [entries, setEntries] = useState([]);
  const [finalists, setFinalists] = useState([]);
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState('');
  const [preselStatus, setPreselStatus] = useState(null);
  const profile = getJudgeProfile() || {};

  useEffect(() => {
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
    judgeApi.get(`/judge/categories/${categoryId}/entries`).then((response) => setEntries(response.data));
    judgeApi.get(`/judge/categories/${categoryId}/preselection-status`).then((response) => {
      setPreselStatus(response.data);
      if (response.data.finalistsReady) {
        judgeApi.get(`/judge/categories/${categoryId}/finalists`).then((r) => setFinalists(r.data));
      }
    });
  }, [categoryId]);

  const maxSelectable = Math.min(5, entries.length);

  function toggle(entryId) {
    setSelected((current) => current.includes(entryId) ? current.filter((id) => id !== entryId) : current.length < maxSelectable ? [...current, entryId] : current);
  }

  async function submitPreSelection() {
    const assignment = assignments.find((item) => item.category === categoryId);
    const { data } = await judgeApi.post(`/events/${assignment.event}/categories/${categoryId}/preselect`, { entries: selected });
    const statusRes = await judgeApi.get(`/judge/categories/${categoryId}/preselection-status`);
    setPreselStatus(statusRes.data);
    if (data.allSubmitted) {
      const finalistsRes = await judgeApi.get(`/judge/categories/${categoryId}/finalists`);
      setFinalists(finalistsRes.data);
    }
    setMessage('');
  }

  async function submitScore(event, entryId) {
    event.preventDefault();
    const assignment = assignments.find((item) => item.category === categoryId);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    await judgeApi.post(`/events/${assignment.event}/categories/${categoryId}/scores`, {
      judge: profile.id,
      entry: entryId,
      basicConstruction: Number(data.basicConstruction),
      painting: Number(data.painting),
      detailing: Number(data.detailing),
      presentation: Number(data.presentation),
    });
    setMessage('Calificación guardada. Los puntos individuales de cada juez permanecen ocultos para otros jueces y modelistas.');
  }

  return (
    <Shell>
      <h1>Mesa de trabajo del juez</h1>
      <p className="notice">Estás juzgando de forma anónima. Las identidades de los participantes se ocultan para reducir sesgos.</p>
      {message && <p className="notice">{message}</p>}
      <section className="card">
        <label>Categoría asignada<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{assignments.map((assignment) => <option key={assignment._id} value={assignment.category}>{assignment.categoryDetails?.name || assignment.category}{assignment.categoryDetails?.disciplineDetails?.name ? ` (${assignment.categoryDetails.disciplineDetails.name})` : ''}</option>)}</select></label>
      </section>
      <section className="card" style={{ marginTop: '1rem' }}>
        <h2>Paso 1: selecciona 5 modelos</h2>

        {preselStatus?.alreadySubmitted ? (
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
              {entries.map((entry) => (
                <label key={entry._id} className="card">
                  <input type="checkbox" checked={selected.includes(entry._id)} onChange={() => toggle(entry._id)} />
                  <strong>{entry.checkInCode}</strong>{entry.title}<span>{entry.scale} {entry.kitManufacturer}</span>
                </label>
              ))}
            </div>
            <button disabled={selected.length !== maxSelectable} onClick={submitPreSelection}>Enviar preselección</button>
          </>
        )}
      </section>
      <section className="card" style={{ marginTop: '1rem' }}>
        <h2>Paso 2: califica finalistas</h2>
        {!preselStatus?.finalistsReady ? (
          <p style={{ background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047', borderRadius: 6, padding: '0.6rem 1rem' }}>
            ⏳ Esperando a que los demás jueces terminen su pre-selección ({preselStatus ? `${preselStatus.submittedCount}/${preselStatus.totalJudges} enviadas` : '…'}).
          </p>
        ) : finalists.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No hay finalistas registrados para esta categoría.</p>
        ) : (
          <div className="grid">
            {finalists.map((entry) => (
              <form key={entry._id} className="card form" onSubmit={(event) => submitScore(event, entry._id)}>
                <h3>{entry.checkInCode}: {entry.title}</h3>
                {entry.votes != null && <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: 0 }}>Votos de preselección: {entry.votes}</p>}
                <label>Construcción básica<input name="basicConstruction" type="number" min="1" max="10" required /></label>
                <label>Pintura<input name="painting" type="number" min="1" max="10" required /></label>
                <label>Detallado<input name="detailing" type="number" min="1" max="10" required /></label>
                <label>Presentación<input name="presentation" type="number" min="1" max="10" required /></label>
                <button>Guardar calificación</button>
              </form>
            ))}
          </div>
        )}
      </section>
    </Shell>
  );
}
