import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Logo fijo por ahora — a futuro se cargará por evento (S3 o similar).
const LOGO_PATH = path.join(__dirname, '..', '..', 'assets', 'model-toys-logo.png');

const MARGIN = 50;
const ROW_H = 16;
const HEADER_H = 56;

function pageHeader(doc, event, subtitle) {
  const pageWidth = doc.page.width - MARGIN * 2;
  try {
    doc.image(LOGO_PATH, MARGIN, MARGIN, { width: 46 });
  } catch { /* si el logo falta, seguir sin él */ }
  doc.font('Helvetica-Bold').fontSize(15)
    .text(event.name, MARGIN + 56, MARGIN + 4, { width: pageWidth - 56 });
  doc.font('Helvetica').fontSize(9).fillColor('#555')
    .text(subtitle, MARGIN + 56, MARGIN + 22, { width: pageWidth - 56 });
  doc.fillColor('black');
  doc.y = MARGIN + HEADER_H;
}

function addPage(doc, event, subtitle) {
  doc.addPage();
  pageHeader(doc, event, subtitle);
}

function ensureSpace(doc, event, subtitle, needed) {
  if (doc.y + needed > doc.page.height - MARGIN) addPage(doc, event, subtitle);
}

function tableRow(doc, cols, { bold = false, shade = false } = {}) {
  const y = doc.y;
  const x0 = MARGIN;
  const width = doc.page.width - MARGIN * 2;
  if (shade) {
    doc.save().rect(x0, y - 3, width, ROW_H + 4).fill('#f1f5f9').restore();
  }
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(shade ? '#475569' : 'black');
  let x = x0;
  for (const col of cols) {
    doc.text(String(col.text ?? '—'), x, y, { width: col.w, lineBreak: false, ellipsis: true, align: col.align || 'left' });
    x += col.w;
  }
  doc.fillColor('black');
  doc.y = y + ROW_H;
}

function categoryTable(doc, event, subtitle, cat) {
  ensureSpace(doc, event, subtitle, 60);
  // Encabezado de la tabla de categoría
  const titleY = doc.y;
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#1e293b')
    .text(`${cat.category.number ? `${cat.category.number} · ` : ''}${cat.category.name}`, MARGIN, titleY, { width: doc.page.width - MARGIN * 2 - 130, lineBreak: false, ellipsis: true });
  doc.font('Helvetica').fontSize(8).fillColor('#64748b')
    .text(`${cat.present} modelo${cat.present !== 1 ? 's' : ''} presente${cat.present !== 1 ? 's' : ''}`, MARGIN, titleY + 2, { width: doc.page.width - MARGIN * 2, align: 'right', lineBreak: false });
  doc.fillColor('black');
  doc.y = titleY + 20;

  const cols = [
    { w: 36, text: 'Pos.' },
    { w: 76, text: 'Código' },
    { w: 195, text: 'Modelo' },
    { w: 160, text: 'Modelista' },
    { w: 45, text: 'Pts', align: 'right' },
  ];
  tableRow(doc, cols, { bold: true, shade: true });
  doc.y += 4;
  for (const p of cat.placements) {
    ensureSpace(doc, event, subtitle, ROW_H + 6);
    tableRow(doc, [
      { w: 36, text: `${p.placement}°` },
      { w: 76, text: p.displayCode },
      { w: 195, text: p.title },
      { w: 160, text: p.modelist },
      { w: 45, text: p.weightedAverage?.toFixed(2) ?? '—', align: 'right' },
    ]);
    doc.save().moveTo(MARGIN, doc.y - 3).lineTo(doc.page.width - MARGIN, doc.y - 3)
      .lineWidth(0.4).stroke('#e2e8f0').restore();
  }
  for (const d of cat.disqualified || []) {
    ensureSpace(doc, event, subtitle, ROW_H + 6);
    tableRow(doc, [
      { w: 36, text: 'DQ' },
      { w: 76, text: d.displayCode },
      { w: 195, text: `${d.title} — Descalificado${d.reason && d.reason !== 'Descalificado' ? ` (${d.reason})` : ''}` },
      { w: 160, text: d.modelist },
      { w: 45, text: '—', align: 'right' },
    ]);
    doc.save().moveTo(MARGIN, doc.y - 3).lineTo(doc.page.width - MARGIN, doc.y - 3)
      .lineWidth(0.4).stroke('#e2e8f0').restore();
  }
  if (!cat.placements.length && !(cat.disqualified || []).length) {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor('#64748b').text('Sin calificaciones.');
    doc.fillColor('black');
  }
  doc.moveDown(0.8);
}

// PDF del reporte de ganadores: encabezado con logo y evento en cada página,
// tabla de posiciones por categoría (orden numérico) y tabla de premios especiales.
export function buildResultsPDF(event, data, res) {
  const doc = new PDFDocument({ size: 'LETTER', margin: MARGIN, autoFirstPage: false });
  doc.pipe(res);

  const dateStr = event.date ? new Date(event.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const generatedStr = data.resultsGeneratedAt ? ` · Generados ${new Date(data.resultsGeneratedAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '';
  const subtitle = data.partial
    ? `RESULTADOS PARCIALES${dateStr ? ` — ${dateStr}` : ''} · al ${new Date().toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
    : `Resultados del evento${dateStr ? ` — ${dateStr}` : ''}${generatedStr}`;

  addPage(doc, event, subtitle);

  doc.font('Helvetica-Bold').fontSize(14).text('Resultados por categoría', MARGIN, doc.y);
  doc.moveDown(0.5);

  for (const cat of data.categories) {
    categoryTable(doc, event, subtitle, cat);
  }

  if (data.specialAwards?.length) {
    ensureSpace(doc, event, subtitle, 90);
    doc.font('Helvetica-Bold').fontSize(14).text('Premios especiales', MARGIN, doc.y);
    doc.moveDown(0.5);

    const cols = [
      { w: 140, text: 'Premio' },
      { w: 110, text: 'Decide' },
      { w: 62, text: 'Código' },
      { w: 110, text: 'Modelo' },
      { w: 90, text: 'Modelista' },
    ];
    tableRow(doc, cols, { bold: true, shade: true });
    doc.y += 4;
    for (const a of data.specialAwards) {
      ensureSpace(doc, event, subtitle, ROW_H + 6);
      tableRow(doc, [
        { w: 140, text: a.name },
        { w: 110, text: a.sponsor || '—' },
        { w: 62, text: a.winner?.checkInCode || '—' },
        { w: 110, text: a.winner?.title || '—' },
        { w: 90, text: a.winner?.modelistName || '—' },
      ]);
      doc.save().moveTo(MARGIN, doc.y - 3).lineTo(doc.page.width - MARGIN, doc.y - 3)
        .lineWidth(0.4).stroke('#e2e8f0').restore();
    }
  }

  doc.end();
}
