// Brief-report chapter outline — a 15-20 page condensed version of the
// 100-page full report. Driven by the customer-facing proposal at
// /var/www/Brief readings for Handahan Requests.pdf:
//
//   Section A — charts + raw data (no narrative)
//     1. Handahana charts (all 4 chart diagrams + planet/house tables)
//     2. Planet positions table
//     3. Yogas detected
//     4. Dasha tables + brief readings
//
//   Section B — six short narrative chapters
//     5. Personality / characteristics
//     6. Family
//     7. Education
//     8. Occupation
//     9. Marriage
//     10. Health
//
//   Section C — closing
//     11. Good days, good colours, suitable gems
//
// The brief chapters reuse the existing image library by mapping their
// id → an established library chapter via the `imageId` override. New ids
// without a library pool either skip illustration (default for brief) or
// fall back to Flux on demand.
//
// Heavy reuse of fact extractors and writer/illustrate/render pipeline —
// only the registry differs from the full report.

'use strict';

const { HOUSES, DASHA_LORD_THEMES } = require('./glossary.js');
const {
  buildAllVargas, currentDasha, upcomingMahadashas, currentMahadashaAntardashas,
} = require('./chart-extras.js');

// --- helpers (duplicated from sections.js so we don't pull in the full
// SECTIONS table just for two utility fns). Keep in sync if shapes drift.

function planet(chart, name) {
  return chart.planets.find(p => p.name === name);
}
function houseOf(chart, planetName) {
  return chart.houses.findIndex(h => h.planets.includes(planetName)) + 1;
}
function aspectOf(chart, planetName) {
  const p = planet(chart, planetName);
  if (!p) return null;
  return (p.signIndex + 6) % 12;
}
function planetFacts(chart, name) {
  const p = planet(chart, name);
  if (!p) return null;
  return {
    sign: p.sign,
    degree: p.degreeFmt,
    nakshatra: p.nakshatra,
    nakshatraLord: p.nakshatraLord,
    pada: p.pada,
    house: houseOf(chart, name),
    navamsaSign: p.navamsaSign,
    retrograde: p.retrograde,
    aspectingHouse: ((aspectOf(chart, name) - chart.lagna.signIndex + 12) % 12) + 1,
    coTenants: chart.houses
      .find(h => h.planets.includes(name))
      ?.planets.filter(n => n !== name) || [],
  };
}
function lagnaFacts(chart) {
  return {
    sign: chart.lagna.sign,
    degree: chart.lagna.degreeFmt,
    moonNakshatra: chart.moonNakshatra,
    occupants: chart.houses[0].planets,
    lagnaLord: signLord(chart.lagna.signIndex),
  };
}
function birthSummary(chart) {
  return {
    name: chart.name || null,
    date: chart.input.date,
    time: chart.input.time,
    tzOffsetHours: chart.input.tzOffsetHours,
    lat: chart.input.lat,
    lon: chart.input.lon,
    ayanamsa: chart.ayanamsaFmt,
  };
}

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
function signLord(idx) { return SIGN_LORDS[idx]; }

function asOfDate() {
  const now = new Date();
  const sltMidnight = new Date(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }) + 'T00:00:00Z');
  return sltMidnight;
}

// --- brief chapter registry ------------------------------------------------

const SECTIONS_BRIEF = [
  {
    id: 'cover',
    title: 'හැඳින්වීම',
    pageTarget: 1,
    illustrate: true,
    brief: true,
    visualHint: 'lone Sinhalese astrologer reading palm-leaf manuscript by oil lamp at dusk, calm contemplative mood',
    facts: chart => ({
      reader: chart.name || 'ඔබ',
      birth: birthSummary(chart),
      lagna: chart.lagna.sign,
      moon: chart.moonNakshatra,
      note: 'BRIEF — keep prose short. Single warm welcome paragraph.',
    }),
  },
  {
    id: 'glance',
    title: 'ඔබේ හඳහන — සංක්ෂිප්ත දැක්ම',
    pageTarget: 2,
    illustrate: true,
    brief: true,
    visualHint: 'a traditional South Asian birth chart drawn on palm leaf, ornamental star border, soft saffron accents',
    facts: chart => ({
      lagna: lagnaFacts(chart),
      sun: planetFacts(chart, 'Sun'),
      moon: planetFacts(chart, 'Moon'),
      yogasFound: chart.yogas?.length || 0,
      yogaNames: (chart.yogas || []).map(y => y.name || y.id || y).slice(0, 5),
      note: 'BRIEF — keep prose short. The chart diagrams + tables carry the data; add only 2-3 short paragraphs introducing them.',
    }),
  },
  {
    id: 'positions',
    title: 'ග්‍රහ පිහිටීම්',
    pageTarget: 1,
    illustrate: false,
    brief: true,
    facts: chart => ({
      planets: chart.planets.map(p => ({
        name: p.name,
        sign: p.sign,
        degree: p.degreeFmt,
        house: houseOf(chart, p.name),
        nakshatra: p.nakshatra,
        retrograde: !!p.retrograde,
      })),
      note: 'BRIEF — the deterministic planet table is injected above. Add 2-3 short paragraphs highlighting the 2-3 most consequential placements (strong, debilitated, retrograde, key conjunctions).',
    }),
  },
  {
    id: 'yogas-brief',
    title: 'ඔබේ හඳහනේ යෝග',
    pageTarget: 1,
    illustrate: false,
    brief: true,
    imageId: 'yogas',
    facts: chart => ({
      yogas: (chart.yogas || []).map(y => ({
        id: y.id || null,
        name: y.name || y.id || null,
        body: y.body || null,
        planets: y.planets || [],
      })),
      note: 'BRIEF — list the yogas as a short table-like prose summary. One sentence per yoga explaining what it means for daily life. Total length under one page.',
    }),
  },
  {
    id: 'dasha-brief',
    title: 'විම්ශෝත්තරී දශාව — වර්තමානය සහ ඉදිරිය',
    pageTarget: 2,
    illustrate: false,
    brief: true,
    imageId: 'dasha-intro',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      const ads = currentMahadashaAntardashas(chart.dasha, today);
      const upc = upcomingMahadashas(chart.dasha, today, 3);
      return {
        today: today.toISOString().slice(0, 10),
        current: cur,
        currentMdAntardashas: ads,
        upcomingMahadashas: upc,
        themes: DASHA_LORD_THEMES,
        note: 'BRIEF — dasha tables are injected above. Add 3-4 short paragraphs: (a) what the current mahadasha emphasises, (b) the active antardasha\'s likely flavour, (c) one paragraph each on the next 2 upcoming mahadashas.',
      };
    },
  },
  {
    id: 'personality',
    title: 'චරිතය සහ පෞරුෂය',
    pageTarget: 1,
    illustrate: true,
    brief: true,
    imageId: 'lagna',
    visualHint: 'figure standing at sunrise with hands raised in a calm pranama gesture, dawn light, simple cotton clothing',
    facts: chart => ({
      lagna: lagnaFacts(chart),
      sun: planetFacts(chart, 'Sun'),
      moon: planetFacts(chart, 'Moon'),
      lagnaLordHouse: houseOf(chart, signLord(chart.lagna.signIndex)),
      note: 'BRIEF — 3-4 short paragraphs covering core temperament, emotional style (Moon), willpower (Sun), and one practical strength/weakness pair. No sub-headings. Under one page.',
    }),
  },
  {
    id: 'family-brief',
    title: 'පවුල් කටයුතු',
    pageTarget: 1,
    illustrate: false,
    brief: true,
    facts: chart => ({
      fourthHouse: chart.houses[3],
      fourthLord: signLord(chart.houses[3].signIndex),
      moon: planetFacts(chart, 'Moon'),
      fifthHouse: chart.houses[4],
      jupiter: planetFacts(chart, 'Jupiter'),
      ninthHouse: chart.houses[8],
      sun: planetFacts(chart, 'Sun'),
      note: 'BRIEF — 2-3 short paragraphs on home life, parents, siblings, and the broader family climate. Under one page. No sub-headings.',
    }),
  },
  {
    id: 'education-brief',
    title: 'අධ්‍යාපනය',
    pageTarget: 1,
    illustrate: false,
    brief: true,
    facts: chart => ({
      fourthHouse: chart.houses[3],
      fifthHouse: chart.houses[4],
      mercury: planetFacts(chart, 'Mercury'),
      jupiter: planetFacts(chart, 'Jupiter'),
      ninthHouse: chart.houses[8],
      note: 'BRIEF — 2-3 short paragraphs on learning style, study strengths, and helpful fields. Under one page. No sub-headings.',
    }),
  },
  {
    id: 'occupation-brief',
    title: 'රැකියාව',
    pageTarget: 1,
    illustrate: false,
    brief: true,
    imageId: 'career',
    facts: chart => ({
      tenthHouse: chart.houses[9],
      tenthLord: signLord(chart.houses[9].signIndex),
      eleventhHouse: chart.houses[10],
      sun: planetFacts(chart, 'Sun'),
      saturn: planetFacts(chart, 'Saturn'),
      mercury: planetFacts(chart, 'Mercury'),
      note: 'BRIEF — 2-3 short paragraphs on suitable kinds of work, work style, and income patterns. Under one page. No sub-headings.',
    }),
  },
  {
    id: 'marriage-brief',
    title: 'විවාහය',
    pageTarget: 1,
    illustrate: true,
    brief: true,
    imageId: 'marriage',
    visualHint: 'two figures walking side by side along a temple path at dusk, modest and intimate',
    facts: chart => ({
      seventhHouse: chart.houses[6],
      seventhLord: signLord(chart.houses[6].signIndex),
      venus: planetFacts(chart, 'Venus'),
      jupiter: planetFacts(chart, 'Jupiter'),
      navamsa: chart.navamsa,
      note: 'BRIEF — 2-3 short paragraphs on partnership temperament, marriage timing flavour, and what to look for in a spouse. Under one page. No sub-headings.',
    }),
  },
  {
    id: 'health-brief',
    title: 'සෞඛ්‍යය',
    pageTarget: 1,
    illustrate: false,
    brief: true,
    facts: chart => ({
      lagna: lagnaFacts(chart),
      sixthHouse: chart.houses[5],
      eighthHouse: chart.houses[7],
      moon: planetFacts(chart, 'Moon'),
      sun: planetFacts(chart, 'Sun'),
      mars: planetFacts(chart, 'Mars'),
      note: 'BRIEF — 2-3 short paragraphs on constitutional strengths, areas to watch, and one practical lifestyle suggestion. Under one page. No sub-headings.',
    }),
  },
  {
    id: 'remedies-brief',
    title: 'හිතකර දින, වර්ණ සහ රත්න',
    pageTarget: 2,
    illustrate: true,
    brief: true,
    imageId: 'remedies',
    visualHint: 'an offering tray with flowers, betel leaves, an oil lamp and a small kalasha pot, simple and reverent',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      return {
        lagnaLord: signLord(chart.lagna.signIndex),
        moonNakshatra: chart.moonNakshatra,
        currentDashaLord: cur?.maha.lord || null,
        currentAntarLord: cur?.antar.lord || null,
        sun: planetFacts(chart, 'Sun'),
        moon: planetFacts(chart, 'Moon'),
        note: 'BRIEF — three short sub-sections with <h3> headings: (1) "හිතකර දින" — which weekdays favour the reader and why (tie to lagna lord + current mahadasha lord); (2) "හිතකර වර්ණ" — 2-3 colours to favour with a one-line reason each; (3) "හිතකර රත්න" — 1-2 gems suited to the chart with a one-line reason each. Keep total length under two pages.',
      };
    },
  },
];

module.exports = { SECTIONS_BRIEF, asOfDate, signLord };
