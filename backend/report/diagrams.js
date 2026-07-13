// Deterministic chart drawings + data tables for the report.
//
// The sample report (Himalaya Vedic World) opens with the actual horoscope
// diagram and a stack of data tables — planetary positions, houses, dasha
// periods. Our generated report was missing both: it had only prose and
// decorative Flux art. This module fills that gap.
//
// Chart style is the NORTH-INDIAN diamond, matching the public site's free
// report (assets/js/chart.js renderNorthChart) so the paid report and the
// free preview look like the same product. Everything here is computed
// straight from the chart object — no LLM, no network, instant + free.

'use strict';

const { SIGNS: SIGN_SI_MAP, NAKSHATRAS: NAK_SI_MAP } = require('./glossary.js');
const {
  buildAllVargas, VARGA_ORDER, currentDasha, currentMahadashaAntardashas, fullDashaTree,
} = require('./chart-extras.js');

// Sinhala display labels for every chart in the Shodasavarga set.
const VARGA_LABELS = {
  D1:  'රාශි (D1)',
  D2:  'හෝරා (D2)',
  D3:  'ද්‍රේෂ්කාණ (D3)',
  D4:  'චතුර්ථාංශ (D4)',
  D7:  'සප්තාංශ (D7)',
  D9:  'නවාංශක (D9)',
  D10: 'දශාංශ (D10)',
  D12: 'ද්වාදශාංශ (D12)',
  D16: 'ෂෝඩශාංශ (D16)',
  D20: 'විංශාංශ (D20)',
  D24: 'චතුර්විංශාංශ (D24)',
  D27: 'භාංශ (D27)',
  D30: 'ත්‍රිංශාංශ (D30)',
  D40: 'ඛවේදාංශ (D40)',
  D45: 'අක්ෂවේදාංශ (D45)',
  D60: 'ෂෂ්ඨ්‍යංශ (D60)',
};

// ---------------------------------------------------------------- naming ----

const SIGN_LORDS = [
  'Mars','Venus','Mercury','Moon','Sun','Mercury',
  'Venus','Mars','Jupiter','Saturn','Saturn','Jupiter',
];
const PLANET_SI = {
  Sun:'රවි', Moon:'චන්ද්‍ර', Mars:'කුජ', Mercury:'බුධ', Jupiter:'ගුරු',
  Venus:'සිකුරු', Saturn:'සෙනසුරු', Rahu:'රාහු', Ketu:'කේතු',
};
// Short forms for the cramped chart cells.
const PLANET_ABBR = {
  Sun:'රවි', Moon:'චන්ද්‍ර', Mars:'කු', Mercury:'බුධ', Jupiter:'ගුරු',
  Venus:'සිකු', Saturn:'සෙන', Rahu:'රා', Ketu:'කේ',
};

const siSign   = en => SIGN_SI_MAP[en] || en || '';
const siNak    = en => NAK_SI_MAP[en] || en || '';
const siPlanet = en => PLANET_SI[en]  || en || '';

function escXml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;',
  }[c]));
}
const esc = escXml;

// Today as a Sri Lankan local date — for the "current dasha" table.
function asOfDate() {
  const now = new Date();
  return new Date(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }) + 'T00:00:00Z');
}

// -------------------------------------------------- north-indian chart -----

// Centroids of the 12 cells, expressed as fractions of SIZE so the same
// layout works at any chart size. House 1 (top diamond) is always the lagna;
// houses progress counter-clockwise.
const NORTH_HOUSE_FRAC = [
  null,
  {fx:1/2,  fy:1/4 },     // H1  — top diamond
  {fx:1/4,  fy:1/12},     // H2  — top-left triangle
  {fx:1/12, fy:1/4 },     // H3  — left-top wedge
  {fx:1/4,  fy:1/2 },     // H4  — left diamond
  {fx:1/12, fy:3/4 },     // H5  — left-bottom wedge
  {fx:1/4,  fy:11/12},    // H6  — bottom-left triangle
  {fx:1/2,  fy:3/4 },     // H7  — bottom diamond
  {fx:3/4,  fy:11/12},    // H8  — bottom-right triangle
  {fx:11/12,fy:3/4 },     // H9  — right-bottom wedge
  {fx:3/4,  fy:1/2 },     // H10 — right diamond
  {fx:11/12,fy:1/4 },     // H11 — right-top wedge
  {fx:3/4,  fy:1/12},     // H12 — top-right triangle
];

// Port of renderNorthChart from assets/js/chart.js. Colours + fonts are baked
// in as presentation attributes so the SVG renders identically inside the
// PDF whether or not the page CSS has loaded.
function northChartSvg(houses, _centerLabelIgnored) {
  const SIZE = 360, MID = SIZE / 2, Q = SIZE / 4;
  const C = {
    paper:'#fbf3dc', burgundy:'#7c1b1f', burgundySoft:'#a44a4d',
    ink:'#4a1416', saffronSoft:'#fae39a', terracotta:'#d97c1f',
  };
  const FONT_SERIF = "'Noto Serif Sinhala',Georgia,serif";
  const FONT_DISP  = "'Cinzel','Noto Sans Sinhala',serif";
  const baseFont   = 10;

  function cellContent(cx, cy, signName, planets, isLagna) {
    const tokens = planets.map(p => PLANET_ABBR[p] || p);
    const lines = [signName, ...tokens];
    const fontSize = lines.length > 5 ? baseFont - 1 : baseFont;
    const lineH = fontSize + 2;
    const totalH = lines.length * lineH;
    const startY = cy - totalH / 2 + fontSize;
    return lines.map((line, i) => {
      const y = (startY + i * lineH).toFixed(1);
      const isHead = i === 0;
      const fill = isHead ? (isLagna ? C.terracotta : C.burgundy) : C.ink;
      const weight = isHead ? '600' : '400';
      return `<text x="${cx.toFixed(1)}" y="${y}" text-anchor="middle" font-size="${fontSize}" font-weight="${weight}" font-family="${FONT_SERIF}" fill="${fill}">${esc(line)}</text>`;
    }).join('');
  }

  let cellsSvg = '';
  houses.forEach(h => {
    const pos = NORTH_HOUSE_FRAC[h.number];
    cellsSvg += cellContent(pos.fx * SIZE, pos.fy * SIZE, siSign(h.sign), h.planets || [], h.number === 1);
  });

  const lagnaBg = `<path d="M ${MID},0 L ${MID + Q},${Q} L ${MID},${MID} L ${MID - Q},${Q} Z" fill="${C.saffronSoft}" opacity="0.55" />`;
  const geom = `
    <rect x="0.8" y="0.8" width="${SIZE - 1.6}" height="${SIZE - 1.6}" rx="2" fill="none" stroke="${C.burgundy}" stroke-width="1.6" />
    <line x1="0" y1="0" x2="${SIZE}" y2="${SIZE}" stroke="${C.burgundySoft}" stroke-width="0.8" />
    <line x1="${SIZE}" y1="0" x2="0" y2="${SIZE}" stroke="${C.burgundySoft}" stroke-width="0.8" />
    <path d="M ${MID},0 L ${SIZE},${MID} L ${MID},${SIZE} L 0,${MID} Z" fill="none" stroke="${C.burgundy}" stroke-width="1.2" />`;
  const lagnaTag = `<text x="${MID}" y="${(SIZE * 0.04).toFixed(1)}" text-anchor="middle" font-family="${FONT_DISP}" font-size="${baseFont - 1}" font-weight="700" fill="${C.terracotta}" letter-spacing="0.5">ල</text>`;

  return `<svg class="vedic-chart" viewBox="0 0 ${SIZE} ${SIZE}" xmlns="http://www.w3.org/2000/svg" role="img">
    <rect width="${SIZE}" height="${SIZE}" rx="8" fill="${C.paper}" />
    ${lagnaBg}
    ${geom}
    ${lagnaTag}
    ${cellsSvg}
  </svg>`;
}

// Chart wrappers ------------------------------------------------------------

function rasiChartSvg(chart) {
  return northChartSvg(chart.houses, 'D1');
}
function navamsaChartSvg(chart) {
  return northChartSvg(chart.navamsa.houses, 'D9');
}
function vargaChartSvg(varga) {
  return northChartSvg(varga.houses, varga.name);
}

// The Moon-chart and Sun-chart are the rasi placements re-centred on the
// Moon / Sun sign as lagna — standard reference charts.
function planetSignIndex(chart, name) {
  return chart.planets.find(p => p.name === name)?.signIndex ?? chart.lagna.signIndex;
}
// Rotate the houses array so a different sign becomes house 1. Used for the
// Chandra (Moon) and Surya (Sun) charts — the rasi chart re-centred on
// those planets so they sit at "lagna". Re-numbers houses 1..12.
function rotateHouses(houses, newH1SignIdx) {
  const start = houses.findIndex(h => h.signIndex === newH1SignIdx);
  if (start === -1) return houses;
  return houses.slice(start).concat(houses.slice(0, start))
    .map((h, i) => ({ ...h, number: i + 1 }));
}
function chandraChartSvg(chart) {
  return northChartSvg(rotateHouses(chart.houses, planetSignIndex(chart, 'Moon')), 'චන්ද්‍ර');
}
function suryaChartSvg(chart) {
  return northChartSvg(rotateHouses(chart.houses, planetSignIndex(chart, 'Sun')), 'සූර්ය');
}

// Resolve a varga code to its { houses, lagnaIdx } drawing data. D1 + D9
// come off the chart object; everything else from the prebuilt vargas map.
function vargaDrawData(chart, vargas, code) {
  if (code === 'D1') return { houses: chart.houses, lagnaIdx: chart.lagna.signIndex };
  if (code === 'D9') return { houses: chart.navamsa.houses, lagnaIdx: chart.navamsa.lagna.signIndex };
  const v = vargas[code];
  return { houses: v.houses, lagnaIdx: v.lagna.signIndex };
}

// All 16 Shodasavarga charts as a wrapping grid. Each varga's houses are
// already pre-rotated to put its lagna at H1, so northChartSvg can render
// them directly.
function allVargaChartsGrid(chart, vargas) {
  const cells = VARGA_ORDER.map(code => {
    const d = vargaDrawData(chart, vargas, code);
    return chartCell(northChartSvg(d.houses, code), VARGA_LABELS[code]);
  }).join('');
  return `<div class="varga-grid">${cells}</div>`;
}

function chartCell(svg, caption) {
  return `<div class="diagram-cell">${svg}<div class="diagram-caption">${esc(caption)}</div></div>`;
}

// ------------------------------------------------------------- tables ------

function planetTable(chart) {
  const rows = chart.planets.map(p => `<tr>
    <td>${esc(siPlanet(p.name))}${p.retrograde ? ' <span class="retro">℞</span>' : ''}</td>
    <td>${esc(siSign(p.sign))}</td>
    <td>${esc(p.degreeFmt)}</td>
    <td>${esc(siNak(p.nakshatra))}</td>
    <td>${p.pada}</td>
    <td>${esc(siSign(p.navamsaSign))}</td>
  </tr>`).join('');
  return `<div class="diagram-table-h">ග්‍රහ පිහිටීම්</div>
  <table class="report-table"><thead><tr>
    <th>ග්‍රහයා</th><th>රාශිය</th><th>අංශක</th><th>නක්ෂත්‍රය</th><th>පාදය</th><th>නවාංශකය</th>
  </tr></thead><tbody>${rows}</tbody></table>`;
}

function housesTable(chart) {
  const rows = chart.houses.map(h => {
    const occ = h.planets.map(siPlanet).map(esc).join(', ') || '—';
    return `<tr><td>${h.number}</td><td>${esc(siSign(h.sign))}</td><td>${esc(siPlanet(SIGN_LORDS[h.signIndex]))}</td><td>${occ}</td></tr>`;
  }).join('');
  return `<div class="diagram-table-h">ද්වාදශ භාවයන් (පූර්ණ රාශි)</div>
  <table class="report-table"><thead><tr>
    <th>භාවය</th><th>රාශිය</th><th>අධිපති</th><th>ග්‍රහයෝ</th>
  </tr></thead><tbody>${rows}</tbody></table>`;
}

function mahadashaTable(chart) {
  const rows = chart.dasha.map(d => `<tr>
    <td>${esc(siPlanet(d.lord))}</td><td>${esc(d.start)}</td><td>${esc(d.end)}</td><td>${d.years}</td>
  </tr>`).join('');
  return `<div class="diagram-table-h">විම්ශෝත්තරී මහා දශා</div>
  <table class="report-table"><thead><tr>
    <th>මහා දශාධිපති</th><th>ආරම්භය</th><th>අවසානය</th><th>වර්ෂ</th>
  </tr></thead><tbody>${rows}</tbody></table>`;
}

function currentDashaTable(chart) {
  const today = asOfDate();
  const cur = currentDasha(chart.dasha, today);
  if (!cur) return '';
  const ads = currentMahadashaAntardashas(chart.dasha, today) || [];

  const lvlRow = (label, d) =>
    `<tr><td>${esc(label)}</td><td>${esc(siPlanet(d.lord))}</td><td>${esc(d.start)}</td><td>${esc(d.end)}</td></tr>`;
  const summary = `<div class="diagram-table-h">වර්තමානයේ ක්‍රියාත්මක දශා (${esc(today.toISOString().slice(0,10))})</div>
  <table class="report-table"><thead><tr>
    <th>මට්ටම</th><th>අධිපති</th><th>ආරම්භය</th><th>අවසානය</th>
  </tr></thead><tbody>
    ${lvlRow('මහා දශාව', cur.maha)}
    ${lvlRow('අන්තර් දශාව', cur.antar)}
    ${lvlRow('ප්‍රත්‍යන්තර් දශාව', cur.pratyantar)}
  </tbody></table>`;

  const adRows = ads.map(a =>
    `<tr class="${a.isCurrent ? 'dasha-now-row' : ''}">
      <td class="${a.isCurrent ? 'is-current' : ''}">${esc(siPlanet(a.lord))}</td>
      <td>${esc(a.start)}</td><td>${esc(a.end)}</td><td>${a.years}</td>
    </tr>`).join('');
  const adTable = `<div class="diagram-table-h">වර්තමාන මහා දශාවේ අන්තර් දශා</div>
  <table class="report-table"><thead><tr>
    <th>අන්තර්දශාධිපති</th><th>ආරම්භය</th><th>අවසානය</th><th>වර්ෂ</th>
  </tr></thead><tbody>${adRows}</tbody></table>`;

  return summary + adTable;
}

// Varga summary: planet × varga grid of signs, for all 16 charts. Split
// into two tables of eight columns each so it stays legible on A4 portrait.
function vargaSummaryTables(chart, vargas) {
  const order = ['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'];
  const signFor = (code, name) => {
    if (code === 'D1') return chart.planets.find(p => p.name === name)?.sign;
    if (code === 'D9') return chart.planets.find(p => p.name === name)?.navamsaSign;
    return vargas[code].planets.find(p => p.name === name)?.sign;
  };
  const half = (codes, title) => {
    const rows = order.map(name =>
      `<tr><td>${esc(siPlanet(name))}</td>${codes.map(c => `<td>${esc(siSign(signFor(c, name)))}</td>`).join('')}</tr>`,
    ).join('');
    return `<div class="diagram-table-h">${esc(title)}</div>
    <table class="report-table varga-summary"><thead><tr>
      <th>ග්‍රහයා</th>${codes.map(c => `<th>${c}</th>`).join('')}
    </tr></thead><tbody>${rows}</tbody></table>`;
  };
  return half(VARGA_ORDER.slice(0, 8),  'වර්ග අනුව ග්‍රහ රාශි — I')
       + half(VARGA_ORDER.slice(8, 16), 'වර්ග අනුව ග්‍රහ රාශි — II');
}

// One antardasha table per mahadasha — the full life-period rulership list.
function fullDashaTables(chart) {
  return fullDashaTree(chart).map(md => {
    const rows = md.antardashas.map(a =>
      `<tr><td>${esc(siPlanet(a.lord))}</td><td>${esc(a.start)}</td><td>${esc(a.end)}</td><td>${a.years}</td></tr>`,
    ).join('');
    return `<div class="diagram-table-h">${esc(siPlanet(md.lord))} මහා දශාව — අන්තර් දශා (${esc(md.start)} → ${esc(md.end)})</div>
    <table class="report-table"><thead><tr>
      <th>අන්තර්දශාධිපති</th><th>ආරම්භය</th><th>අවසානය</th><th>වර්ෂ</th>
    </tr></thead><tbody>${rows}</tbody></table>`;
  }).join('');
}

// ------------------------------------------------------ porondam -----------

// Ashta Kuta scorecard for the porondam (couple) report. Reads the
// computePorondam() result hung on the composite chart (chart.porondam).
function porondamKutaTable(porondam, nameA, nameB) {
  if (!porondam || !Array.isArray(porondam.kutas)) return '';
  const KL = {
    varna:'වර්ණ', vashya:'වශ්‍ය', tara:'තාරා (දින)', yoni:'යෝනි',
    maitri:'ග්‍රහ මෛත්‍රී', gana:'ගණ', bhakoot:'භකූට (රාශි)', nadi:'නාඩි',
  };
  const VK = {
    excellent:'ඉතා හොඳ ගැළපීමක්', verygood:'හොඳ ගැළපීමක්',
    acceptable:'පිළිගත හැකි ගැළපීමක්', notrecommended:'අවධානයෙන් සැලකිය යුතු ගැළපීමක්',
  };
  const moons = porondam.moons || {};
  const cell = (k, who) => {
    const m = moons[who] || {};
    switch (k.key) {
      case 'tara':    return who === 'a' ? (k.forward?.name || '') : (k.backward?.name || '');
      case 'bhakoot': return m.sign ? esc(siSign(m.sign)) : (k.pair || '');
      default:        return k[who] != null ? esc(String(k[who])) : (m.sign ? esc(siSign(m.sign)) : '');
    }
  };
  const rows = porondam.kutas.map(k => `<tr>
    <td>${esc(KL[k.key] || k.key)}</td>
    <td>${cell(k, 'a')}</td>
    <td>${cell(k, 'b')}</td>
    <td>${k.score} / ${k.max}</td>
  </tr>`).join('');
  return `<div class="diagram-table-h">අෂ්ට කූට පොරොන්දම් — ලකුණු ${porondam.total} / ${porondam.max || 36}</div>
  <table class="report-table"><thead><tr>
    <th>කූටය</th><th>${esc(nameA || 'පළමු අය')}</th><th>${esc(nameB || 'දෙවැනි අය')}</th><th>ලකුණු</th>
  </tr></thead><tbody>${rows}
    <tr class="dasha-now-row"><td>එකතුව</td><td>—</td><td>—</td><td>${porondam.total} / ${porondam.max || 36}</td></tr>
  </tbody></table>
  <div class="diagram-table-h">නිගමනය — ${esc(VK[porondam.verdict] || porondam.verdict || '')}</div>`;
}

// A pair of charts (person A | person B) drawn side by side with name captions.
function chartPair(chart, svgFn, suffix) {
  const b = chart.partner;
  if (!b) return '';
  const a = `${chart.name || 'පළමු අය'} — ${suffix}`;
  const bl = `${b.name || 'දෙවැනි අය'} — ${suffix}`;
  return `<div class="diagram-pair">${chartCell(svgFn(chart), a)}${chartCell(svgFn(b), bl)}</div>`;
}

// ------------------------------------------------------ chapter mapping ----

function wrap(parts) {
  const body = parts.filter(Boolean).join('\n');
  return body ? `<div class="report-diagrams">${body}</div>` : '';
}

// Return the deterministic charts + tables HTML for a chapter, or '' if the
// chapter has none. Called by the writer to inject into the chapter body.
function diagramsFor(chapterId, chart) {
  switch (chapterId) {
    case 'glance':
      return wrap([
        `<div class="diagram-quad">
           ${chartCell(rasiChartSvg(chart),   'රාශි කොටුව (D1)')}
           ${chartCell(navamsaChartSvg(chart),'නවාංශක කොටුව (D9)')}
           ${chartCell(chandraChartSvg(chart),'චන්ද්‍ර කොටුව')}
           ${chartCell(suryaChartSvg(chart),  'සූර්ය කොටුව')}
         </div>`,
        planetTable(chart),
        housesTable(chart),
      ]);
    case 'houses':
      return wrap([housesTable(chart)]);
    case 'navamsa':
      return wrap([
        `<div class="diagram-single">${chartCell(navamsaChartSvg(chart), 'නවාංශක කොටුව (D9)')}</div>`,
      ]);
    case 'vargas': {
      const vargas = buildAllVargas(chart);
      return wrap([
        allVargaChartsGrid(chart, vargas),
        vargaSummaryTables(chart, vargas),
      ]);
    }
    case 'dasha-intro':
      return wrap([mahadashaTable(chart)]);
    case 'dasha-walk':
      return wrap([fullDashaTables(chart)]);
    case 'current':
      return wrap([currentDashaTable(chart)]);
    // Brief-report chapters reuse existing table builders.
    case 'positions':
      return wrap([planetTable(chart)]);
    case 'dasha-brief':
      return wrap([currentDashaTable(chart), mahadashaTable(chart)]);
    // Porondam (couple) report chapters — read chart.partner + chart.porondam.
    case 'por-charts':
      return wrap([
        chartPair(chart, rasiChartSvg, 'රාශි (D1)'),
        chartPair(chart, chandraChartSvg, 'චන්ද්‍ර කොටුව'),
      ]);
    case 'por-ashtakuta':
      return wrap([porondamKutaTable(chart.porondam, chart.name, chart.partner?.name)]);
    case 'por-navamsa':
      return wrap([chartPair(chart, navamsaChartSvg, 'නවාංශක (D9)')]);
    default:
      return '';
  }
}

module.exports = {
  diagramsFor,
  // exported for potential reuse / testing
  rasiChartSvg, navamsaChartSvg, vargaChartSvg, chandraChartSvg, suryaChartSvg,
  allVargaChartsGrid, vargaSummaryTables, fullDashaTables,
  planetTable, housesTable, mahadashaTable, currentDashaTable,
  porondamKutaTable, chartPair,
};
