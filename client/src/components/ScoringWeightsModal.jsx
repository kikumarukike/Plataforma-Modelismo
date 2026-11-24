import { useMemo, useState } from 'react';
import { Modal } from './Modal.jsx';

export const SCORE_CRITERIA = [
  { key: 'basicConstruction', label: 'Construcción básica', color: '#3b82f6' },
  { key: 'painting', label: 'Pintura', color: '#a855f7' },
  { key: 'detailing', label: 'Detallado', color: '#f59e0b' },
  { key: 'presentation', label: 'Presentación', color: '#22c55e' },
];

const UNIFORM = Object.fromEntries(SCORE_CRITERIA.map((c) => [c.key, 25]));

function weightsToPercents(weights) {
  const vals = SCORE_CRITERIA.map((c) => Number(weights?.[c.key]) || 0);
  const sum = vals.reduce((a, b) => a + b, 0);
  if (!sum) return { ...UNIFORM };
  const raw = vals.map((v) => (v / sum) * 100);
  const pcts = raw.map((v) => Math.floor(v));
  let diff = 100 - pcts.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v % 1, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  for (let i = 0; diff > 0; i += 1) { pcts[order[i % order.length]] += 1; diff -= 1; }
  return Object.fromEntries(SCORE_CRITERIA.map((c, i) => [c.key, pcts[i]]));
}

function percentsToWeights(pcts) {
  return Object.fromEntries(SCORE_CRITERIA.map((c) => [c.key, pcts[c.key] / 25]));
}

export function ScoringWeightsModal({ initialWeights, categories = [], excludeId, onApply, onClose }) {
  const [pcts, setPcts] = useState(() => weightsToPercents(initialWeights));
  const [importOpen, setImportOpen] = useState(false);
  const [importQuery, setImportQuery] = useState('');
  const remaining = 100 - SCORE_CRITERIA.reduce((s, c) => s + pcts[c.key], 0);

  const importOptions = useMemo(() => {
    const q = importQuery.trim().toLowerCase();
    return (categories || [])
      .filter((c) => String(c._id) !== String(excludeId))
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [categories, excludeId, importQuery]);

  function importFrom(cat) {
    setPcts(weightsToPercents(cat.scoringWeights));
    setImportOpen(false);
    setImportQuery('');
  }

  return (
    <Modal title="Pesos de calificación" onClose={onClose} width={540}>
      <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--muted)' }}>
        Reparte el 100% de la nota final entre los criterios. Los porcentajes deben sumar exactamente 100%.
      </p>

      <div style={{ display: 'flex', height: 30, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)', marginBottom: '1rem' }}>
        {SCORE_CRITERIA.filter((c) => pcts[c.key] > 0).map((c) => (
          <div key={c.key} style={{ width: `${pcts[c.key]}%`, background: c.color, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.75rem', fontWeight: 700, transition: 'width 0.15s' }}>
            {pcts[c.key] >= 8 ? `${pcts[c.key]}%` : ''}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '0.75rem' }}>
        {SCORE_CRITERIA.map((c) => (
          <div key={c.key} style={{ display: 'grid', gridTemplateColumns: '1fr 6rem', gap: '0.75rem', alignItems: 'center' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.9rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: c.color, flexShrink: 0 }} />
              {c.label}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={pcts[c.key]}
                onChange={(e) => setPcts((p) => ({ ...p, [c.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))}
                style={{ margin: 0, textAlign: 'right' }}
              />
              <span style={{ color: 'var(--muted)' }}>%</span>
            </span>
          </div>
        ))}
      </div>

      <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', fontWeight: 600, color: remaining === 0 ? '#166534' : '#991b1b' }}>
        {remaining === 0 ? '✓ Total: 100%' : `Restante por repartir: ${remaining}%`}
      </p>

      <div className="actions" style={{ justifyContent: 'space-between', position: 'relative' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', position: 'relative' }}>
          <button type="button" className="secondary" onClick={() => setPcts({ ...UNIFORM })}>Repartir uniforme</button>
          {categories.length > 0 && (
            <div style={{ position: 'relative' }}>
              <button type="button" className="secondary" onClick={() => { setImportOpen((v) => !v); setImportQuery(''); }}>Importar de…</button>
              {importOpen && (
                <div style={{ position: 'absolute', bottom: '110%', left: 0, zIndex: 20, background: 'var(--card-bg, #fff)', border: '1px solid var(--border)', borderRadius: 8, width: 260, boxShadow: '0 4px 12px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
                  <input
                    autoFocus
                    placeholder="Buscar categoría…"
                    value={importQuery}
                    onChange={(e) => setImportQuery(e.target.value)}
                    style={{ border: 'none', borderBottom: '1px solid var(--border)', borderRadius: 0, padding: '0.55rem 0.75rem', width: '100%' }}
                  />
                  <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                    {importOptions.length === 0 ? (
                      <p style={{ margin: 0, padding: '0.6rem 0.75rem', fontSize: '0.85rem', color: 'var(--muted)' }}>Sin resultados.</p>
                    ) : importOptions.map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        className="secondary"
                        style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', borderRadius: 0, padding: '0.5rem 0.75rem', fontWeight: 400 }}
                        onClick={() => importFrom(c)}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button disabled={remaining !== 0} title={remaining !== 0 ? 'Los porcentajes deben sumar 100%' : undefined} onClick={() => onApply(percentsToWeights(pcts))}>Aplicar</button>
          <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}
