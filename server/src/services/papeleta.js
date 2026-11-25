import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Logo fijo por ahora — a futuro se cargará por evento (S3 o similar).
const LOGO_PATH = path.join(__dirname, '..', '..', 'assets', 'model-toys-logo.png');

const MARGIN = 50;

function drawHeader(doc, event, label) {
  const pageWidth = doc.page.width - MARGIN * 2;
  try {
    doc.image(LOGO_PATH, MARGIN, doc.y, { width: 54 });
  } catch { /* si el logo falta, seguir sin él */ }
  doc.font('Helvetica-Bold').fontSize(15)
    .text(event.name, MARGIN + 64, doc.y + 6, { width: pageWidth - 64 });
  doc.font('Helvetica').fontSize(9).fillColor('#555')
    .text(label, MARGIN + 64, doc.y, { width: pageWidth - 64 });
  doc.fillColor('black');
  doc.moveDown(0.5);
}

function drawField(doc, label, value, { bold = false, big = false } = {}) {
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#666')
    .text(label.toUpperCase(), { continued: false });
  doc.font(bold || big ? 'Helvetica-Bold' : 'Helvetica').fontSize(big ? 16 : 11).fillColor('black')
    .text(value || '—');
  doc.moveDown(0.35);
}

function categoryLabel(event, catId) {
  const cat = event.categories?.find((c) => String(c._id) === String(catId));
  if (!cat) return '—';
  const disc = event.disciplines?.find((d) => String(d._id) === String(cat.discipline));
  return `${cat.number ? `${cat.number} · ` : ''}${cat.name}${disc ? ` (${disc.name})` : ''}`;
}

// La categoría va en recuadro sombreado — debe ubicarse de un vistazo junto al modelo.
function drawCategoryBox(doc, event, catId) {
  const x = MARGIN;
  const w = doc.page.width - MARGIN * 2;
  const y = doc.y;
  const h = 34;
  doc.save()
    .roundedRect(x, y, w, h, 5)
    .fillAndStroke('#eef2ff', '#c7d2fe')
    .restore();
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#555')
    .text('CATEGORÍA', x + 10, y + 6);
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#111')
    .text(categoryLabel(event, catId), x + 10, y + 15, { width: w - 20 });
  doc.y = y + h + 8;
}

// Una papeleta por modelo: media página para la mesa (anónima) + media página para el concursante (con nombre).
export function buildPapeletasPDF(event, entries, res) {
  const doc = new PDFDocument({ size: 'LETTER', margin: MARGIN, autoFirstPage: false });
  doc.pipe(res);

  entries.forEach((entry, i) => {
    doc.addPage();
    const half = (doc.page.height - MARGIN * 2) / 2;
    const code = entry.displayCode || entry.checkInCode;

    // ---- Mitad superior: parte que va en la mesa con el modelo (SIN nombre del modelista) ----
    const top = MARGIN;
    drawHeader(doc, event, 'Papeleta del modelo — colocar junto al modelo en la mesa');
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(26).text(code);
    // N° de modelista: anónimo pero permite al juez agrupar modelos del mismo concursante.
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#333')
      .text(`Modelista N° ${entry.modelistCode || '—'}`);
    doc.fillColor('black').moveDown(0.3);
    drawField(doc, 'Modelo', entry.title, { bold: true, big: true });
    drawCategoryBox(doc, event, entry.category);
    drawField(doc, 'Escala', entry.scale);
    drawField(doc, 'Fabricante del kit', entry.kitManufacturer);
    drawField(doc, 'Comentarios', entry.notes || '—');

    // ---- Línea de corte ----
    const cutY = top + half;
    doc.fontSize(10).fillColor('#999').text('✂', MARGIN - 8, cutY - 6);
    doc.save()
      .moveTo(MARGIN + 12, cutY).lineTo(doc.page.width - MARGIN, cutY)
      .dash(6, { space: 4 }).lineWidth(1).stroke('#999')
      .undash().restore();
    doc.fillColor('black');

    // ---- Mitad inferior: parte del concursante (CON nombre) ----
    doc.y = cutY + 14;
    drawHeader(doc, event, 'Papeleta del concursante — presentar para recoger el modelo');
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(26).text(code);
    doc.moveDown(0.3);
    drawField(doc, 'Modelista', `${entry.modelist?.name || '—'}${entry.modelistCode ? `  (${entry.modelistCode})` : ''}`, { bold: true });
    drawField(doc, 'Modelo', entry.title, { big: true });
    drawCategoryBox(doc, event, entry.category);
  });

  doc.end();
}
