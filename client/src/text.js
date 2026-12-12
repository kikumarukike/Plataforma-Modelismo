// Trunca con elipsis — el popup nativo de <select> toma el ancho de la
// opción más larga y puede desbordar el contenedor en pantallas angostas.
export function ellipsize(text, max = 42) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function toDateInput(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// "19 nov 2026" o "19 – 20 nov 2026" cuando el evento dura varios días.
export function eventDateLabel(event, monthStyle = 'short') {
  const start = new Date(event.date);
  const end = event.endDate ? new Date(event.endDate) : null;
  const fmt = (d, opts) => d.toLocaleDateString('es-MX', opts);
  if (!end || start.toDateString() === end.toDateString()) {
    return fmt(start, { day: 'numeric', month: monthStyle, year: 'numeric' });
  }
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const sameYear = start.getFullYear() === end.getFullYear();
  const startPart = sameMonth
    ? fmt(start, { day: 'numeric' })
    : fmt(start, sameYear ? { day: 'numeric', month: monthStyle } : { day: 'numeric', month: monthStyle, year: 'numeric' });
  return `${startPart} – ${fmt(end, { day: 'numeric', month: monthStyle, year: 'numeric' })}`;
}
