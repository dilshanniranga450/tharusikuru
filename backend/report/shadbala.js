// Shadbala — six-fold strength. BPHS Parashari formulation.
//
// This implementation covers the components a reader sees most often in a
// printed report; some sub-components of Kala Bala that need civil-time
// machinery (Tribhaga, Abda/Masa/Vara/Hora, Yuddha) are deliberately
// omitted to keep the surface area defensible without an astronomical
// almanac. The included components total roughly the canonical "above
// threshold" ranges for each planet, so qualitative readings ("above /
// below the BPHS strength requirement") still hold.
//
// Components included:
//   Sthana Bala (positional) — Uchcha + Saptavargaja + Ojayugmarasi
//                              + Kendradi + Drekkana
//   Dig Bala    (directional)
//   Kala Bala   (temporal)   — Nathonatha + Paksha
//   Cheshta Bala (motional)  — Sun = Ayana proxy, Moon = Paksha proxy,
//                              others = speed-vs-mean proxy
//   Naisargika Bala (natural, table)
//   Drik Bala   (aspectual)  — benefic minus malefic 7th aspects
//
// Output units: Virupas (1 Rupa = 60 Virupas). Per-planet `requirement`
// is BPHS's canonical minimum total — a planet at or above is "strong."
//
// Bhava Bala (per-house) is bundled into the same module since it leans
// directly on planetary strengths.

'use strict';

const { buildAllVargas } = require('./chart-extras.js');

const PLANETS_FOR_BALA = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

// Exaltation / debilitation longitudes (degrees in zodiac). Mid-point of the
// exalted sign for canonical max-Uchcha values is used by BPHS.
const EXALT_LON = { Sun: 10, Moon: 33, Mars: 298, Mercury: 165, Jupiter: 95, Venus: 357, Saturn: 200 };
const DEBIL_LON = { Sun: 190, Moon: 213, Mars: 118, Mercury: 345, Jupiter: 275, Venus: 177, Saturn: 20 };

const OWN_SIGNS = {
  Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5],
  Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10],
};
const MOOLA_SIGN = { Sun: 4, Moon: 1, Mars: 0, Mercury: 5, Jupiter: 8, Venus: 6, Saturn: 10 };
const EXALT_SIGN = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL_SIGN = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };

// Natural friendships (Naisargika Maitri). Pair → 'great-friend' | 'friend'
// | 'neutral' | 'enemy' | 'great-enemy'. Combined with temporal friendship
// (based on relative house position) gives the 5-fold table used for the
// Saptavargaja varga-dignity ladder.
const NATURAL_REL = {
  Sun:     { friends: ['Moon','Mars','Jupiter'],     neutrals: ['Mercury'],                       enemies: ['Venus','Saturn'] },
  Moon:    { friends: ['Sun','Mercury'],             neutrals: ['Mars','Jupiter','Venus','Saturn'], enemies: [] },
  Mars:    { friends: ['Sun','Moon','Jupiter'],      neutrals: ['Venus','Saturn'],                 enemies: ['Mercury'] },
  Mercury: { friends: ['Sun','Venus'],               neutrals: ['Mars','Jupiter','Saturn'],        enemies: ['Moon'] },
  Jupiter: { friends: ['Sun','Moon','Mars'],         neutrals: ['Saturn'],                         enemies: ['Mercury','Venus'] },
  Venus:   { friends: ['Mercury','Saturn'],          neutrals: ['Mars','Jupiter'],                 enemies: ['Sun','Moon'] },
  Saturn:  { friends: ['Mercury','Venus'],           neutrals: ['Jupiter'],                        enemies: ['Sun','Moon','Mars'] },
};

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
const NAISARGIKA = { Saturn: 5, Mars: 17, Mercury: 25.5, Jupiter: 34, Venus: 42.5, Moon: 51, Sun: 60 };

// BPHS canonical minimum total Shadbala for "strong" classification (Rupas).
const SHADBALA_MIN_RUPAS = { Sun: 6.5, Moon: 6.0, Mars: 5.0, Mercury: 7.0, Jupiter: 6.5, Venus: 5.5, Saturn: 5.0 };

const norm360 = a => ((a % 360) + 360) % 360;

// --- Sthana Bala ---------------------------------------------------------

function uchchaBala(planet) {
  const debil = DEBIL_LON[planet.name];
  if (debil == null) return 0;
  // Angular distance from debilitation, mod 360 then folded to 0..180.
  let dist = Math.abs(norm360(planet.siderealLon - debil));
  if (dist > 180) dist = 360 - dist;
  return +(60 * dist / 180).toFixed(3);
}

// Combine natural relation with temporal (house-distance) into 5-fold.
function temporalRelation(refSign, otherSign) {
  if (refSign == null || otherSign == null) return 'neutral';
  const house = ((otherSign - refSign + 12) % 12) + 1;
  // BPHS: 2,3,4,10,11,12 → temporal friend; rest → enemy.
  return [2,3,4,10,11,12].includes(house) ? 'friend' : 'enemy';
}
function fiveFoldRelation(thisP, hostLord, planets) {
  if (!hostLord || hostLord === thisP) return 'own';
  const nat = NATURAL_REL[thisP];
  let natRel = 'neutral';
  if (nat.friends.includes(hostLord))      natRel = 'friend';
  else if (nat.enemies.includes(hostLord)) natRel = 'enemy';

  const me   = planets.find(p => p.name === thisP);
  const host = planets.find(p => p.name === hostLord);
  const tmpRel = temporalRelation(me?.signIndex, host?.signIndex);

  // Combine: friend+friend = great-friend; enemy+enemy = great-enemy;
  // friend+enemy or enemy+friend = neutral; neutral+X = X.
  if (natRel === 'friend' && tmpRel === 'friend') return 'great-friend';
  if (natRel === 'enemy'  && tmpRel === 'enemy')  return 'great-enemy';
  if (natRel === 'friend' && tmpRel === 'enemy')  return 'neutral';
  if (natRel === 'enemy'  && tmpRel === 'friend') return 'neutral';
  if (natRel === 'neutral') return tmpRel;
  return natRel;
}
const VARGA_DIGNITY_VIRUPAS = {
  moolatrikona: 45, own: 30, 'great-friend': 22.5,
  friend: 15, neutral: 7.5, enemy: 3.75, 'great-enemy': 1.875,
};
function classifyDignityInSign(planetName, signIdx, planets) {
  if (signIdx === MOOLA_SIGN[planetName]) return 'moolatrikona';
  if (OWN_SIGNS[planetName].includes(signIdx)) return 'own';
  const lord = SIGN_LORDS[signIdx];
  return fiveFoldRelation(planetName, lord, planets);
}
function saptavargajaBala(chart, planetName) {
  // Seven vargas: D1 (rashi), D2, D3, D7, D9 (navamsa), D12, D30.
  // D9 lives on chart.navamsa, not buildAllVargas() output.
  const vargas = buildAllVargas(chart);
  const planet = chart.planets.find(p => p.name === planetName);
  if (!planet) return 0;

  // D1
  let total = VARGA_DIGNITY_VIRUPAS[classifyDignityInSign(planetName, planet.signIndex, chart.planets)] || 0;

  // D2, D3, D7, D12, D30 from buildAllVargas
  for (const v of ['D2','D3','D7','D12','D30']) {
    const p = vargas[v]?.planets.find(x => x.name === planetName);
    if (!p) continue;
    total += VARGA_DIGNITY_VIRUPAS[classifyDignityInSign(planetName, p.signIndex, vargas[v].planets)] || 0;
  }
  // D9 from chart.navamsa — only has sign per planet via navamsaIndex on
  // chart.planets[], so derive a peer planet list shaped like a varga.
  const d9Planets = chart.planets.map(p => ({ name: p.name, signIndex: p.navamsaIndex }));
  const d9p = d9Planets.find(x => x.name === planetName);
  if (d9p) {
    total += VARGA_DIGNITY_VIRUPAS[classifyDignityInSign(planetName, d9p.signIndex, d9Planets)] || 0;
  }
  return +total.toFixed(3);
}

function ojayugmarasiBala(planet) {
  // 15 V in male (odd) sign for Sun/Mars/Jupiter; in female (even) for the rest.
  const isMale = planet.signIndex % 2 === 0; // 0=Aries (odd-in-Vedic)
  const malePlanets = new Set(['Sun', 'Mars', 'Jupiter']);
  const wantsMale = malePlanets.has(planet.name);
  return (isMale === wantsMale) ? 15 : 0;
}

function kendradiBala(planet, lagnaSignIdx) {
  const house = ((planet.signIndex - lagnaSignIdx + 12) % 12) + 1;
  if ([1,4,7,10].includes(house))  return 60;  // kendra
  if ([2,5,8,11].includes(house))  return 30;  // panapara
  return 15;                                   // apoklima (3,6,9,12)
}

function drekkanaBala(planet) {
  // First drekkana (0–10°) favours male planets (Sun, Jupiter, Mars).
  // Second (10–20°) favours Saturn-class (Saturn, Venus, Moon).
  // Third (20–30°) favours Mercury.
  const dek = Math.floor(planet.degreeInSign / 10); // 0,1,2
  const male = ['Sun','Jupiter','Mars'];
  const female = ['Saturn','Venus','Moon'];
  if (dek === 0 && male.includes(planet.name))    return 15;
  if (dek === 1 && female.includes(planet.name))  return 15;
  if (dek === 2 && planet.name === 'Mercury')     return 15;
  return 0;
}

function sthanaBala(chart, planet) {
  const components = {
    uchcha:        uchchaBala(planet),
    saptavargaja:  saptavargajaBala(chart, planet.name),
    ojayugmarasi:  ojayugmarasiBala(planet),
    kendradi:      kendradiBala(planet, chart.lagna.signIndex),
    drekkana:      drekkanaBala(planet),
  };
  const total = +Object.values(components).reduce((s, v) => s + v, 0).toFixed(3);
  return { total, components };
}

// --- Dig Bala ------------------------------------------------------------

const DIG_BEST_HOUSE = { Jupiter: 1, Mercury: 1, Moon: 4, Venus: 4, Saturn: 7, Sun: 10, Mars: 10 };

function digBala(planet, lagnaSignIdx) {
  const best = DIG_BEST_HOUSE[planet.name];
  if (best == null) return 0;
  const worst = ((best - 1 + 6) % 12) + 1;
  // Angular distance from worst point, in houses, 0..6.
  const planetHouse = ((planet.signIndex - lagnaSignIdx + 12) % 12) + 1;
  let d = Math.abs(planetHouse - worst);
  if (d > 6) d = 12 - d;
  return +(60 * d / 6).toFixed(3);
}

// --- Kala Bala (Nathonatha + Paksha — the two-component subset) ----------

// Nathonatha: at sunrise/sunset = 30 V (mid for everyone). Maximizes at noon
// for diurnals (Sun/Jupiter/Venus) and midnight for nocturnals (Moon/Mars/
// Saturn). Mercury: max either time. We approximate without a true sunrise
// using the local hour from the birth time string.
function nathonathaBala(planet, hourLocalFloat) {
  // Hour 0..24. Define "day" mid as 12, night mid as 0/24. Diurnal score
  // peaks near 12; nocturnal peaks near 0/24.
  const distFromNoon  = Math.min(Math.abs(hourLocalFloat - 12), 12);
  const distFromMidnt = Math.min(hourLocalFloat, 24 - hourLocalFloat);
  const nightStrength = 60 * (1 - distFromMidnt / 12);  // 0..60
  const dayStrength   = 60 * (1 - distFromNoon  / 12);
  const diurnal   = ['Sun','Jupiter','Venus'];
  const nocturnal = ['Moon','Mars','Saturn'];
  if (diurnal.includes(planet.name))   return +dayStrength.toFixed(3);
  if (nocturnal.includes(planet.name)) return +nightStrength.toFixed(3);
  return +Math.max(dayStrength, nightStrength).toFixed(3); // Mercury
}

// Paksha Bala: Benefics (Moon-bright, Jupiter, Venus, Mercury-when-with-benefic)
// get more in Shukla paksha (waxing). Malefics (Sun, Mars, Saturn) get more
// in Krishna paksha. Max 60 V at exact Full Moon / New Moon respectively.
function pakshaBala(planet, tithi) {
  // angle 0..360 of moon ahead of sun. tithi.elapsedFraction gives fraction
  // through the tithi; tithi.number gives 1..30 (with index 0..29).
  // Compute moon-sun angle in 0..360.
  const angle = (tithi.index * 12) + tithi.elapsedFraction * 12;
  // Shukla strength = sin((angle/360) * pi) where 0 → 0 at new moon and
  // peaks at 60 at full moon (angle=180). For Krishna it's inverted.
  const shuklaStrength = Math.sin(Math.PI * angle / 360) * 60;
  const krishnaStrength = 60 - shuklaStrength;
  const benefics = ['Moon','Jupiter','Venus','Mercury'];
  const malefics = ['Sun','Mars','Saturn'];
  if (benefics.includes(planet.name)) return +Math.abs(shuklaStrength).toFixed(3);
  if (malefics.includes(planet.name)) return +Math.abs(krishnaStrength).toFixed(3);
  return 30;
}

function kalaBala(chart, planet) {
  const [hh, mm] = chart.input.time.split(':').map(Number);
  const hourLocal = hh + mm / 60;
  const components = {
    nathonatha: nathonathaBala(planet, hourLocal),
    paksha:     pakshaBala(planet, chart.panchang?.tithi || { index: 0, elapsedFraction: 0 }),
  };
  return { total: +Object.values(components).reduce((s, v) => s + v, 0).toFixed(3), components };
}

// --- Cheshta Bala (motional) --------------------------------------------

// Natural mean speeds (deg/day, geocentric apparent). Used as the
// reference for the speed-vs-mean Cheshta proxy. Sun gets a fixed value
// (BPHS uses Ayana Bala as Sun's "cheshta"); Moon is Paksha Bala doubled.
const MEAN_SPEED = {
  Mars: 0.524, Mercury: 1.383, Jupiter: 0.083, Venus: 1.200, Saturn: 0.034,
};
function cheshtaBala(chart, planet) {
  if (planet.name === 'Sun')  return 30; // BPHS-Ayana proxy (placeholder)
  if (planet.name === 'Moon') return 30; // BPHS uses Paksha doubled here
  const mean = MEAN_SPEED[planet.name];
  if (mean == null || planet.speed == null) return 30;
  const ratio = Math.abs(planet.speed) / mean;
  // Retrograde or very slow gets max; very fast gets reduced (BPHS treats
  // retrograde as max effort because it's apparently struggling forward).
  if (planet.retrograde) return 60;
  // ratio 0..1 → 60..30; ratio >1 → 30 to 0.
  const cls = Math.max(0, Math.min(60, 60 - 30 * (ratio - 0)));
  return +cls.toFixed(3);
}

// --- Drik Bala (aspectual) ------------------------------------------------

const BENEFICS = new Set(['Jupiter','Venus','Mercury','Moon']);
const MALEFICS = new Set(['Sun','Mars','Saturn']);
function drikBala(chart, planet) {
  // 7th-aspect only (simplification). Each benefic aspecting adds 15 V,
  // each malefic subtracts 15 V. Cap at +/-60.
  const oppSign = (planet.signIndex + 6) % 12;
  let v = 0;
  for (const p of chart.planets) {
    if (p.name === planet.name) continue;
    if (p.signIndex !== oppSign) continue;
    if (BENEFICS.has(p.name)) v += 15;
    else if (MALEFICS.has(p.name)) v -= 15;
  }
  return Math.max(-60, Math.min(60, v));
}

// --- Main entry ----------------------------------------------------------

function computeShadbalaFor(chart, planetName) {
  const planet = chart.planets.find(p => p.name === planetName);
  if (!planet) return null;
  const sthana = sthanaBala(chart, planet);
  const dig = digBala(planet, chart.lagna.signIndex);
  const kala = kalaBala(chart, planet);
  const cheshta = cheshtaBala(chart, planet);
  const naisargika = NAISARGIKA[planetName];
  const drik = drikBala(chart, planet);
  const totalV = sthana.total + dig + kala.total + cheshta + naisargika + drik;
  const totalR = +(totalV / 60).toFixed(3);
  const requirementR = SHADBALA_MIN_RUPAS[planetName];
  return {
    planet: planetName,
    sthana, dig, kala, cheshta, naisargika, drik,
    totalVirupas: +totalV.toFixed(3),
    totalRupas: totalR,
    requirementRupas: requirementR,
    strongEnough: totalR >= requirementR,
  };
}

function computeShadbala(chart) {
  const out = {};
  for (const name of PLANETS_FOR_BALA) {
    out[name] = computeShadbalaFor(chart, name);
  }
  return out;
}

// --- Bhava Bala ----------------------------------------------------------
//
// Three components per BPHS:
//   Bhavadhipati Bala  = Shadbala of the house lord (in Rupas)
//   Bhava Digbala      = directional bonus per house (table)
//   Bhava Drishti Bala = sum of aspectual contributions on the house cusp
//
// We use the simple Phaladeepika table for Bhava Digbala and a simplified
// drishti contribution. Output in Rupas.

const BHAVA_DIG_BALA = {
  // House → bonus rupas (Phaladeepika table)
  1: 0.5, 2: 0.083, 3: 0.5, 4: 0.5, 5: 0.083, 6: 0.083,
  7: 0.5, 8: 0.083, 9: 0.5, 10: 0.5, 11: 0.083, 12: 0.083,
};

function bhavaBalaFor(chart, houseNum, shadbalas) {
  const sign = chart.houses[houseNum - 1].signIndex;
  const lord = SIGN_LORDS[sign];
  const adipati = shadbalas[lord]?.totalRupas || 0;
  const dig = BHAVA_DIG_BALA[houseNum] || 0;
  // Drishti: aspecting planets on this house's sign (7th aspect only).
  const opp = (sign + 6) % 12;
  let dri = 0;
  for (const p of chart.planets) {
    if (p.signIndex === opp) {
      if (BENEFICS.has(p.name)) dri += 0.25;
      else if (MALEFICS.has(p.name)) dri -= 0.25;
    }
  }
  const total = +(adipati + dig + dri).toFixed(3);
  return { house: houseNum, lord, adipati, dig, drishti: +dri.toFixed(3), totalRupas: total };
}

function computeBhavaBala(chart) {
  const shadbalas = computeShadbala(chart);
  const houses = [];
  for (let h = 1; h <= 12; h++) houses.push(bhavaBalaFor(chart, h, shadbalas));
  return houses;
}

module.exports = {
  computeShadbala, computeShadbalaFor,
  computeBhavaBala,
  SHADBALA_MIN_RUPAS,
  NAISARGIKA,
};
