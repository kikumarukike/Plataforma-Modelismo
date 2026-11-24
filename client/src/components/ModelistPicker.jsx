import { useState } from 'react';

// Selector de modelistas con búsqueda (nombre, correo, teléfono).
// multi=false → selecciona uno (value = modelista | null, onChange(modelista))
// multi=true  → selecciona varios con chips (value = [modelistas], onChange([...]))
// excludeIds: ids que no deben aparecer en los resultados.
export function ModelistPicker({ modelists = [], value, onChange, multi = false, excludeIds = [], placeholder = 'Buscar por nombre, correo o teléfono…' }) {
  const [query, setQuery] = useState('');

  const selectedList = multi ? (value || []) : (value ? [value] : []);
  const selectedIds = new Set([...selectedList.map((m) => String(m._id)), ...excludeIds.map(String)]);

  const q = query.trim().toLowerCase();
  const results = q
    ? modelists
        .filter((m) => !selectedIds.has(String(m._id)))
        .filter((m) => [m.name, m.email, m.phone].filter(Boolean).join(' ').toLowerCase().includes(q))
        .slice(0, 8)
    : [];

  function pick(m) {
    if (multi) onChange([...selectedList, m]);
    else onChange(m);
    setQuery('');
  }

  function remove(id) {
    if (multi) onChange(selectedList.filter((m) => String(m._id) !== String(id)));
    else onChange(null);
  }

  return (
    <div>
      {selectedList.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
          {selectedList.map((m) => (
            <span key={m._id} className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              {m.name}{m.email ? ` · ${m.email}` : ''}
              <button type="button" onClick={() => remove(m._id)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, fontSize: '0.9rem', lineHeight: 1 }} aria-label={`Quitar ${m.name}`}>✕</button>
            </span>
          ))}
        </div>
      )}
      <div style={{ position: 'relative' }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={selectedList.length && !multi ? '' : placeholder}
          autoComplete="off"
        />
        {results.length > 0 && (
          <ul style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, background: 'var(--card-bg, #fff)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.25rem 0', margin: 0, listStyle: 'none', maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }}>
            {results.map((m) => (
              <li key={m._id}>
                <button
                  type="button"
                  className="secondary"
                  style={{ width: '100%', textAlign: 'left', borderRadius: 0, border: 'none', padding: '0.5rem 0.75rem' }}
                  onClick={() => pick(m)}
                >
                  <strong>{m.name}</strong>
                  <span style={{ color: 'var(--muted)', marginLeft: '0.5rem', fontSize: '0.85rem' }}>
                    {[m.email, m.phone].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q && results.length === 0 && (
          <p style={{ margin: '0.4rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>Sin resultados para "{query}".</p>
        )}
      </div>
    </div>
  );
}
