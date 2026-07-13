// Career Report outline — a ~30-35 page focused reading on work, vocation,
// earnings, and the timing/transits that drive them.
//
// Anchors:
//   - 10th house, its lord, and its occupants (career field + status)
//   - D10 (Dasamsa) chart — the divisional view of career
//   - Amatyakaraka — the Jaimini career-significator
//   - Sun (authority), Mercury (skills), Saturn (work, discipline), Mars (drive)
//   - Dhana/Raj yogas — earnings + status combinations
//   - Shadbala of the career-relevant planets
//   - Current dasha + upcoming transits for timing

'use strict';

const { HOUSES, DASHA_LORD_THEMES, glossaryHtml, disclaimerHtml } = require('./glossary.js');
const {
  buildAllVargas, currentDasha, upcomingMahadashas, currentMahadashaAntardashas,
} = require('./chart-extras.js');
const { recommendRemedies } = require('./remedies.js');

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
function signLord(idx) { return SIGN_LORDS[idx]; }

function planet(chart, name) { return chart.planets.find(p => p.name === name); }
function houseOf(chart, name) { return chart.houses.findIndex(h => h.planets.includes(name)) + 1; }
function planetFacts(chart, name) {
  const p = planet(chart, name);
  if (!p) return null;
  return {
    sign: p.sign, degree: p.degreeFmt, nakshatra: p.nakshatra, pada: p.pada,
    house: houseOf(chart, name), retrograde: p.retrograde, combust: !!p.combust,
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

const SECTIONS_CAREER = [
  {
    id: 'cover',
    title: 'වෘත්තීය වාර්තාව',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'a craftsman\'s tools laid out on a wooden workbench at dawn, single light source',
    facts: chart => ({
      reader: chart.name || 'ඔබ',
      birth: birthSummary(chart),
      note: 'COVER — one warm welcome paragraph. Mention this is the career-focused reading.',
    }),
  },
  {
    id: 'exec-summary-career',
    title: 'වෘත්තිය — සංගෘහී දැක්ම',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'a single oil lamp on a desk beside a closed account-book and a small brass kalasha',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      const amatya = (chart.karakas || []).find(k => k.title === 'Amatyakaraka');
      return {
        tenthLord: signLord(chart.houses[9].signIndex),
        tenthHouseOccupants: chart.houses[9].planets,
        amatyakaraka: amatya,
        currentMahadasha: cur?.maha?.lord || null,
        atmakaraka: (chart.karakas || [])[0] || null,
        note: 'EXECUTIVE SUMMARY — one page. Three short paragraphs: (1) what kind of work the chart points to, (2) the standing of the career-significators (10L, Amatyakaraka, Sun, Saturn), (3) the current dasha\'s career flavour. No sub-headings.',
      };
    },
  },
  {
    id: 'natal-glance',
    title: 'හඳහනේ සංදර්භය',
    pageTarget: 2, illustrate: false, brief: true,
    facts: chart => ({
      lagna: chart.lagna.sign,
      moon: planetFacts(chart, 'Moon'),
      sun: planetFacts(chart, 'Sun'),
      note: 'NATAL CONTEXT — 2 short paragraphs reminding the reader of their lagna, moon, sun. No deep dive.',
    }),
  },
  {
    id: 'lagna-mini',
    title: 'ලග්නය සහ වැඩ ස්වභාවය',
    pageTarget: 2, illustrate: false, brief: true,
    facts: chart => ({
      lagna: chart.lagna,
      lagnaLord: signLord(chart.lagna.signIndex),
      lagnaLordPlacement: planetFacts(chart, signLord(chart.lagna.signIndex)),
      note: 'LAGNA & WORK STYLE — 2 short paragraphs on how the reader naturally engages with work (energy level, pace, leadership style) drawn from the lagna sign and lagna-lord placement.',
    }),
  },
  {
    id: 'tenth-house-deep',
    title: 'දශම භාවය — රැකියාව සහ කීර්තිය',
    pageTarget: 5, illustrate: true, brief: false,
    visualHint: 'a craftsman at a worktable, tools laid out neatly, light falling from a high window',
    facts: chart => {
      const t = chart.houses[9];
      const tLord = signLord(t.signIndex);
      return {
        tenthHouse: t,
        tenthLord: tLord,
        tenthLordPlacement: planetFacts(chart, tLord),
        tenthOccupants: t.planets.map(n => ({ name: n, ...planetFacts(chart, n) })),
        sun: planetFacts(chart, 'Sun'),
        saturn: planetFacts(chart, 'Saturn'),
        mercury: planetFacts(chart, 'Mercury'),
        note: 'TENTH HOUSE — the meatiest natal chapter. Cover: (a) the sign on the 10th and what kinds of work it favours, (b) the 10th lord\'s placement and what it tells about career outcomes, (c) any planets in the 10th and their flavour, (d) Sun (authority/status), Saturn (work ethic), Mercury (skills) and how each adds nuance. Sub-headings allowed.',
      };
    },
  },
  {
    id: 'd10-deep',
    title: 'දශාංශ (D10) — වෘත්තීය දේවානුකූල චක්‍රය',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'a circular mandala divided into ten petals, each bearing a tiny trade-craft motif',
    facts: chart => {
      const d10 = buildAllVargas(chart).D10;
      return {
        d10,
        d10Lagna: d10.lagna,
        d10LagnaLord: signLord(d10.lagna.signIndex),
        d10TenthSign: d10.houses[9].sign,
        d10TenthLord: signLord(d10.houses[9].signIndex),
        note: 'D10 DEEP DIVE — explain what the dasamsa is (the divisional chart for career). Cover the D10 Lagna and its lord; planets in the D10 10th house; whether the natal 10L is strong/weak in D10. Sub-headings allowed.',
      };
    },
  },
  {
    id: 'amatya-and-karakas',
    title: 'අමාත්‍යකාරක සහ වෘත්තීය කාරක',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'a single seal-ring resting on a folded scroll beside an oil lamp',
    facts: chart => {
      const amatya = (chart.karakas || []).find(k => k.title === 'Amatyakaraka');
      const atma = (chart.karakas || [])[0];
      return {
        atmakaraka: atma,
        amatyakaraka: amatya,
        sun: planetFacts(chart, 'Sun'),
        mercury: planetFacts(chart, 'Mercury'),
        saturn: planetFacts(chart, 'Saturn'),
        mars: planetFacts(chart, 'Mars'),
        note: 'KARAKAS — Amatyakaraka is the career significator in Jaimini. Explain what its placement reveals about the reader\'s natural ministerial / professional role. Tie it to AK (soul direction). One paragraph each on Sun, Mercury, Saturn, Mars as career karakas.',
      };
    },
  },
  {
    id: 'suitable-fields',
    title: 'සුදුසු වෘත්තීය මාර්ග',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'a hand-drawn fan of small craft icons — quill, scale, hammer, plough, microscope, lyre',
    facts: chart => ({
      tenthSign: chart.houses[9].sign,
      tenthSignIndex: chart.houses[9].signIndex,
      tenthLord: signLord(chart.houses[9].signIndex),
      amatyakaraka: (chart.karakas || []).find(k => k.title === 'Amatyakaraka'),
      tenthOccupants: chart.houses[9].planets,
      d10TenthLord: signLord(buildAllVargas(chart).D10.houses[9].signIndex),
      note: 'SUITABLE FIELDS — 2-3 short paragraphs translating the chart factors into modern career fields. Suggest 3-5 broad categories the reader could thrive in, with one sentence each on why.',
    }),
  },
  {
    id: 'dhana-yogas',
    title: 'ධන සහ රාජ යෝග — ආදායම් ශක්තිය',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'a modest brass scale balancing rice grains on one side and small gold coins on the other',
    facts: chart => ({
      dhanaYogas: (chart.yogas || []).filter(y => y.key === 'dhana_yoga'),
      rajYogas: (chart.yogas || []).filter(y => y.key === 'raj_yoga'),
      vipreetRaj: (chart.yogas || []).filter(y => y.key === 'vipreet_raj_yoga'),
      secondHouse: chart.houses[1],
      eleventhHouse: chart.houses[10],
      jupiter: planetFacts(chart, 'Jupiter'),
      venus: planetFacts(chart, 'Venus'),
      note: 'WEALTH YOGAS — explain what each detected Raj/Dhana/Vipreet Raj yoga adds to earning potential. If none detected, say so and explain the chart relies on planetary strength rather than named combinations. 2-3 paragraphs.',
    }),
  },
  {
    id: 'shadbala-career',
    title: 'වෘත්තීය ග්‍රහ බල',
    pageTarget: 3, illustrate: false, brief: true,
    facts: chart => {
      const s = chart.shadbala || {};
      const careerPlanets = ['Sun', 'Mercury', 'Saturn', 'Mars', 'Jupiter'];
      const filtered = {};
      for (const p of careerPlanets) if (s[p]) filtered[p] = s[p];
      return {
        shadbala: filtered,
        bhavaBalaTenth: (chart.bhavaBala || []).find(h => h.house === 10) || null,
        note: 'STRENGTH OF CAREER PLANETS — table the Shadbala of Sun, Mercury, Saturn, Mars, Jupiter in Rupas with the requirement. One short paragraph picking the strongest and the weakest. Close with the 10th house Bhava Bala. Under three pages.',
      };
    },
  },
  {
    id: 'dasha-career',
    title: 'වර්තමාන දශා — වෘත්තීය කාලය',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'a long unspooling palm-leaf scroll with three small medallions marking past, now, near future',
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
        pratyantarTable: chart.pratyantarTable || null,
        themes: DASHA_LORD_THEMES,
        note: 'DASHA & CAREER TIMING — frame the current MD/AD/PD as career seasons. What kind of work-progress, recognition, or restructuring is the current period inclined to bring? Then walk the next 2-3 mahadashas with one short paragraph each. Tables fine.',
      };
    },
  },
  {
    id: 'transits-career',
    title: 'ඉදිරි මාස 12 — ග්‍රහ චාරය',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'a slow comet across a night sky over a city skyline at dusk',
    facts: chart => ({
      transits: chart.transits || null,
      saturn: chart.saturn || null,
      natalLagnaSign: chart.lagna.sign,
      natalTenthSign: chart.houses[9].sign,
      note: 'CAREER TRANSITS — focus on Saturn (work, restructure) and Jupiter (growth, opportunity) — their current sign, house from natal Lagna and from the natal 10th, and the next ingress within 12 months. One short paragraph on each. Mention Rahu/Ketu briefly if their position is on the 10H axis.',
    }),
  },
  {
    id: 'career-remedies',
    title: 'වෘත්තීය ප්‍රතිකර්ම',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'a brass oil lamp glowing beside a single ruby and a yellow sapphire',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      const amatya = (chart.karakas || []).find(k => k.title === 'Amatyakaraka');
      // Use the general chooser, but pull out just the career-relevant ones
      // for the chapter. The chooser already favours lagna lord, AK, current
      // mahadasha lord, and weak planets — for a career report we additionally
      // surface the Amatyakaraka.
      const allRemedies = recommendRemedies(chart);
      return {
        currentDashaLord: cur?.maha?.lord || null,
        amatyakaraka: amatya,
        remedyRecommendations: allRemedies,
        note: 'CAREER REMEDIES — surface remedies for (a) the current mahadasha lord, (b) the Amatyakaraka, (c) any weak planets among Sun/Saturn/Mercury/Mars. Cover gem/finger/day, mantra + count, and donation/colour/direction from the deterministic tables. Do not invent gems.',
      };
    },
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

module.exports = { SECTIONS_CAREER };
