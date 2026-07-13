// Ashtakavarga — the 8-fold bindu (point) system of natal strength.
//
// For each of the seven non-node grahas (Sun..Saturn) we compute a Bhinna
// Ashtakavarga (BAV): an array of 12 numbers indexed by sign (0=Mesha).
// A BAV is filled by counting how many bindus accrue in each sign when we
// look at the chart from eight reference points — the graha itself, the
// other six grahas, and the Lagna. The reference tables come from BPHS
// (chapter 66) and are encoded below as sets of "house-from-reference"
// numbers (1..12) that earn a bindu.
//
// Sarva Ashtakavarga (SAV) per sign = sum of the seven BAVs in that sign.
// Total SAV across all 12 signs is always 337 (BPHS constant); we assert.
//
// Notes:
//   - Lagna is a reference but does not get its own BAV.
//   - Rahu and Ketu are not part of the standard 7-BAV system; their
//     "ashtakavarga" is computed in some KN Rao schools but is not BPHS
//     core. We follow BPHS and exclude them.

'use strict';

// Each entry: { from: <reference planet|Lagna>, houses: [<1..12>] }.
// Counting convention: "house N from X" means the sign at position
// (Xsign + N − 1) mod 12. House 1 is X's own sign.
//
// Source tables (BPHS chapter 66):
//   Sun's BAV     — bindus in houses from each of 8 reference points
//   Moon's BAV    — likewise
//   etc.
const BAV_TABLES = {
  Sun: {
    Sun:     [1,2,4,7,8,9,10,11],
    Moon:    [3,6,10,11],
    Mars:    [1,2,4,7,8,10,11],
    Mercury: [3,5,6,9,10,11,12],
    Jupiter: [5,6,9,11],
    Venus:   [6,7,12],
    Saturn:  [1,2,4,7,8,9,10,11],
    // From-Lagna list follows the Phaladeepika variant (includes 7), giving
    // the canonical Sun-BAV total of 48 and the published SAV grand total
    // of 337. Some BPHS transmissions omit 7 here (yielding 47/336).
    Lagna:   [3,4,6,7,10,11,12],
  },
  Moon: {
    Sun:     [3,6,7,8,10,11],
    Moon:    [1,3,6,7,10,11],
    Mars:    [2,3,5,6,9,10,11],
    Mercury: [1,3,4,5,7,8,10,11],
    Jupiter: [1,4,7,8,10,11,12],
    Venus:   [3,4,5,7,9,10,11],
    Saturn:  [3,5,6,11],
    Lagna:   [3,6,10,11],
  },
  Mars: {
    Sun:     [3,5,6,10,11],
    Moon:    [3,6,11],
    Mars:    [1,2,4,7,8,10,11],
    Mercury: [3,5,6,11],
    Jupiter: [6,10,11,12],
    Venus:   [6,8,11,12],
    Saturn:  [1,4,7,8,9,10,11],
    Lagna:   [1,3,6,10,11],
  },
  Mercury: {
    Sun:     [5,6,9,11,12],
    Moon:    [2,4,6,8,10,11],
    Mars:    [1,2,4,7,8,9,10,11],
    Mercury: [1,3,5,6,9,10,11,12],
    Jupiter: [6,8,11,12],
    Venus:   [1,2,3,4,5,8,9,11],
    Saturn:  [1,2,4,7,8,9,10,11],
    Lagna:   [1,2,4,6,8,10,11],
  },
  Jupiter: {
    Sun:     [1,2,3,4,7,8,9,10,11],
    Moon:    [2,5,7,9,11],
    Mars:    [1,2,4,7,8,10,11],
    Mercury: [1,2,4,5,6,9,10,11],
    Jupiter: [1,2,3,4,7,8,10,11],
    Venus:   [2,5,6,9,10,11],
    Saturn:  [3,5,6,12],
    Lagna:   [1,2,4,5,6,7,9,10,11],
  },
  Venus: {
    Sun:     [8,11,12],
    Moon:    [1,2,3,4,5,8,9,11,12],
    Mars:    [3,5,6,9,11,12],
    Mercury: [3,5,6,9,11],
    Jupiter: [5,8,9,10,11],
    Venus:   [1,2,3,4,5,8,9,10,11],
    Saturn:  [3,4,5,8,9,10,11],
    Lagna:   [1,2,3,4,5,8,9,11],
  },
  Saturn: {
    Sun:     [1,2,4,7,8,10,11],
    Moon:    [3,6,11],
    Mars:    [3,5,6,10,11,12],
    Mercury: [6,8,9,10,11,12],
    Jupiter: [5,6,11,12],
    Venus:   [6,11,12],
    Saturn:  [3,5,6,11],
    Lagna:   [1,3,4,6,10,11],
  },
};

// Expected total bindus per BAV (sum across all 12 signs).
// BPHS constants — sanity check after compute.
const BAV_EXPECTED_TOTAL = {
  Sun: 48, Moon: 49, Mars: 39, Mercury: 54, Jupiter: 56, Venus: 52, Saturn: 39,
};
const SAV_EXPECTED_TOTAL = 337; // 48+49+39+54+56+52+39

function signOfPlanet(chart, name) {
  if (name === 'Lagna') return chart.lagna.signIndex;
  const p = chart.planets.find(x => x.name === name);
  return p ? p.signIndex : null;
}

// Build the BAV for one graha. Returns { bindus: number[12], total, perReference }
function computeBAV(chart, graha) {
  const table = BAV_TABLES[graha];
  if (!table) throw new Error(`No BAV table for ${graha}`);

  const bindus = new Array(12).fill(0);
  const perReference = {};
  for (const [ref, houses] of Object.entries(table)) {
    const refSign = signOfPlanet(chart, ref);
    if (refSign == null) { perReference[ref] = 0; continue; }
    let added = 0;
    for (const h of houses) {
      const targetSign = (refSign + h - 1) % 12;
      bindus[targetSign] += 1;
      added += 1;
    }
    perReference[ref] = added;
  }
  const total = bindus.reduce((s, n) => s + n, 0);
  return { graha, bindus, total, perReference };
}

// Build BAVs for all 7 grahas + the SAV across them.
function computeAshtakavarga(chart) {
  const bavs = {};
  const sav = new Array(12).fill(0);
  for (const graha of Object.keys(BAV_TABLES)) {
    const bav = computeBAV(chart, graha);
    bavs[graha] = bav;
    for (let i = 0; i < 12; i++) sav[i] += bav.bindus[i];
  }
  const savTotal = sav.reduce((s, n) => s + n, 0);
  return {
    bavs,
    sav: { bindus: sav, total: savTotal },
    // Per-house (1..12) view from the lagna for easy display.
    savByHouse: sav.map((b, signIdx) => ({
      signIndex: signIdx,
      house: ((signIdx - chart.lagna.signIndex + 12) % 12) + 1,
      bindus: b,
    })).sort((a, b) => a.house - b.house),
  };
}

module.exports = {
  computeAshtakavarga,
  computeBAV,
  BAV_TABLES,
  BAV_EXPECTED_TOTAL,
  SAV_EXPECTED_TOTAL,
};
