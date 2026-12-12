// Parsea 'YYYY-MM-DD' (input type="date") como medianoche en la zona horaria
// local del servidor — evita que el día guarde el valor del día anterior que
// produce la interpretación UTC de new Date('YYYY-MM-DD').
export function parseDateOnly(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return value ? new Date(value) : null;
}
