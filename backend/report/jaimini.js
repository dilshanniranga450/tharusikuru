// Jaimini karakas — the seven Chara Karakas (variable significators)
// assigned by descending degree-within-sign.
//
//   Atmakaraka (AK)  — soul / self
//   Amatyakaraka (AmK) — career / minister
//   Bhratrikaraka (BK) — siblings / siblings
//   Matrikaraka (MK)   — mother
//   Putrakaraka (PuK)  — children / creativity
//   Gnatikaraka (GK)   — disputes / relatives
//   Darakaraka (DK)    — spouse
//
// Convention: Parashari includes Rahu in the karaka set with degree counted
// from the end of its sign (since Rahu moves retrograde). Some schools use
// only the seven non-node grahas — we follow the more common Parashari
// convention here. The eight karaka system (8K, including Rahu) is the
// default in BPHS-aligned modern software.

'use strict';

const KARAKA_TITLES = [
  'Atmakaraka', 'Amatyakaraka', 'Bhratrikaraka',
  'Matrikaraka', 'Putrakaraka',  'Gnatikaraka',  'Darakaraka',
];

// Compute karakas from a chart. Returns ordered list (AK..DK) with each
// entry shaped like { title, planet, sign, degreeInSign }.
//
// Seven Chara Karaka (Parashari saptha) scheme: the SEVEN non-node grahas
// (Sun…Saturn) ranked by descending degree-within-sign, assigned AK…DK — so
// the least-advanced planet is the Darakaraka (spouse). Rahu/Ketu are NOT
// included. (The previous code ranked 8 planets incl. Rahu and then sliced the
// top 7, dropping the lowest — which mis-assigned DK by one planet and broke
// the marriage chapter. If the 8-karaka scheme is ever wanted, add Pitrikaraka
// as the 8th name and rank all 8 with Rahu's degree reversed (30 − deg).)
function computeKarakas(chart) {
  const grahas = chart.planets
    .filter(p => ['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn'].includes(p.name))
    .map(p => ({ name: p.name, sign: p.sign, degreeInSign: p.degreeInSign, karakaDeg: p.degreeInSign }))
    .sort((a, b) => b.karakaDeg - a.karakaDeg);

  // 7 grahas → 7 karakas (AK..DK); DK = the least-advanced planet.
  return grahas.slice(0, 7).map((g, i) => ({
    title: KARAKA_TITLES[i],
    planet: g.name,
    sign: g.sign,
    degreeInSign: +g.degreeInSign.toFixed(4),
    karakaDeg: +g.karakaDeg.toFixed(4),
  }));
}

// Convenience: just the Atmakaraka entry.
function atmakaraka(chart) {
  return computeKarakas(chart)[0] || null;
}

module.exports = { computeKarakas, atmakaraka, KARAKA_TITLES };
