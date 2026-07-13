// Marriage Report outline — a ~30-35 page focused reading on partnership,
// spouse profile, marital timing, and compatibility factors.
//
// Anchors:
//   - 7th house (kalatra bhava) — partnership, marriage
//   - 7th lord — quality and flavour of marriage
//   - D9 Navamsa — the divisional chart for marriage and dharma
//   - Venus — spouse karaka (the universal partnership significator)
//   - Jupiter — husband karaka for women, blessings/sustenance for all
//   - Darakaraka (DK) — Jaimini's spouse significator
//   - Mangal Dosha — Mars affliction with classical cancellations
//   - Nakshatra metadata (gana, yoni, nadi, varna) — Ashtakuta compatibility
//   - 2H (family extension), 4H (domestic peace), 8H (longevity, intimacy),
//     12H (bed pleasures, foreign spouse)
//   - Current dasha + transit timing for marriage windows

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
    navamsaSign: p.navamsaSign,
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

const SECTIONS_MARRIAGE = [
  {
    id: 'cover',
    title: 'විවාහ වාර්තාව',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'two oil lamps burning side by side on a temple sill, single garland strung between them',
    facts: chart => ({
      reader: chart.name || 'ඔබ',
      birth: birthSummary(chart),
      note: 'COVER — one warm welcome paragraph. Mention this is the marriage-focused reading.',
    }),
  },
  {
    id: 'exec-summary-marriage',
    title: 'විවාහය — සංගෘහී දැක්ම',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'two interlinked lotus stems rising from still water, soft warm light',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      const dk = (chart.karakas || []).find(k => k.title === 'Darakaraka');
      return {
        seventhLord: signLord(chart.houses[6].signIndex),
        seventhOccupants: chart.houses[6].planets,
        venusPlacement: planetFacts(chart, 'Venus'),
        jupiterPlacement: planetFacts(chart, 'Jupiter'),
        darakaraka: dk,
        navamsaLagna: chart.navamsa?.lagna?.sign || null,
        currentMahadasha: cur?.maha?.lord || null,
        mangalDosha: chart.mangalDosha || null,
        note: 'EXECUTIVE SUMMARY — one tight page. Three short paragraphs: (1) the overall flavour of the marriage from 7H/7L/Venus, (2) the standing of D9 Lagna and Darakaraka, (3) what the current dasha period suggests for marriage timing or relationship work. No sub-headings.',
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
      note: 'NATAL CONTEXT — 2 short paragraphs reminding the reader of their lagna, moon, sun. No deep dive — just enough context to read the marriage chapters in.',
    }),
  },
  {
    id: 'seventh-house-deep',
    title: 'සප්තම භාවය — කලත්‍ර ස්ථානය',
    pageTarget: 5, illustrate: true, brief: false,
    visualHint: 'two figures walking side by side along a temple path at dusk, modest and intimate',
    facts: chart => {
      const seventh = chart.houses[6];
      const lord = signLord(seventh.signIndex);
      return {
        seventhHouse: seventh,
        seventhLord: lord,
        seventhLordPlacement: planetFacts(chart, lord),
        seventhOccupants: seventh.planets.map(n => ({ name: n, ...planetFacts(chart, n) })),
        aspectingPlanets: chart.planets
          .filter(p => ((p.signIndex + 6) % 12) === seventh.signIndex)
          .map(p => p.name),
        note: 'SEVENTH HOUSE — the meatiest chapter. Cover: (a) the sign on the 7th and the flavour it gives to partnership, (b) the 7th lord — where it sits and what that says about marriage outcomes, (c) any planets in the 7th and their colour, (d) any aspects to the 7th (every planet aspects its 7th). Sub-headings allowed.',
      };
    },
  },
  {
    id: 'navamsa-deep',
    title: 'නවාංශක (D9) — විවාහ චක්‍රය',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'a nine-petalled lotus mandala with a single tiny flame at its centre',
    facts: chart => {
      const nav = chart.navamsa;
      if (!nav) return { note: 'No navamsa data available.' };
      return {
        navamsaLagna: nav.lagna,
        navamsaLagnaLord: signLord(nav.lagna.signIndex),
        navamsaSeventhSign: nav.houses[6].sign,
        navamsaSeventhLord: signLord(nav.houses[6].signIndex),
        navamsaSeventhOccupants: nav.houses[6].planets,
        venusInNav: planet(chart, 'Venus')?.navamsaSign,
        jupiterInNav: planet(chart, 'Jupiter')?.navamsaSign,
        moonInNav: planet(chart, 'Moon')?.navamsaSign,
        marsInNav: planet(chart, 'Mars')?.navamsaSign,
        note: 'NAVAMSA — explain what D9 is (the marriage and dharma chart). Cover the D9 Lagna and its lord, the D9 7th house and its tenants, and the D9 placement of Venus, Jupiter, Moon, Mars. Sub-headings allowed. Under four pages.',
      };
    },
  },
  {
    id: 'venus-jupiter',
    title: 'සිකුරු සහ ගුරු — විවාහ කාරක ග්‍රහයෝ',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'a graceful pair of figures offering lotuses to a household shrine, evening lamplight',
    facts: chart => ({
      venus: planetFacts(chart, 'Venus'),
      venusCoTenants: chart.houses
        .find(h => h.planets.includes('Venus'))
        ?.planets.filter(n => n !== 'Venus') || [],
      jupiter: planetFacts(chart, 'Jupiter'),
      jupiterCoTenants: chart.houses
        .find(h => h.planets.includes('Jupiter'))
        ?.planets.filter(n => n !== 'Jupiter') || [],
      note: 'VENUS + JUPITER — Venus is the universal spouse karaka; Jupiter is especially the husband karaka for women and the blessing/dharma karaka for all. Sub-section per planet: where it sits, who it sits with, its strength, and what each suggests about the partner the reader is likely to attract. Under four pages.',
    }),
  },
  {
    id: 'darakaraka',
    title: 'දාරකාරක — ජෛමිනි කලත්‍ර කාරක',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'a single seal-ring resting on a folded silk cloth beside a small oil lamp',
    facts: chart => {
      const dk = (chart.karakas || []).find(k => k.title === 'Darakaraka');
      const ak = (chart.karakas || [])[0];
      return {
        atmakaraka: ak,
        darakaraka: dk,
        dkPlacement: dk ? planetFacts(chart, dk.planet) : null,
        note: 'DARAKARAKA — the Jaimini spouse-significator (lowest-degree planet among Sun..Saturn+Rahu in the 8-karaka scheme). Explain what the DK\'s nature reveals about the spouse\'s temperament. Tie it briefly to the Atmakaraka (soul direction). Sub-headings allowed.',
      };
    },
  },
  {
    id: 'spouse-portrait',
    title: 'සහකරුගේ ස්වරූපය',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'a partial silhouette of a single figure at a doorway, warm light spilling out from inside',
    facts: chart => {
      const seventh = chart.houses[6];
      const dk = (chart.karakas || []).find(k => k.title === 'Darakaraka');
      return {
        seventhSign: seventh.sign,
        seventhSignIndex: seventh.signIndex,
        seventhLord: signLord(seventh.signIndex),
        seventhLordPlacement: planetFacts(chart, signLord(seventh.signIndex)),
        seventhOccupants: seventh.planets,
        venus: planetFacts(chart, 'Venus'),
        jupiter: planetFacts(chart, 'Jupiter'),
        darakaraka: dk,
        navamsaSeventhSign: chart.navamsa?.houses?.[6]?.sign || null,
        note: 'SPOUSE PORTRAIT — synthesise the picture of the likely partner across (a) the 7H sign\'s qualities, (b) the 7L\'s placement, (c) Venus/Jupiter, (d) Darakaraka, (e) the D9 7H. 3-4 short paragraphs painting a coherent portrait — physical leanings, temperament, background. Counselling tone — these are tendencies, not certainties.',
      };
    },
  },
  {
    id: 'compatibility-factors',
    title: 'පෝරොන්දම් සඳහා සොයන තැන්',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'two open palm-leaf manuscripts overlapping, with a small kalasha between them',
    facts: chart => ({
      moonNakshatra: chart.moonNakshatra,
      moonRashi: planet(chart, 'Moon')?.sign,
      moonSignIndex: planet(chart, 'Moon')?.signIndex,
      note: 'COMPATIBILITY FACTORS — based on the reader\'s own moon nakshatra, explain what to look for in a partner\'s chart at match-making time. Cover (a) Gana (deva/manushya/rakshasa — which ganas pair well with the reader\'s), (b) Yoni (animal symbol — friendly vs hostile pairs), (c) Nadi (adi/madhya/antya — same nadi is the major dosha), (d) Varna (brahmin/kshatriya/vaishya/shudra — broad temperament match), (e) Rashi compatibility (bhakoot). One short paragraph per factor. This is descriptive, not a match — the reader will run the actual porondam separately.',
    }),
  },
  {
    id: 'mangal-dosha',
    title: 'කුජ දෝෂය — විවරණය සහ පරිහාර',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'a single small flame in a brass lamp at a household shrine, gentle quieting light around it',
    facts: chart => ({
      mangal: chart.mangalDosha || null,
      mars: planetFacts(chart, 'Mars'),
      note: 'MANGAL DOSHA — if the dosha is present, explain (a) from which reference points (Lagna/Moon/Venus) Mars triggers, (b) any cancellations that apply and what they mean in practice, (c) the practical attitude to take into match-making. If the dosha is absent, say so plainly and move on briefly. 2-3 short paragraphs.',
    }),
  },
  {
    id: 'marriage-timing',
    title: 'විවාහ කාලය — දශා කවුළු',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'a long unspooling palm-leaf scroll with three small medallions marking past, now, near future',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      const ads = currentMahadashaAntardashas(chart.dasha, today);
      const upc = upcomingMahadashas(chart.dasha, today, 3);
      const seventhLord = signLord(chart.houses[6].signIndex);
      return {
        today: today.toISOString().slice(0, 10),
        current: cur,
        currentMdAntardashas: ads,
        upcomingMahadashas: upc,
        pratyantarTable: chart.pratyantarTable || null,
        seventhLord,
        venusDashaSegments: (chart.dasha || []).filter(d => d.lord === 'Venus'),
        jupiterDashaSegments: (chart.dasha || []).filter(d => d.lord === 'Jupiter'),
        seventhLordDashaSegments: (chart.dasha || []).filter(d => d.lord === seventhLord),
        themes: DASHA_LORD_THEMES,
        note: 'MARRIAGE TIMING — favourable marriage windows are typically the mahadashas/antardashas of Venus, Jupiter, the 7th lord, and Rahu (in modern readings). Walk through (a) the current MD/AD/PD and whether it falls in any of those, (b) the next 2-3 mahadashas with one short paragraph each, (c) past Venus/Jupiter/7L periods the reader has already lived through (for context, if any). Tables fine.',
      };
    },
  },
  {
    id: 'transits-marriage',
    title: 'ඉදිරි මාස 12 — ග්‍රහ චාරය',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'a comet trailing slowly across a night sky over two distant pagodas',
    facts: chart => ({
      transits: chart.transits || null,
      saturn: chart.saturn || null,
      natalLagnaSign: chart.lagna.sign,
      natalSeventhSign: chart.houses[6].sign,
      natalVenusSign: planet(chart, 'Venus')?.sign,
      note: 'MARRIAGE TRANSITS — focus on (a) Jupiter\'s current sign and house from natal Lagna, natal Moon, natal 7H — Jupiter\'s transit is the classical marriage-trigger, (b) Saturn\'s current placement and any Sade Sati / Shani Dhaiya context, (c) Rahu/Ketu over the 7H axis if applicable. Mention the next ingress for each within 12 months. Under three pages.',
    }),
  },
  {
    id: 'marriage-remedies',
    title: 'විවාහ ප්‍රතිකර්ම',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'an offering tray with two lotus blossoms, betel leaves, an oil lamp, and a small kalasha',
    facts: chart => {
      const dk = (chart.karakas || []).find(k => k.title === 'Darakaraka');
      const seventhLord = signLord(chart.houses[6].signIndex);
      const allRemedies = recommendRemedies(chart);
      return {
        seventhLord,
        darakaraka: dk,
        mangalDoshaPresent: !!chart.mangalDosha?.present,
        remedyRecommendations: allRemedies,
        note: 'MARRIAGE REMEDIES — surface remedies for (a) Venus (always for harmony in relationships), (b) Jupiter (especially for women, and for blessings on the union), (c) the 7th lord, (d) the Darakaraka, (e) Mars if Mangal Dosha is present. Cover gem/finger/day, mantra + count, and donation/colour/direction from the deterministic tables. Do not invent gems not in the canonical list.',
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

module.exports = { SECTIONS_MARRIAGE };
