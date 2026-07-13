// Deterministic remedy lookup tables — gemstone, rudraksha, mantra,
// donation/colour/direction/fasting day, per the standard Vedic remedial
// canon (Phaladeepika + Mantra-Maharnava conventions).
//
// The remedies chapter consumes these tables so the LLM elaborates on
// real classical recommendations instead of inventing them. The chooser
// `recommendRemedies(chart)` picks which planets to remedy based on:
//   - Lagna lord (always strengthen)
//   - Atmakaraka
//   - Current mahadasha lord
//   - Any planet flagged as combust or in debilitation
//
// We deliberately surface multiple options for big-impact recommendations
// (gems, rudraksha) — the LLM and the reader will pick what suits them.

'use strict';

const { currentDasha } = require('./chart-extras.js');

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
const DEBIL_SIGN = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };

// ---------------------------------------------------------- gemstones -----

const GEMSTONES = {
  Sun:     { stone: 'Ruby (Manik)',                metal: 'gold',                 finger: 'ring',   minCarat: 3,   day: 'Sunday' },
  Moon:    { stone: 'Pearl (Moti)',                metal: 'silver',               finger: 'little', minCarat: 4,   day: 'Monday' },
  Mars:    { stone: 'Red Coral (Praval)',          metal: 'silver or copper',     finger: 'ring',   minCarat: 6,   day: 'Tuesday' },
  Mercury: { stone: 'Emerald (Panna)',             metal: 'gold',                 finger: 'little', minCarat: 4,   day: 'Wednesday' },
  Jupiter: { stone: 'Yellow Sapphire (Pukhraj)',   metal: 'gold',                 finger: 'index',  minCarat: 3,   day: 'Thursday' },
  Venus:   { stone: 'Diamond (Heera)',             metal: 'gold or platinum',     finger: 'ring',   minCarat: 0.5, day: 'Friday' },
  Saturn:  { stone: 'Blue Sapphire (Neelam)',      metal: 'silver or panchadhatu',finger: 'middle', minCarat: 4,   day: 'Saturday' },
  Rahu:    { stone: 'Hessonite (Gomed)',           metal: 'silver',               finger: 'middle', minCarat: 4,   day: 'Saturday' },
  Ketu:    { stone: 'Cat\'s Eye (Lehsunia)',       metal: 'silver',               finger: 'ring',   minCarat: 3,   day: 'Tuesday' },
};

// ---------------------------------------------------------- rudraksha -----

const RUDRAKSHA = {
  Sun:     { mukhi: [1, 12], note: '1-mukhi is rare; 12-mukhi is the practical Sun rudraksha.' },
  Moon:    { mukhi: [2],     note: 'Worn on a silver thread.' },
  Mars:    { mukhi: [3],     note: 'Calms aggression; helps with energy regulation.' },
  Mercury: { mukhi: [4],     note: 'Aids concentration, study, and clear speech.' },
  Jupiter: { mukhi: [5],     note: 'The most common rudraksha — broadly beneficial.' },
  Venus:   { mukhi: [6, 13], note: '6-mukhi for marital harmony; 13-mukhi for charm.' },
  Saturn:  { mukhi: [7, 14], note: '7-mukhi for steady discipline; 14-mukhi for protection.' },
  Rahu:    { mukhi: [8],     note: 'Reduces obstacles and fear.' },
  Ketu:    { mukhi: [9],     note: 'Helps with spiritual focus and clarity.' },
};

// ---------------------------------------------------------- mantras -------

const MANTRAS = {
  Sun:     { bija: 'Om Hraam Hreem Hroum Sah Suryaya Namah',          gayatri: 'Om Bhaskaraya Vidmahe...',         count: 7000  },
  Moon:    { bija: 'Om Shraam Shreem Shroum Sah Chandramase Namah',   gayatri: 'Om Padmadhwajaya Vidmahe...',      count: 11000 },
  Mars:    { bija: 'Om Kraam Kreem Kroum Sah Bhaumaya Namah',         gayatri: 'Om Veeradhwajaya Vidmahe...',      count: 10000 },
  Mercury: { bija: 'Om Braam Breem Broum Sah Budhaya Namah',          gayatri: 'Om Gajadhwajaya Vidmahe...',       count: 9000  },
  Jupiter: { bija: 'Om Graam Greem Groum Sah Gurave Namah',           gayatri: 'Om Vrishabhadhwajaya Vidmahe...',  count: 19000 },
  Venus:   { bija: 'Om Draam Dreem Droum Sah Shukraya Namah',         gayatri: 'Om Aswadhwajaya Vidmahe...',       count: 16000 },
  Saturn:  { bija: 'Om Praam Preem Proum Sah Shanaischaraya Namah',   gayatri: 'Om Kakadhwajaya Vidmahe...',       count: 23000 },
  Rahu:    { bija: 'Om Bhraam Bhreem Bhroum Sah Rahave Namah',        gayatri: 'Om Naagadhwajaya Vidmahe...',      count: 18000 },
  Ketu:    { bija: 'Om Sraam Sreem Sroum Sah Ketave Namah',           gayatri: 'Om Aswadhwajaya Vidmahe...',       count: 17000 },
};

// --------------------------------------------- donations / lifestyle ------

const LIFESTYLE = {
  Sun:     { donation: 'wheat, jaggery, red cloth, copper',     colour: 'red / orange',         direction: 'east',       fastingDay: 'Sunday' },
  Moon:    { donation: 'rice, milk, white cloth, silver',       colour: 'white / pearl',        direction: 'north-west', fastingDay: 'Monday' },
  Mars:    { donation: 'red lentils, red sandalwood, copper',   colour: 'red',                  direction: 'south',      fastingDay: 'Tuesday' },
  Mercury: { donation: 'green moong, green cloth, books',       colour: 'green',                direction: 'north',      fastingDay: 'Wednesday' },
  Jupiter: { donation: 'yellow lentils, turmeric, ghee, gold',  colour: 'yellow',               direction: 'north-east', fastingDay: 'Thursday' },
  Venus:   { donation: 'rice, white cloth, silver, perfume',    colour: 'white / pastel',       direction: 'south-east', fastingDay: 'Friday' },
  Saturn:  { donation: 'black sesame, iron, oil, dark blanket', colour: 'black / dark blue',    direction: 'west',       fastingDay: 'Saturday' },
  Rahu:    { donation: 'black blanket, sesame, mustard oil',    colour: 'smoky grey',           direction: 'south-west', fastingDay: 'Saturday' },
  Ketu:    { donation: 'multi-coloured blanket, sesame',        colour: 'mixed / iridescent',   direction: 'north-west', fastingDay: 'Tuesday' },
};

// ----------------------------------------------------------- chooser ------

// Pick the planets a reader should focus their remedies on. We always
// strengthen the Lagna lord; we add the Atmakaraka and current mahadasha
// lord; and we surface any planet that is debilitated, combust, or in a
// dusthana (6/8/12), capped to keep the list short and actionable.
function pickFocusPlanets(chart) {
  const lagnaLord = SIGN_LORDS[chart.lagna.signIndex];
  const today = new Date();
  const cur = currentDasha(chart.dasha, today);
  const set = new Set();
  set.add(lagnaLord);
  if (chart.karakas?.[0]?.planet) set.add(chart.karakas[0].planet);
  if (cur?.maha?.lord) set.add(cur.maha.lord);

  for (const p of chart.planets) {
    if (!Object.prototype.hasOwnProperty.call(GEMSTONES, p.name)) continue;
    if (p.combust)                          set.add(p.name);
    if (DEBIL_SIGN[p.name] === p.signIndex) set.add(p.name);
    const house = chart.houses.findIndex(h => h.planets.includes(p.name)) + 1;
    if ([6, 8, 12].includes(house))         set.add(p.name);
  }
  // Cap to avoid an unwieldy table. Lagna lord + AK + current MD + up to 4 more.
  const ordered = [
    lagnaLord,
    chart.karakas?.[0]?.planet,
    cur?.maha?.lord,
    ...Array.from(set).filter(n => n !== lagnaLord
                              && n !== chart.karakas?.[0]?.planet
                              && n !== cur?.maha?.lord),
  ].filter(Boolean);
  return Array.from(new Set(ordered)).slice(0, 6);
}

function recommendRemedies(chart) {
  const focus = pickFocusPlanets(chart);
  return focus.map(planet => ({
    planet,
    reason: explainFocus(chart, planet),
    gemstone:  GEMSTONES[planet]  || null,
    rudraksha: RUDRAKSHA[planet]  || null,
    mantra:    MANTRAS[planet]    || null,
    lifestyle: LIFESTYLE[planet]  || null,
  }));
}

function explainFocus(chart, planet) {
  const reasons = [];
  if (SIGN_LORDS[chart.lagna.signIndex] === planet)         reasons.push('Lagna lord');
  if (chart.karakas?.[0]?.planet === planet)                reasons.push('Atmakaraka');
  const today = new Date();
  const cur = currentDasha(chart.dasha, today);
  if (cur?.maha?.lord === planet)                           reasons.push('current mahadasha lord');
  const p = chart.planets.find(x => x.name === planet);
  if (p) {
    if (p.combust)                                          reasons.push('combust');
    if (DEBIL_SIGN[planet] === p.signIndex)                 reasons.push('debilitated');
    const house = chart.houses.findIndex(h => h.planets.includes(planet)) + 1;
    if ([6, 8, 12].includes(house))                         reasons.push(`placed in ${house}H (dusthana)`);
  }
  return reasons.join(', ') || 'general strengthening';
}

module.exports = {
  GEMSTONES, RUDRAKSHA, MANTRAS, LIFESTYLE,
  pickFocusPlanets, recommendRemedies,
};
