// Annual Forecast outline — a ~25-30 page Varshaphal-focused report.
//
// Most chapters re-use the same chart object the full report consumes; the
// difference is emphasis. The Varshaphal chapter is the centrepiece, with
// the natal sections sized down to "just enough context to set the stage."
//
// Brief-mode LENGTH rules apply (writer.js applies the strict cap when
// `brief: true` is set on the chapter spec).

'use strict';

const { HOUSES, DASHA_LORD_THEMES, glossaryHtml, disclaimerHtml } = require('./glossary.js');
const {
  currentDasha, upcomingMahadashas, currentMahadashaAntardashas,
} = require('./chart-extras.js');

function planet(chart, name) { return chart.planets.find(p => p.name === name); }
function houseOf(chart, name) { return chart.houses.findIndex(h => h.planets.includes(name)) + 1; }
function planetFacts(chart, name) {
  const p = planet(chart, name);
  if (!p) return null;
  return {
    sign: p.sign, degree: p.degreeFmt, nakshatra: p.nakshatra,
    pada: p.pada, house: houseOf(chart, name),
    retrograde: p.retrograde, combust: !!p.combust,
  };
}

function birthSummary(chart) {
  return {
    name: chart.name || null,
    date: chart.input.date, time: chart.input.time,
    tzOffsetHours: chart.input.tzOffsetHours,
    lat: chart.input.lat, lon: chart.input.lon,
    ayanamsa: chart.ayanamsaFmt,
  };
}

function asOfDate() {
  const now = new Date();
  return new Date(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }) + 'T00:00:00Z');
}

const SECTIONS_ANNUAL = [
  {
    id: 'cover',
    title: 'වාර්ෂික අනාවැකිය',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'a single oil lamp burning in front of a small palm-leaf almanac, year date implied',
    facts: chart => ({
      reader: chart.name || 'ඔබ',
      birth: birthSummary(chart),
      varshaphalYear: chart.varshaphal?.forYearOfLife || null,
      note: 'COVER — one warm welcome paragraph. Mention this is the annual reading for the reader\'s upcoming year of life.',
    }),
  },
  {
    id: 'exec-summary-annual',
    title: 'වසරේ සංගෘහී දැක්ම',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'a compass laid on a folded almanac, soft light from above, contemplative',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      return {
        varshaphalLagna: chart.varshaphal?.chart?.lagna?.sign || null,
        muntha: chart.varshaphal?.muntha || null,
        varshesha: chart.varshaphal?.varshesha || null,
        currentMahadasha: cur?.maha?.lord || null,
        currentAntardasha: cur?.antar?.lord || null,
        upcomingIngresses: (chart.transits?.upcomingIngresses || []).slice(0, 3),
        sadeSatiActive: !!chart.saturn?.sadeSati?.active,
        note: 'EXECUTIVE SUMMARY — one tight page. Three short paragraphs: (1) the year\'s overall flavour from Varshaphal Lagna + Muntha + Varshesha, (2) the dasha period the year falls in and its emphasis, (3) the one or two biggest transit events of the coming 12 months. No sub-headings.',
      };
    },
  },
  {
    id: 'natal-glance',
    title: 'ජන්ම හඳහන — සංදර්භය',
    pageTarget: 2, illustrate: false, brief: true,
    facts: chart => ({
      lagna: chart.lagna.sign,
      moon: planetFacts(chart, 'Moon'),
      sun: planetFacts(chart, 'Sun'),
      note: 'NATAL CONTEXT — 2 short paragraphs reminding the reader of their lagna and moon nakshatra so the annual reading lands in context. No new analysis.',
    }),
  },
  {
    id: 'panchang',
    title: 'ජන්ම පඤ්චාංගය',
    pageTarget: 1, illustrate: false, brief: true,
    facts: chart => ({
      panchang: chart.panchang,
      moonNakshatra: chart.moonNakshatra,
      note: 'PANCHANG — one short paragraph touching the five limbs. Reference only — no deep interpretation.',
    }),
  },
  {
    id: 'current',
    title: 'වර්තමාන දශා පිහිටීම',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'a single figure looking up at three concentric ripples on a still pool',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      const ads = currentMahadashaAntardashas(chart.dasha, today);
      const upc = upcomingMahadashas(chart.dasha, today, 2);
      return {
        today: today.toISOString().slice(0, 10),
        current: cur,
        currentMdAntardashas: ads,
        upcomingMahadashas: upc,
        pratyantarTable: chart.pratyantarTable || null,
        note: 'CURRENT PERIOD — 3 short paragraphs covering the running MD, AD, and PD. Tables can be tabulated. Sub-headings allowed.',
      };
    },
  },
  {
    id: 'transits-annual',
    title: 'වර්තමාන ග්‍රහ චාරය සහ ඉදිරි මාස 12',
    pageTarget: 4, illustrate: true, brief: true,
    visualHint: 'a slow comet trailing across a night sky, three small stars marking key planets',
    facts: chart => ({
      transits: chart.transits || null,
      saturn: chart.saturn || null,
      natalLagnaSign: chart.lagna.sign,
      natalMoonSign: planet(chart, 'Moon')?.sign,
      note: 'TRANSITS — sub-section per slow mover (Saturn, Jupiter, Rahu/Ketu). Current sign, house from natal Lagna + Moon, the next ingress date if within 12 months. Close with a paragraph on Sade Sati if active.',
    }),
  },
  {
    id: 'varshaphal',
    title: 'වර්ෂඵල — මේ වසරේ හඳහන',
    pageTarget: 6, illustrate: true, brief: false,
    visualHint: 'a folded palm-leaf manuscript opened to a fresh page, oil lamp casting warm light',
    facts: chart => ({
      varshaphal: chart.varshaphal || null,
      note: 'VARSHAPHAL — the centrepiece chapter. Six pages. Cover: (a) what the solar-return chart is, (b) the year\'s Lagna and its flavour, (c) Muntha\'s sign + house from natal Lagna + its sub-influences, (d) Varshesha (year lord) — placement and what it brings, (e) any planet conjunctions in the varshaphal chart that matter, (f) season-by-season reading (4 short paragraphs, one per quarter of the year).',
    }),
  },
  {
    id: 'annual-life-areas',
    title: 'වසරේ ජීවන අංශ',
    pageTarget: 4, illustrate: true, brief: true,
    visualHint: 'a mandala of five small daily-life vignettes — work, home, study, body, prayer',
    facts: chart => ({
      varshaphal: chart.varshaphal || null,
      natalCareerLord: chart.houses[9]?.signIndex,
      natalWealth: { secondHouse: chart.houses[1], eleventhHouse: chart.houses[10] },
      natalMarriage: chart.houses[6],
      natalHealth: { sixthHouse: chart.houses[5], eighthHouse: chart.houses[7] },
      currentDasha: currentDasha(chart.dasha, asOfDate()),
      note: 'LIFE AREAS for the year — one short paragraph each for career, finance, marriage/relationships, family, health, study. Lean on Muntha\'s house from natal lagna for flavour. Under four pages.',
    }),
  },
  {
    id: 'annual-dasha-windows',
    title: 'වසර තුළ දශා පෙළ',
    pageTarget: 3, illustrate: false, brief: true,
    facts: chart => ({
      currentMdAntardashas: currentMahadashaAntardashas(chart.dasha, asOfDate()),
      pratyantarTable: chart.pratyantarTable || null,
      themes: DASHA_LORD_THEMES,
      note: 'DASHA WINDOWS — walk the next 12 months at AD/PD level. Which AD covers which months, and what flavour each pratyantar emphasises. Tabulated; brief prose explanation only.',
    }),
  },
  {
    id: 'annual-remedies',
    title: 'වසරේ ප්‍රතිකර්ම',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'an offering tray with flowers, betel leaves, an oil lamp and a kalasha',
    facts: chart => ({
      currentDashaLord: currentDasha(chart.dasha, asOfDate())?.maha?.lord || null,
      varshesha: chart.varshaphal?.varshesha || null,
      saturn: chart.saturn || null,
      note: 'REMEDIES FOR THE YEAR — focus on (a) the current mahadasha lord, (b) the year-lord Varshesha, (c) Saturn if Sade Sati or Shani Dhaiya is active. Cover gem/mantra/donation per the deterministic remedy tables; do not invent gems not in the canonical list.',
    }),
  },

  // Back-matter
  {
    id: 'glossary',
    title: 'ශබ්ද කෝෂය',
    pageTarget: 2, illustrate: false, brief: true,
    static: glossaryHtml(),
  },
  {
    id: 'disclaimer',
    title: 'අවසන් සටහන සහ පැහැදිලි කිරීම',
    pageTarget: 1, illustrate: false, brief: true,
    static: disclaimerHtml(),
  },
];

module.exports = { SECTIONS_ANNUAL };
