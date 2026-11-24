import { useMemo, useState } from 'react';

export function EntriesTable({ title, entries, emptyMsg, categories, pageSize, filterFn, renderActions, actionHeader = '' }) {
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
                  <td><code>{entry.displayCode || entry.checkInCode}</code></td>
                  <td>{entry.title}</td>
                  <td>{entry.modelist?.name}{entry.modelistCode ? <> <code style={{ fontSize: '0.85em', color: 'var(--muted)' }}>{entry.modelistCode}</code></> : null}</td>
                  <td>{(() => { const c = categories?.find((c) => String(c._id) === String(entry.category)); return c ? `${c.number ? `${c.number} · ` : ''}${c.name}` : '—'; })()}</td>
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
