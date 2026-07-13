// Extra chart computations for the report generator:
//   - Divisional charts (vargas) — D3, D7, D10, D12, D60 (D9 already in vedic.js)
//   - Current dasha lookup — for a given as-of date, find mahadasha +
//     antardasha + pratyantar from the chart's dasha sequence.
//
// Conventions follow Brihat Parashara Hora Shastra. Standard (non-KN-Rao
// shashtiamsa) varga rules.

'use strict';

const { SIGNS } = require('../vedic.js');

// Dasha lord cycle and total years (mirrors vedic.js).
const DASHA_ORDER = ['Ketu','Venus','Sun','Moon','Mars','Rahu','Jupiter','Saturn','Mercury'];
const DASHA_YEARS = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7,
  Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
};
const DASHA_TOTAL = 120;

const isOddSign = i => i % 2 === 0; // sign indices 0,2,4,...=Aries,Gem,Leo,...
const quality   = i => i % 3;       // 0=movable, 1=fixed, 2=dual
const element   = i => i % 4;       // 0=fire, 1=earth, 2=air, 3=water

// ---------------------------------------------------- divisional charts ----

// D3 Drekkana — each sign into 3 parts of 10°. All signs: pada-1 = same
// sign; pada-2 = 5th from it; pada-3 = 9th from it (trinal sign).
function drekkanaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 10);
  const offsets = [0, 4, 8]; // 1st, 5th, 9th from itself (counted forward)
  return (signIdx + offsets[padIdx]) % 12;
}

// D7 Saptamsha — each sign into 7 parts of 30/7 ≈ 4.286°.
//   Odd signs: 1st saptamsha = same sign; increases forward.
//   Even signs: 1st saptamsha = 7th from itself; increases forward.
function saptamshaSign(signIdx, degInSign) {
  const partWidth = 30 / 7;
  const padIdx = Math.floor(degInSign / partWidth);
  const start = isOddSign(signIdx) ? signIdx : (signIdx + 6) % 12;
  return (start + padIdx) % 12;
}

// D10 Dashamsha — each sign into 10 parts of 3°.
//   Odd signs: 1st dashamsha = same sign.
//   Even signs: 1st dashamsha = 9th from itself.
function dashamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 3);
  const start = isOddSign(signIdx) ? signIdx : (signIdx + 8) % 12;
  return (start + padIdx) % 12;
}

// D12 Dwadashamsha — each sign into 12 parts of 2.5°. Always starts from
// the same sign and runs forward.
function dwadashamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 2.5);
  return (signIdx + padIdx) % 12;
}

// D60 Shashtiamsha — each sign into 60 parts of 0.5°. Standard convention:
// for odd signs, 1st part = same sign and runs forward; for even signs,
// 1st part = 7th from itself and runs forward. (We use the simple Parashari
// rule rather than KN Rao's 'devata' table — this is a positional varga
// for the report, not a fine-grained predictive overlay.)
function shashtiamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 0.5);
  const start = isOddSign(signIdx) ? signIdx : (signIdx + 6) % 12;
  return (start + padIdx) % 12;
}

// D2 Hora — sign halved at 15°. Odd signs: 1st half = Leo (Sun's hora),
// 2nd half = Cancer (Moon's hora). Even signs: the reverse.
function horaSign(signIdx, degInSign) {
  const firstHalf = degInSign < 15;
  if (isOddSign(signIdx)) return firstHalf ? 4 : 3;
  return firstHalf ? 3 : 4;
}

// D4 Chaturthamsha — each sign into 4 parts of 7.5°. Parts fall on the
// sign itself and its three kendras (4th, 7th, 10th from it).
function chaturthamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 7.5);
  return (signIdx + padIdx * 3) % 12;
}

// D16 Shodashamsha (Kalamsa) — 16 parts of 1.875°. Movable signs start the
// series from Aries, fixed from Leo, dual from Sagittarius; runs forward.
function shodashamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / (30 / 16));
  const start = [0, 4, 8][quality(signIdx)];
  return (start + padIdx) % 12;
}

// D20 Vimsamsha — 20 parts of 1.5°. Movable start from Aries, fixed from
// Sagittarius, dual from Leo; runs forward.
function vimsamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 1.5);
  const start = [0, 8, 4][quality(signIdx)];
  return (start + padIdx) % 12;
}

// D24 Chaturvimsamsha (Siddhamsa) — 24 parts of 1.25°. Odd signs start the
// series from Leo, even signs from Cancer; runs forward.
function chaturvimsamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 1.25);
  const start = isOddSign(signIdx) ? 4 : 3;
  return (start + padIdx) % 12;
}

// D27 Saptavimsamsha (Bhamsa / Nakshatramsa) — 27 parts of 30/27°. Fire
// signs start from Aries, earth from Cancer, air from Libra, water from
// Capricorn; runs forward.
function bhamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / (30 / 27));
  const start = [0, 3, 6, 9][element(signIdx)];
  return (start + padIdx) % 12;
}

// D30 Trimsamsha — unequal divisions ruled by the five non-luminary
// planets. Odd signs: 0–5° Mars→Aries, 5–10° Saturn→Aquarius,
// 10–18° Jupiter→Sagittarius, 18–25° Mercury→Gemini, 25–30° Venus→Libra.
// Even signs run the same five rulers in reverse, into their other signs.
function trimsamshaSign(signIdx, degInSign) {
  if (isOddSign(signIdx)) {
    if (degInSign < 5)  return 0;   // Mars   → Aries
    if (degInSign < 10) return 10;  // Saturn → Aquarius
    if (degInSign < 18) return 8;   // Jupiter→ Sagittarius
    if (degInSign < 25) return 2;   // Mercury→ Gemini
    return 6;                       // Venus  → Libra
  }
  if (degInSign < 5)  return 1;     // Venus  → Taurus
  if (degInSign < 12) return 5;     // Mercury→ Virgo
  if (degInSign < 20) return 11;    // Jupiter→ Pisces
  if (degInSign < 25) return 9;     // Saturn → Capricorn
  return 7;                         // Mars   → Scorpio
}

// D40 Khavedamsha (Swavedamsa) — 40 parts of 0.75°. Odd signs start from
// Aries, even signs from Libra; runs forward.
function khavedamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / 0.75);
  const start = isOddSign(signIdx) ? 0 : 6;
  return (start + padIdx) % 12;
}

// D45 Akshavedamsha — 45 parts of 30/45°. Movable signs start from Aries,
// fixed from Leo, dual from Sagittarius; runs forward.
function akshavedamshaSign(signIdx, degInSign) {
  const padIdx = Math.floor(degInSign / (30 / 45));
  const start = [0, 4, 8][quality(signIdx)];
  return (start + padIdx) % 12;
}

const VARGA_FUNCS = {
  D2:  horaSign,
  D3:  drekkanaSign,
  D4:  chaturthamshaSign,
  D7:  saptamshaSign,
  D10: dashamshaSign,
  D12: dwadashamshaSign,
  D16: shodashamshaSign,
  D20: vimsamshaSign,
  D24: chaturvimsamshaSign,
  D27: bhamshaSign,
  D30: trimsamshaSign,
  D40: khavedamshaSign,
  D45: akshavedamshaSign,
  D60: shashtiamshaSign,
};

// The standard Shodasavarga set, in display order. D1 (rasi) and D9
// (navamsa) live on the chart object already; the rest come from
// buildAllVargas. Together these 16 are the columns of the summary table.
const VARGA_ORDER = ['D1','D2','D3','D4','D7','D9','D10','D12','D16','D20','D24','D27','D30','D40','D45','D60'];

// Build one varga chart from the planet list + ascendant longitude. Returns
// `{ lagna: { signIndex, sign }, houses: [...12], planets: [...] }` shaped
// like the existing rasi/navamsa output.
function buildVarga(name, planets, ascSidereal) {
  const fn = VARGA_FUNCS[name];
  if (!fn) throw new Error(`Unknown varga ${name}`);

  const ascSignIdx = Math.floor(ascSidereal / 30);
  const ascDegInSign = ascSidereal - ascSignIdx * 30;
  const lagnaIdx = fn(ascSignIdx, ascDegInSign);

  const placedPlanets = planets.map(p => {
    const idx = fn(p.signIndex, p.degreeInSign);
    return {
      name: p.name,
      sign: SIGNS[idx],
      signIndex: idx,
      retrograde: !!p.retrograde,
    };
  });

  const houses = [];
  for (let i = 0; i < 12; i++) {
    const idx = (lagnaIdx + i) % 12;
    houses.push({
      number: i + 1,
      sign: SIGNS[idx],
      signIndex: idx,
      planets: placedPlanets.filter(p => p.signIndex === idx).map(p => p.name),
    });
  }

  return {
    name,
    lagna: { sign: SIGNS[lagnaIdx], signIndex: lagnaIdx },
    houses,
    planets: placedPlanets,
  };
}

// Build all the divisional charts the report needs (every Shodasavarga
// except D1 + D9, which are already on the chart object).
function buildAllVargas(chart) {
  const out = {};
  for (const name of Object.keys(VARGA_FUNCS)) {
    out[name] = buildVarga(name, chart.planets, chart.lagna.siderealLon);
  }
  return out;
}

// ---------------------------------------------------- current dasha --------

const MS_PER_YEAR = 365.25 * 86400000;

// Walk a mahadasha period and produce the antardasha sub-periods. The same
// 9 lords cycle in DASHA_ORDER starting from the mahadasha lord. Each
// antardasha length = mahadasha_years × antardasha_lord_years / 120.
function antardashasOf(mdLord, mdStartMs, mdYears) {
  const startIdx = DASHA_ORDER.indexOf(mdLord);
  const out = [];
  let cursor = mdStartMs;
  for (let i = 0; i < 9; i++) {
    const lord = DASHA_ORDER[(startIdx + i) % 9];
    const years = mdYears * DASHA_YEARS[lord] / DASHA_TOTAL;
    const end = cursor + years * MS_PER_YEAR;
    out.push({ lord, startMs: cursor, endMs: end, years });
    cursor = end;
  }
  return out;
}

function pratyantarsOf(adLord, adStartMs, adYears) {
  // Same recursive structure: pratyantar = adYears × pratyantar_lord_years / 120.
  const startIdx = DASHA_ORDER.indexOf(adLord);
  const out = [];
  let cursor = adStartMs;
  for (let i = 0; i < 9; i++) {
    const lord = DASHA_ORDER[(startIdx + i) % 9];
    const years = adYears * DASHA_YEARS[lord] / DASHA_TOTAL;
    const end = cursor + years * MS_PER_YEAR;
    out.push({ lord, startMs: cursor, endMs: end, years });
    cursor = end;
  }
  return out;
}

// Find the mahadasha / antardasha / pratyantar running on `asOfDate`.
// `dashaList` is `chart.dasha` from vedic.js.
// Returns { maha, antar, pratyantar } where each is { lord, start, end }
// (ISO yyyy-mm-dd strings) or null if `asOfDate` is outside the 120-year
// window from birth.
function currentDasha(dashaList, asOfDate) {
  const asOfMs = asOfDate.getTime();

  for (const md of dashaList) {
    const mdStartMs = Date.parse(md.start + 'T00:00:00Z');
    const mdEndMs = Date.parse(md.end + 'T00:00:00Z');
    if (asOfMs < mdStartMs || asOfMs >= mdEndMs) continue;

    const ads = antardashasOf(md.lord, mdStartMs, md.years);
    const ad = ads.find(a => asOfMs >= a.startMs && asOfMs < a.endMs);
    if (!ad) continue;

    const pds = pratyantarsOf(ad.lord, ad.startMs, ad.years);
    const pd = pds.find(p => asOfMs >= p.startMs && asOfMs < p.endMs) || pds[pds.length - 1];

    const fmt = ms => new Date(ms).toISOString().slice(0, 10);
    return {
      maha:       { lord: md.lord, start: md.start, end: md.end, years: md.years },
      antar:      { lord: ad.lord, start: fmt(ad.startMs), end: fmt(ad.endMs), years: +ad.years.toFixed(3) },
      pratyantar: { lord: pd.lord, start: fmt(pd.startMs), end: fmt(pd.endMs), years: +pd.years.toFixed(3) },
    };
  }
  return null;
}

// Produce a flat list of the next N mahadasha-level changes from `asOfDate`
// for the report's "what's coming up" narrative.
function upcomingMahadashas(dashaList, asOfDate, n = 4) {
  const asOfMs = asOfDate.getTime();
  return dashaList
    .filter(md => Date.parse(md.start + 'T00:00:00Z') >= asOfMs)
    .slice(0, n)
    .map(md => ({ lord: md.lord, start: md.start, end: md.end, years: md.years }));
}

// All nine pratyantar sub-periods of the *currently running* antardasha.
// Used by the "current" chapter to show the next ~months' rulership flavour
// at the finest reliable granularity. Returns null if asOfDate is outside
// the 120-year window from birth.
function currentAntardashaPratyantars(dashaList, asOfDate) {
  const cur = currentDasha(dashaList, asOfDate);
  if (!cur) return null;
  const md = dashaList.find(d => d.lord === cur.maha.lord && d.start === cur.maha.start);
  if (!md) return null;
  const mdStartMs = Date.parse(md.start + 'T00:00:00Z');
  const ad = antardashasOf(md.lord, mdStartMs, md.years)
    .find(a => a.lord === cur.antar.lord
            && new Date(a.startMs).toISOString().slice(0, 10) === cur.antar.start);
  if (!ad) return null;
  const pds = pratyantarsOf(ad.lord, ad.startMs, ad.years);
  const fmt = ms => new Date(ms).toISOString().slice(0, 10);
  return pds.map(p => ({
    lord: p.lord,
    start: fmt(p.startMs),
    end: fmt(p.endMs),
    years: +p.years.toFixed(3),
    isCurrent: p.lord === cur.pratyantar.lord && fmt(p.startMs) === cur.pratyantar.start,
  }));
}

// Produce all antardashas of the *currently running* mahadasha — useful for
// a "what to expect over the next ~years" sub-section.
function currentMahadashaAntardashas(dashaList, asOfDate) {
  const cur = currentDasha(dashaList, asOfDate);
  if (!cur) return null;
  const md = dashaList.find(d => d.lord === cur.maha.lord && d.start === cur.maha.start);
  if (!md) return null;
  const mdStartMs = Date.parse(md.start + 'T00:00:00Z');
  const ads = antardashasOf(md.lord, mdStartMs, md.years);
  const fmt = ms => new Date(ms).toISOString().slice(0, 10);
  return ads.map(a => ({
    lord: a.lord,
    start: fmt(a.startMs),
    end: fmt(a.endMs),
    years: +a.years.toFixed(3),
    isCurrent: a.lord === cur.antar.lord && fmt(a.startMs) === cur.antar.start,
  }));
}

// Full Vimshottari tree: every mahadasha with its nine antardashas and
// their date ranges. This is the report's "life-period rulership" reference
// — the equivalent of the multi-page dasha listing in the sample report.
function fullDashaTree(chart) {
  const fmt = ms => new Date(ms).toISOString().slice(0, 10);
  return chart.dasha.map(md => {
    const mdStartMs = Date.parse(md.start + 'T00:00:00Z');
    const ads = antardashasOf(md.lord, mdStartMs, md.years);
    return {
      lord: md.lord,
      start: md.start,
      end: md.end,
      years: md.years,
      antardashas: ads.map(a => ({
        lord: a.lord,
        start: fmt(a.startMs),
        end: fmt(a.endMs),
        years: +a.years.toFixed(2),
      })),
    };
  });
}

module.exports = {
  buildVarga,
  buildAllVargas,
  VARGA_ORDER,
  currentDasha,
  upcomingMahadashas,
  currentMahadashaAntardashas,
  currentAntardashaPratyantars,
  antardashasOf,
  fullDashaTree,
};
