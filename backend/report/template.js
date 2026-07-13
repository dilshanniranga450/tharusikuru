// HTML template for the printed report. Single-file output: cover page,
// table of contents, then one section per chapter with optional opening
// illustration. Designed for A4 print at the default Puppeteer DPI.
//
// Branding: burgundy / cream / saffron palette mirrors the public site.
// Typography: Noto Serif Sinhala for body, Cinzel for chapter numerals.

'use strict';

const ESC = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// CSS lives inline so the template renders without an external file. Print
// rules use @page for A4 and avoid breaking inside paragraphs / images.
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600&family=Noto+Serif+Sinhala:wght@400;500;600;700&family=Noto+Sans+Sinhala:wght@400;500&display=swap');

:root {
  --burgundy: #7c1b1f;
  --burgundy-soft: #a44a4d;
  --cream: #f4e5c0;
  --cream-light: #fbf3dc;
  --cream-warm: #f9eac8;
  --saffron: #f2c730;
  --terracotta: #d97c1f;
  --ink: #4a1416;
  --ink-soft: #7a4a4c;
}

@page {
  size: A4;
  margin: 22mm 18mm 22mm 18mm;
}

* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  font-family: 'Noto Serif Sinhala', serif;
  color: var(--ink);
  font-size: 11.5pt;
  line-height: 1.65;
  background: white;
}

/* --- Cover page ---------------------------------------------------- */
.cover {
  page: cover;
  height: 100vh;
  background: linear-gradient(180deg, var(--cream-light) 0%, var(--cream-warm) 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 40mm 18mm;
  position: relative;
  page-break-after: always;
}
.cover-eyebrow {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 12pt;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--burgundy);
  margin-bottom: 12mm;
}
.cover-title {
  font-size: 28pt;
  color: var(--burgundy);
  margin: 0 0 5mm;
  line-height: 1.2;
  font-weight: 600;
}
.cover-subtitle {
  font-size: 14pt;
  color: var(--ink-soft);
  margin: 0 0 18mm;
}
.cover-name {
  font-size: 22pt;
  color: var(--ink);
  margin: 0 0 4mm;
  font-weight: 600;
}
.cover-birth {
  font-size: 13pt;
  color: var(--ink-soft);
  margin: 0 0 24mm;
}
/* Porondam cover: separator between the two people. */
.cover-amp {
  font-size: 18pt;
  color: var(--saffron);
  margin: 2mm 0 6mm;
  letter-spacing: 0.3em;
}
.cover-pair .cover-birth { margin-bottom: 0; }
.cover-illus {
  max-width: 110mm;
  max-height: 90mm;
  object-fit: contain;
  margin-bottom: 14mm;
  filter: drop-shadow(0 2mm 4mm rgba(124, 27, 31, 0.18));
}
.cover-bottom {
  position: absolute;
  bottom: 22mm;
  left: 0; right: 0;
  text-align: center;
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 10pt;
  letter-spacing: 0.15em;
  color: var(--burgundy);
  text-transform: uppercase;
}

/* --- Table of contents -------------------------------------------- */
.toc {
  page-break-after: always;
}
.toc-h {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 18pt;
  color: var(--burgundy);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-bottom: 0.3mm solid var(--burgundy);
  padding-bottom: 3mm;
  margin: 0 0 8mm;
}
.toc-list {
  list-style: none;
  padding: 0;
  margin: 0;
  counter-reset: toc;
}
.toc-list li {
  counter-increment: toc;
  display: flex;
  align-items: baseline;
  margin-bottom: 4mm;
  font-size: 12pt;
}
.toc-list li::before {
  content: counter(toc, decimal-leading-zero);
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 9.5pt;
  color: var(--burgundy);
  margin-right: 4mm;
  min-width: 9mm;
}
.toc-row {
  flex: 1;
  display: flex;
  align-items: baseline;
  text-decoration: none;
  color: var(--ink);
  min-width: 0;
}
.toc-title { color: var(--ink); }
.toc-dots {
  flex: 1;
  margin: 0 2mm;
  border-bottom: 0.2mm dotted var(--burgundy-soft);
  position: relative;
  top: -1mm;
}
.toc-pageno {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 10pt;
  color: var(--burgundy);
  min-width: 7mm;
  text-align: right;
}

/* Invisible page-marker tokens. The two-pass renderer reads these back out
   with pdftotext to learn which printed page each chapter lands on. */
.pgmark {
  font-size: 3px;
  line-height: 0;
  color: #ffffff;
  text-transform: none; /* don't inherit uppercase from .chapter-num etc. */
}

/* --- Chapter ------------------------------------------------------- */
.chapter {
  page-break-before: always;
}
.chapter-num {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 11pt;
  letter-spacing: 0.2em;
  color: var(--burgundy);
  text-transform: uppercase;
  margin-bottom: 4mm;
}
.chapter h2 {
  font-size: 22pt;
  color: var(--burgundy);
  margin: 0 0 6mm;
  line-height: 1.25;
  border-bottom: 0.3mm solid var(--saffron);
  padding-bottom: 3mm;
}
.chapter h3 {
  font-size: 14pt;
  color: var(--burgundy-soft);
  margin: 8mm 0 3mm;
  page-break-after: avoid;
}
.chapter p {
  margin: 0 0 4mm;
  text-align: justify;
  hyphens: auto;
}
.chapter ul, .chapter ol {
  margin: 0 0 4mm 0;
  padding-left: 6mm;
}
.chapter li { margin-bottom: 2mm; }

.chapter-illus {
  display: block;
  width: 100%;
  max-height: 95mm;
  object-fit: contain;
  margin: 0 auto 7mm;
  page-break-inside: avoid;
  border-radius: 1.5mm;
}

/* --- Tables -------------------------------------------------------- */
.report-table {
  width: 100%;
  border-collapse: collapse;
  margin: 4mm 0 6mm;
  font-size: 10.5pt;
  page-break-inside: avoid;
}
.report-table th, .report-table td {
  text-align: left;
  padding: 2mm 3mm;
  border-bottom: 0.15mm solid var(--cream);
  vertical-align: top;
}
.report-table th {
  background: var(--cream-light);
  color: var(--burgundy);
  font-weight: 600;
  border-bottom: 0.3mm solid var(--saffron);
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 9pt;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.report-table tr:nth-child(even) td { background: rgba(244, 229, 192, 0.22); }
.report-table .retro { color: var(--terracotta); font-size: 9pt; }

/* --- Chart diagrams + table blocks --------------------------------- */
.report-diagrams {
  margin: 5mm 0 7mm;
}
.diagram-table-h {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 10pt;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--burgundy);
  margin: 6mm 0 1.5mm;
  page-break-after: avoid;
}
.diagram-pair {
  display: flex;
  gap: 8mm;
  justify-content: center;
  margin-bottom: 4mm;
  page-break-inside: avoid;
}
.diagram-quad {
  display: flex;
  flex-wrap: wrap;
  gap: 6mm 8mm;
  justify-content: center;
  margin-bottom: 4mm;
}
.diagram-quad .diagram-cell {
  flex: 0 1 76mm;
  max-width: 76mm;
}
.diagram-single {
  text-align: center;
  margin-bottom: 4mm;
  page-break-inside: avoid;
}
.diagram-cell {
  text-align: center;
  flex: 0 1 78mm;
  max-width: 78mm;
  page-break-inside: avoid;
}
.diagram-single .diagram-cell { margin: 0 auto; max-width: 108mm; flex-basis: 108mm; }
.vedic-chart {
  width: 100%;
  height: auto;
  display: block;
  margin: 0 auto;
}
.diagram-caption {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 8pt;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--burgundy-soft);
  margin-top: 1.5mm;
}
.varga-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 5mm;
  justify-content: center;
  margin-bottom: 4mm;
}
.varga-grid .diagram-cell {
  flex: 0 1 50mm;
  max-width: 50mm;
}
.dasha-now-row td { background: var(--saffron) !important; font-weight: 600; }

/* The 16-column varga summary needs a tighter cell to fit A4 portrait. */
.varga-summary { font-size: 8.5pt; }
.varga-summary th, .varga-summary td { padding: 1.3mm 1.6mm; }
.varga-summary th { letter-spacing: 0; }

/* --- Upsell page (brief reports only) ------------------------------ */
.upsell {
  page-break-before: always;
  padding-top: 18mm;
  text-align: center;
}
.upsell-eyebrow {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 10pt;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--burgundy);
  margin-bottom: 8mm;
}
.upsell-h {
  font-size: 24pt;
  color: var(--burgundy);
  margin: 0 0 6mm;
  line-height: 1.25;
  font-weight: 600;
}
.upsell-sub {
  font-size: 13pt;
  color: var(--ink-soft);
  max-width: 140mm;
  margin: 0 auto 12mm;
  line-height: 1.6;
}
.upsell-card {
  max-width: 145mm;
  margin: 0 auto 12mm;
  padding: 10mm 12mm;
  background: var(--cream-light);
  border: 0.3mm solid var(--saffron);
  border-radius: 2mm;
  text-align: left;
}
.upsell-card h3 {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 11pt;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--burgundy);
  margin: 0 0 5mm;
  text-align: center;
}
.upsell-list {
  list-style: none;
  padding: 0;
  margin: 0;
}
.upsell-list li {
  position: relative;
  padding: 2mm 0 2mm 8mm;
  font-size: 11pt;
  color: var(--ink);
}
.upsell-list li::before {
  content: '✦';
  position: absolute;
  left: 0;
  top: 2mm;
  color: var(--saffron);
  font-size: 12pt;
}
.upsell-cta {
  display: inline-block;
  padding: 5mm 14mm;
  background: var(--burgundy);
  color: var(--cream-light);
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 12pt;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-decoration: none;
  border-radius: 1.5mm;
  margin: 4mm 0 8mm;
}
.upsell-link {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 11pt;
  letter-spacing: 0.1em;
  color: var(--burgundy);
  text-decoration: none;
  display: block;
  margin-top: 2mm;
}

/* --- Closing page -------------------------------------------------- */
.closing {
  page-break-before: always;
  text-align: center;
  padding-top: 30mm;
}
.closing-h {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  font-size: 14pt;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--burgundy);
  margin-bottom: 8mm;
}
.closing-body {
  max-width: 130mm;
  margin: 0 auto 12mm;
  color: var(--ink);
}
.closing-brand {
  font-family: 'Cinzel', 'Noto Sans Sinhala', serif;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--burgundy);
  font-size: 10pt;
}
`;

function fmtDateLong(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const months = [
    'ජනවාරි','පෙබරවාරි','මාර්තු','අප්‍රේල්','මැයි','ජූනි',
    'ජූලි','අගෝස්තු','සැප්තැම්බර්','ඔක්තෝම්බර්','නොවැම්බර්','දෙසැම්බර්',
  ];
  return `${y} ${months[m - 1]} ${d}`;
}

function fmtTime12(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'ප.ව.' : 'පෙ.ව.';
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

// Build the complete report HTML.
//   meta = { customerName, birthDate, birthTime, birthPlaceLabel, generatedDate }
//   chapters = [{ id, title, html, image: { relPath } | null, ... }]
//   tocPageNumbers = { 'ch-1': 4, 'ch-2': 9, ... } | undefined
//     When supplied (the second render pass), the TOC shows real page
//     numbers next to each clickable entry. On the first pass it's omitted
//     and the page-number column renders blank.
function buildReportHtml({ meta, chapters, tocPageNumbers }) {
  const cover = chapters.find(c => c.id === 'cover');
  const tocItems = chapters.filter(c => c.id !== 'cover');

  const coverImg = cover && cover.image
    ? `<img class="cover-illus" src="${ESC(cover.image.relPath)}" alt="">`
    : '';

  // One person's name + birth line. Reused for the two-person porondam cover.
  const personBlock = (name, date, time, place) => `
  <div class="cover-name">${ESC(name || '')}</div>
  <div class="cover-birth">
    ${ESC(fmtDateLong(date))} · ${ESC(fmtTime12(time))}
    ${place ? '<br>' + ESC(place) : ''}
  </div>`;
  const coverPeople = meta.partner
    ? `<div class="cover-pair">${personBlock(meta.customerName, meta.birthDate, meta.birthTime, meta.birthPlaceLabel)}
       <div class="cover-amp">✦</div>
       ${personBlock(meta.partner.name, meta.partner.birthDate, meta.partner.birthTime, meta.partner.birthPlaceLabel)}</div>`
    : personBlock(meta.customerName, meta.birthDate, meta.birthTime, meta.birthPlaceLabel);
  const coverEyebrow = meta.coverEyebrow || 'තරු සිකුරු · සම්පූර්ණ ජන්ම හඳහන';

  const tocHtml = `
<section class="toc">
  <h1 class="toc-h">පටුන</h1><span class="pgmark">[[toc]]</span>
  <ol class="toc-list">
    ${tocItems.map((c, i) => {
      const n = i + 1;
      const pageNo = tocPageNumbers && tocPageNumbers['ch-' + n] != null
        ? tocPageNumbers['ch-' + n] : '';
      return `
      <li>
        <a class="toc-row" href="#ch-${n}">
          <span class="toc-title">${ESC(c.title)}</span>
          <span class="toc-dots"></span>
          <span class="toc-pageno">${ESC(pageNo)}</span>
        </a>
      </li>`;
    }).join('')}
  </ol>
</section>`;

  const chapterPages = tocItems.map((c, i) => {
    const n = i + 1;
    const num = String(n).padStart(2, '0');
    const img = c.image
      ? `<img class="chapter-illus" src="${ESC(c.image.relPath)}" alt="">`
      : '';
    return `
<section class="chapter" id="ch-${n}">
  <div class="chapter-num">පරිච්ඡේදය ${num}<span class="pgmark">[[ch:${n}]]</span></div>
  ${img}
  ${c.html || ''}
</section>`;
  }).join('\n');

  // Brief reports get an upsell page steering the reader towards the full
  // 24-chapter handahana. Skipped for full reports — they already bought it.
  const upsell = meta.isBrief ? `
<section class="upsell">
  <div class="upsell-eyebrow">තවදුරටත් ගැඹුරට යන්න</div>
  <h1 class="upsell-h">සම්පූර්ණ ජන්ම හඳහන වාර්තාව</h1>
  <p class="upsell-sub">මෙය ඔබේ හඳහනේ සංක්ෂිප්ත දැක්මයි. ඔබේ ජීවිතයේ සෑම අංශයක් ම ගැඹුරින් විවරණය කරන සම්පූර්ණ වාර්තාව — පරිච්ඡේද 24 ක්, පිටු 80+ ක් — ඔබට ලබා ගත හැක.</p>
  <div class="upsell-card">
    <h3>සම්පූර්ණ වාර්තාවේ අඩංගු වන්නේ</h3>
    <ul class="upsell-list">
      <li>පරිච්ඡේද 24 ක ගැඹුරු විවරණයක් — චරිතය, පවුල, අධ්‍යාපනය, රැකියාව, විවාහය, දරු සම්පත්, ධනය, සෞඛ්‍යය, ආගමික ජීවිතය සහ තවත්</li>
      <li>දශා සහ අන්තර් දශා සඳහා ම පෘථක් විවරණ — ඉදිරි වසර කිහිපය සඳහා මඟ පෙන්වීම්</li>
      <li>යෝග, දෝෂ සහ ඒවාට අදාළ ශාන්ති කර්ම පිළිබඳ විස්තර</li>
      <li>වර්ග (D2-D60) කේන්ද්‍ර ඇතුළු සියලු ම ප්‍රස්ථාර</li>
      <li>මනෝරම්‍ය චිත්‍ර සහිතව සකස් කළ A4 PDF</li>
    </ul>
  </div>
  <a class="upsell-cta" href="https://tharusikuru.lk/chart.html">සම්පූර්ණ වාර්තාව ඉල්ලුම් කරන්න</a>
  <a class="upsell-link" href="https://tharusikuru.lk/chart.html">tharusikuru.lk/chart.html</a>
</section>` : '';

  const closing = `
<section class="closing">
  <div class="closing-h">අවසන් වදන්<span class="pgmark">[[closing]]</span></div>
  <p class="closing-body">මෙම වාර්තාව ඔබේ ජන්ම මොහොතේ අහසේ පිහිටි ග්‍රහයන් මත පදනම්ව සකස් කර ඇත. මෙය මඟ පෙන්වීමක් මිස, අන්තිම පෙරකියීමක් නොවේ. ඔබේ ජීවිතයේ අවසාන තීරණ ඔබේ අතේමයි.</p>
  <p class="closing-body">තරු ඔබට යහපතක් ම පතන්නේය.</p>
  <div class="closing-brand">තරු සිකුරු · tharusikuru.lk</div>
</section>`;

  return `<!doctype html>
<html lang="si">
<head>
<meta charset="utf-8">
<title>${ESC(meta.customerName || 'තරු සිකුරු හඳහන වාර්තාව')} — තරු සිකුරු</title>
<style>${CSS}</style>
</head>
<body>

<section class="cover">
  <div class="cover-eyebrow">${ESC(coverEyebrow)}</div>
  <h1 class="cover-title">${cover ? ESC(cover.title) : 'සම්පූර්ණ ජන්ම හඳහන'}</h1>
  ${coverImg}
  ${coverPeople}
  <div class="cover-bottom">tharusikuru.lk · ලහිරි අයනාංශය · පූර්ණ රාශි භාවයන්</div>
</section>

${tocHtml}

${chapterPages}

${upsell}

${closing}

</body>
</html>`;
}

module.exports = { buildReportHtml };
