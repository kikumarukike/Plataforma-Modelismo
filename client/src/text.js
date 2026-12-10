// Trunca con elipsis — el popup nativo de <select> toma el ancho de la
// opción más larga y puede desbordar el contenedor en pantallas angostas.
export function ellipsize(text, max = 42) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
