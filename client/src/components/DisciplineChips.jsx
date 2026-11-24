// Selector de disciplinas elegibles como chips (checkbox disfrazado).
// Usado en el formulario de agregar jueces y en el modal de editar disciplinas.
export function DisciplineChips({ disciplines = [], selected = [], onChange, emptyMsg = 'No hay disciplinas registradas para este evento.' }) {
  function toggle(id) {
    onChange(selected.includes(id) ? selected.filter((d) => d !== id) : [...selected, id]);
  }

  if (disciplines.length === 0) {
    return <p style={{ color: 'var(--muted)', margin: 0 }}>{emptyMsg}</p>;
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
      {disciplines.map((d) => (
        <label
          key={d._id}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer',
            background: selected.includes(d._id) ? 'var(--accent, #e0f2fe)' : 'var(--bg-subtle, #f1f5f9)',
            border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.65rem',
            fontWeight: selected.includes(d._id) ? 600 : 400, transition: 'all 0.15s',
          }}
        >
          <input
            type="checkbox"
            style={{ width: 'auto', margin: 0 }}
            checked={selected.includes(d._id)}
            onChange={() => toggle(d._id)}
          />
          {d.name}
        </label>
      ))}
    </div>
  );
}
