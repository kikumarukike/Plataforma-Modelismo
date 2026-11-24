// Selector 1-5 para calificación de criterios (dropdown compacto, inline con el label).
export function ScoreButtons({ name, defaultValue, disabled }) {
  return (
    <select
      name={name}
      defaultValue={defaultValue ?? ''}
      disabled={disabled}
      required
      style={{ width: 'auto', minWidth: '4rem', padding: '0.3rem 0.5rem', margin: 0 }}
    >
      <option value="" disabled>—</option>
      {[1, 2, 3, 4, 5].map((n) => (
        <option key={n} value={n}>{n}</option>
      ))}
    </select>
  );
}
