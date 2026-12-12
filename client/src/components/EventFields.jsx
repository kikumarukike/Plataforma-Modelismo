export function toDateInput(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function EventFields({ initial = {} }) {
  const today = toDateInput(new Date());
  return (
    <>
      <div className="grid">
        <label>Nombre<input name="name" defaultValue={initial.name || ''} required /></label>
        <label>Fecha de inicio<input name="date" type="date" defaultValue={toDateInput(initial.date)} min={initial.date ? undefined : today} required /></label>
        <label>Último día <span style={{ fontWeight: 400, color: 'var(--muted, #64748b)' }}>(opcional)</span><input name="endDate" type="date" defaultValue={toDateInput(initial.endDate)} /></label>
        <label>Número de jueces<input name="judgesCount" type="number" min="1" defaultValue={initial.judgesCount ?? 3} required /></label>
        <label>Finalistas (top cut)<input name="preselectCount" type="number" min="0" defaultValue={initial.preselectCount ?? 5} required /></label>
      </div>
      <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--muted)' }}>
        Finalistas: cuántos modelos por categoría pasan el corte de preselección a calificación. 0 = sin corte, se califican todos los presentes.
      </p>
      <label>Sede<input name="location" defaultValue={initial.location || ''} required /></label>
    </>
  );
}
