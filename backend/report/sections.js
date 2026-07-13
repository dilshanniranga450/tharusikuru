// Chapter outline for the Sinhala Vedic report.
//
// Each chapter declares:
//   id           — short slug, used in filenames + progress reporting
//   title        — Sinhala chapter title (shown in TOC + chapter heading)
//   pageTarget   — rough page count; fed to the writer prompt as a soft cap
//   illustrate   — true if this chapter should open with a Flux illustration
//   visualHint   — optional English hint that biases the visual brief
//   facts(chart) — pure function returning the JSON facts the writer prompt
//                  will receive. Each chapter asks only for what it needs.
//   static       — optional pre-baked HTML. When present, writer.js skips the
//                  LLM and uses this fragment directly (glossary / disclaimer).
//
// Chapter ORDER is topical (the 39-chapter map the user approved):
//   Opening → Foundations → Planets → Houses & Yogas → Doshas/Strength
//   → Divisional charts → Timing → Life areas → Closing.
// Existing IDs are preserved so per-chapter PDF slicing (chapter-extract.js)
// keeps working. P4 inserts strengths/ashtakavarga/transits/varshaphal into
// reserved slots once their compute is wired.

'use strict';

const { HOUSES, DASHA_LORD_THEMES, glossaryHtml, disclaimerHtml } = require('./glossary.js');
const {
  buildAllVargas, currentDasha, upcomingMahadashas, currentMahadashaAntardashas,
} = require('./chart-extras.js');
const { recommendRemedies } = require('./remedies.js');

// ---------------------------------------------------------- helpers --------

function planet(chart, name) {
  return chart.planets.find(p => p.name === name);
}
function houseOf(chart, planetName) {
  return chart.houses.findIndex(h => h.planets.includes(planetName)) + 1;
}
function aspectOf(chart, planetName) {
  // 7th-house aspect (every planet). Mars/Jupiter/Saturn have extras but
  // the writer prompt elaborates if needed.
  const p = planet(chart, planetName);
  if (!p) return null;
  return (p.signIndex + 6) % 12;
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

function lagnaFacts(chart) {
  return {
    sign: chart.lagna.sign,
    degree: chart.lagna.degreeFmt,
    moonNakshatra: chart.moonNakshatra,
    occupants: chart.houses[0].planets,
    lagnaLord: signLord(chart.lagna.signIndex),
  };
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
    combust: !!p.combust,
    aspectingHouse: ((aspectOf(chart, name) - chart.lagna.signIndex + 12) % 12) + 1,
    coTenants: chart.houses
      .find(h => h.planets.includes(name))
      ?.planets.filter(n => n !== name) || [],
  };
}

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
function signLord(idx) { return SIGN_LORDS[idx]; }

function asOfDate() {
  const now = new Date();
  const sltMidnight = new Date(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }) + 'T00:00:00Z');
  return sltMidnight;
}

// ---------------------------------------------------- chapter registry ----

const SECTIONS = [

  // ========== OPENING ==========

  {
    id: 'cover',
    title: 'හැඳින්වීම',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'lone Sinhalese astrologer reading palm-leaf manuscript by oil lamp at dusk, calm contemplative mood',
    facts: chart => ({
      reader: chart.name || 'ඔබ',
      birth: birthSummary(chart),
      lagna: chart.lagna.sign,
      moon: chart.moonNakshatra,
    }),
  },
  {
    id: 'exec-summary',
    title: 'ඔබේ හඳහනේ සංගෘහී දැක්ම',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a single open palm-leaf manuscript with a small oil lamp beside it, soft top-down light, contemplative',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      return {
        lagna: chart.lagna.sign,
        moonRashi: planet(chart, 'Moon')?.sign,
        moonNakshatra: chart.moonNakshatra,
        sun: planet(chart, 'Sun')?.sign,
        atmakaraka: chart.karakas?.[0] || null,
        topYogas: (chart.yogas || []).slice(0, 5).map(y => y.key),
        currentMahadasha: cur?.maha?.lord || null,
        mangalDoshaPresent: !!chart.mangalDosha?.present,
        sadeSatiActive: !!chart.saturn?.sadeSati?.active,
        note: 'EXECUTIVE SUMMARY — one tight page. Three short paragraphs: (1) overall flavour of the chart in 2-3 sentences, (2) the most significant strengths/yogas, (3) the most important caution / current period flavour. No sub-headings. No lists. Reader should finish in under 90 seconds.',
      };
    },
  },

  // ========== FOUNDATIONS ==========

  {
    id: 'glance',
    title: 'ඔබේ හඳහන — සංක්ෂිප්ත දැක්ම',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a traditional South Asian birth chart drawn on palm leaf, ornamental star border, soft saffron accents',
    facts: chart => ({
      lagna: lagnaFacts(chart),
      sun: planetFacts(chart, 'Sun'),
      moon: planetFacts(chart, 'Moon'),
      yogasFound: chart.yogas?.length || 0,
      yogaNames: (chart.yogas || []).map(y => y.nameSi || y.name || y.id || y.key || y).slice(0, 5),
    }),
  },
  {
    id: 'panchang',
    title: 'ජන්ම පඤ්චාංගය',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a small brass kalasha with five offerings — leaf, flower, coconut, betel, lamp — arranged on a banana leaf',
    facts: chart => ({
      panchang: chart.panchang,
      moonNakshatra: chart.moonNakshatra,
      note: 'PANCHANG — explain each of the five limbs for THIS birth: tithi (which lunar day, paksha meaning), vara (weekday + ruling planet), nakshatra (asterism + deity/gana/yoni/nadi/varna), yoga (auspicious quality), karana (half-tithi). 2-3 short paragraphs. One sub-heading per limb is OK.',
    }),
  },
  {
    id: 'atmakaraka',
    title: 'ආත්මකාරක සහ ජෛමිනි කාරකයෝ',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a single lit oil lamp at the centre of a seven-petalled lotus, each petal subtly different in tone',
    facts: chart => ({
      karakas: chart.karakas || [],
      note: 'KARAKAS — Atmakaraka is the soul-significator (highest-degree planet). Explain what AK reveals about the reader\'s soul purpose. Then briefly cover the other six karakas (Amatya/Bhratri/Matri/Putra/Gnati/Dara) — each in one sentence linking the planet\'s nature to its karaka role. Under two pages.',
    }),
  },
  {
    id: 'lagna',
    title: 'ඔබේ ලග්නය — ජීවිතයේ මූලික ස්වරූපය',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'figure standing at sunrise with hands raised in a calm pranama gesture, dawn light, simple cotton clothing',
    facts: chart => ({
      lagna: lagnaFacts(chart),
      occupants: chart.houses[0].planets.map(n => ({ name: n, ...planetFacts(chart, n) })),
      lagnaLordHouse: houseOf(chart, signLord(chart.lagna.signIndex)),
      lagnaLordSign: planet(chart, signLord(chart.lagna.signIndex))?.sign,
    }),
  },
  {
    id: 'moon',
    title: 'චන්ද්‍ර — ඔබේ සිතේ ස්වභාවය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'serene crescent moon over still lotus pond, single figure seated in meditation on the bank',
    facts: chart => ({ moon: planetFacts(chart, 'Moon'), nakshatra: chart.moonNakshatra }),
  },
  {
    id: 'sun',
    title: 'රවි — ඔබේ ආත්ම ශක්තිය සහ පියා',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'rising sun behind a temple silhouette at dawn, single figure standing in respectful vandana',
    facts: chart => ({ sun: planetFacts(chart, 'Sun') }),
  },

  // ========== PLANETS ==========

  {
    id: 'mars',
    title: 'කුජ — ක්‍රියා ශක්තිය සහ සහෝදරයින්',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'classical Indian warrior with bow drawn, calm focused expression, traditional armor, dawn light',
    facts: chart => ({ mars: planetFacts(chart, 'Mars') }),
  },
  {
    id: 'mercury',
    title: 'බුධ — මනස, ඉගෙනීම සහ සන්නිවේදනය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a young scribe seated cross-legged with a stylus and palm leaf, scrolls beside him, oil lamp on a low table',
    facts: chart => ({ mercury: planetFacts(chart, 'Mercury') }),
  },
  {
    id: 'jupiter',
    title: 'ගුරු — ඥානය, වාසනාව සහ දරුවන්',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a benevolent elder teacher seated under a banyan tree with students gathered in a half-circle',
    facts: chart => ({ jupiter: planetFacts(chart, 'Jupiter') }),
  },
  {
    id: 'venus',
    title: 'සිකුරු — ආදරය, සැපත සහ විවාහය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a graceful single figure offering a lotus, simple silk dress, soft saffron and burgundy accents',
    facts: chart => ({ venus: planetFacts(chart, 'Venus') }),
  },
  {
    id: 'saturn',
    title: 'සෙනසුරු — විනය, ප්‍රමාදය සහ දිගුකාලීන ශිල්පය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a weathered older worker patiently shaping clay on a potter\'s wheel, lamplight, deep evening',
    facts: chart => ({ saturn: planetFacts(chart, 'Saturn') }),
  },
  {
    id: 'rahuketu',
    title: 'රාහු සහ කේතු — කර්ම අක්ෂය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a serpentine motif winding across the sky between two stars, a single contemplative figure standing below',
    facts: chart => ({
      rahu: planetFacts(chart, 'Rahu'),
      ketu: planetFacts(chart, 'Ketu'),
    }),
  },

  // ========== HOUSES & YOGAS ==========

  {
    id: 'houses',
    title: 'ද්වාදශ භාවයන් — ඔබේ ජීවිතයේ ක්ෂේත්‍ර දොළහ',
    pageTarget: 8,
    illustrate: true,
    visualHint: 'a traditional twelve-petalled lotus mandala with each petal showing a tiny daily-life scene',
    facts: chart => ({
      houses: chart.houses.map((h, i) => ({
        number: h.number,
        sign: h.sign,
        signLord: signLord(h.signIndex),
        occupants: h.planets,
        karaka: HOUSES[i].si,
        area: HOUSES[i].area,
      })),
    }),
  },
  {
    id: 'yogas',
    title: 'ඔබේ හඳහනේ යෝග',
    pageTarget: 6,
    illustrate: true,
    visualHint: 'a stylised composition of two planets joining over a kalasha (sacred pot), ornamental star background',
    facts: chart => ({
      yogas: (chart.yogas || []).map(y => ({
        id: y.id || null,
        key: y.key || null,
        name: y.name || y.id || y.key || null,
        body: y.body || null,
        planets: y.planets || [],
        link: y.link || null,
        variant: y.variant || null,
        type: y.type || null,
        rahuHouse: y.rahuHouse || null,
        sourceHouse: y.sourceHouse || null,
        placedInHouse: y.placedInHouse || null,
      })),
    }),
  },

  // ========== DOSHAS & STRENGTH ==========

  {
    id: 'doshas',
    title: 'දෝෂ විවරණය',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'a small lamp held up to a shaded niche in an old temple wall, partial light revealing a carved figure',
    facts: chart => {
      const ks = (chart.yogas || []).find(y => y.key === 'kala_sarpa');
      return {
        mangal: chart.mangalDosha || null,
        kalaSarpa: ks ? { present: true, type: ks.type, rahuHouse: ks.rahuHouse } : { present: false },
        saturn: chart.saturn || null,
        note: 'DOSHAS — cover (a) Mangal/Kuja Dosha: whether present, from which reference (Lagna/Moon/Venus), any cancellations and what they mean; (b) Kala Sarpa: present or not, if yes name the variety and what it emphasises; (c) Saturn afflictions: Sade Sati phase if active, Shani Dhaiya if applicable. Counselling tone — these are tendencies, not curses. Three short sub-sections with <h3> headings.',
      };
    },
  },

  {
    id: 'strengths',
    title: 'ග්‍රහ බල — ෂඩ්බල සහ භාව බල',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'a set of bronze weighing scales balanced on a stone pedestal, soft light, single figure looking on',
    facts: chart => ({
      shadbala: chart.shadbala || {},
      bhavaBala: chart.bhavaBala || [],
      note: 'STRENGTHS — open with a 1-paragraph explanation of what Shadbala measures (six components in Rupas). Then a short paragraph per planet calling out those at or above the BPHS requirement vs those below; pick the 2 weakest planets and the 2 strongest for closer comment. Close with a paragraph on Bhava Bala highlighting the 2 strongest houses + the 2 weakest. Sub-headings allowed. The deterministic table can be tabulated in the prose as needed.',
    }),
  },
  {
    id: 'ashtakavarga',
    title: 'අෂ්ටකවර්ග — බින්න සහ සර්ව',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a square grid of 12 small lotus medallions arranged in concentric tiers, each glowing softly',
    facts: chart => ({
      ashtakavarga: chart.ashtakavarga || null,
      note: 'ASHTAKAVARGA — explain BAV and SAV in plain Sinhala. Walk through what a "strong" house (SAV ≥ 30) means and pick the 2 houses with the highest SAV and the 2 lowest. One short paragraph per planet\'s BAV is optional; do not exceed three pages. SAV total should always be 337.',
    }),
  },

  // ========== DIVISIONAL CHARTS ==========

  {
    id: 'navamsa',
    title: 'නවාංශක (D9) — විවාහය සහ අභ්‍යන්තර සාරය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'two figures exchanging garlands in a traditional South Asian wedding ritual, modest and tender',
    facts: chart => ({
      navamsa: chart.navamsa,
      venusInNav: chart.planets.find(p => p.name === 'Venus')?.navamsaSign,
      jupiterInNav: chart.planets.find(p => p.name === 'Jupiter')?.navamsaSign,
    }),
  },
  {
    id: 'vargas',
    title: 'ෂෝඩශවර්ග — වර්ග කොටු දහසය',
    pageTarget: 6,
    illustrate: true,
    visualHint: 'sixteen small framed mandalas arranged in an ornamental grid on a palm-leaf, each subtly different in motif',
    facts: chart => buildAllVargas(chart),
  },

  // ========== TIMING ==========

  {
    id: 'dasha-intro',
    title: 'විම්ශෝත්තරී දශාව — ඔබේ ජීවිත කාලරේඛාව',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'a long unspooling palm-leaf scroll with nine small medallions along its length, each marked by a planet symbol',
    facts: chart => ({
      mahadashas: chart.dasha.map(d => ({ ...d })),
      themes: DASHA_LORD_THEMES,
    }),
  },
  {
    id: 'dasha-walk',
    title: 'මහා දශා — එක එකින් කියවීමක්',
    pageTarget: 10,
    illustrate: false,
    facts: chart => ({
      mahadashas: chart.dasha.map(d => ({ ...d, theme: DASHA_LORD_THEMES[d.lord] || '' })),
    }),
  },
  {
    id: 'current',
    title: 'ඔබේ වර්තමාන කාලය — මහා දශා, අන්තර්දශා සහ ප්‍රත්‍යන්තර',
    pageTarget: 5,
    illustrate: true,
    visualHint: 'a single figure looking up at three concentric ripples on a still pool, lamp casting one steady light',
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
      };
    },
  },

  {
    id: 'transits',
    title: 'වර්තමාන ග්‍රහ චාරය (ගෝචර)',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a slow comet trailing across a night sky over a still pagoda, three smaller stars marking key planets',
    facts: chart => ({
      transits: chart.transits || null,
      saturn: chart.saturn || null,
      natalLagnaSign: chart.lagna.sign,
      natalMoonSign: chart.planets.find(p => p.name === 'Moon')?.sign,
      note: 'TRANSITS — focus on Saturn, Jupiter, Rahu/Ketu only (the slow movers that shape multi-year flavour). For each: current sign, house from natal Lagna, house from natal Moon, next sign ingress date if within 12 months. Sub-headings per planet are fine. Close with a paragraph on Sade Sati / Shani Dhaiya if active. Under three pages.',
    }),
  },
  {
    id: 'varshaphal',
    title: 'වර්ෂඵල — මේ වසරේ දැක්ම',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'a single oil lamp burning in front of a small annual almanac, year date subtly visible',
    facts: chart => ({
      varshaphal: chart.varshaphal || null,
      note: 'VARSHAPHAL — open with one paragraph on what the annual chart represents (the solar return). Cover (a) the year\'s Lagna sign and its flavour, (b) Muntha\'s house from natal Lagna and what that emphasises, (c) the Varshesha (year lord) and where it sits in the varshaphal chart. Counselling tone — these are seasons of life, not certainties. Under four pages.',
    }),
  },

  // ========== LIFE AREAS ==========

  {
    id: 'career',
    title: 'රැකියාව සහ ආදායම',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'a craftsman at a worktable, tools laid out neatly, light falling from a high window',
    facts: chart => ({
      tenthHouse: chart.houses[9],
      tenthLord: signLord(chart.houses[9].signIndex),
      eleventhHouse: chart.houses[10],
      saturn: planetFacts(chart, 'Saturn'),
      mercury: planetFacts(chart, 'Mercury'),
      sun: planetFacts(chart, 'Sun'),
      d10: buildAllVargas(chart).D10,
    }),
  },
  {
    id: 'wealth',
    title: 'ධනය සහ ආදායම',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a small overflowing kalasha of grains and gold coins on a household altar, modest and prosperous',
    facts: chart => ({
      secondHouse: chart.houses[1],
      secondLord: signLord(chart.houses[1].signIndex),
      eleventhHouse: chart.houses[10],
      eleventhLord: signLord(chart.houses[10].signIndex),
      jupiter: planetFacts(chart, 'Jupiter'),
      venus: planetFacts(chart, 'Venus'),
      dhanaYogas: (chart.yogas || []).filter(y => y.key === 'dhana_yoga' || y.key === 'raj_yoga'),
      note: 'WEALTH — 2-3 short paragraphs. Cover (a) the natural disposition toward wealth (2H, Jupiter, Venus), (b) the earning channels (10H/11H lords, any Dhana Yogas detected), (c) one practical attitude/habit suggestion. No sub-headings. Under one page.',
    }),
  },
  {
    id: 'marriage',
    title: 'විවාහය සහ බන්ධුතා',
    pageTarget: 4,
    illustrate: true,
    visualHint: 'two figures walking side by side along a temple path at dusk, modest and intimate',
    facts: chart => ({
      seventhHouse: chart.houses[6],
      seventhLord: signLord(chart.houses[6].signIndex),
      venus: planetFacts(chart, 'Venus'),
      jupiter: planetFacts(chart, 'Jupiter'),
      navamsa: chart.navamsa,
      mangalDosha: chart.mangalDosha || null,
      moonYoni: chart.moonNakshatra?.meta?.yoni,
      moonGana: chart.moonNakshatra?.meta?.gana,
    }),
  },
  {
    id: 'children-family',
    title: 'දරුවන් සහ පුත්‍රසන්තති',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a parent reading from a palm-leaf manuscript to a child seated on a low mat, oil lamp',
    facts: chart => ({
      fifthHouse: chart.houses[4],
      fifthLord: signLord(chart.houses[4].signIndex),
      jupiter: planetFacts(chart, 'Jupiter'),
      d7: buildAllVargas(chart).D7,
      putraKaraka: (chart.karakas || []).find(k => k.title === 'Putrakaraka') || null,
      note: 'CHILDREN — focus only on children/progeny (5H, Jupiter, Putrakaraka, D7). Parents are now covered in their own chapter. Under one page.',
    }),
  },
  {
    id: 'parents',
    title: 'මාපියන් සහ පෙළපත',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'an old framed photograph of an elder couple, oil lamp burning on a small shrine beside it',
    facts: chart => ({
      fourthHouse: chart.houses[3],
      fourthLord: signLord(chart.houses[3].signIndex),
      moon: planetFacts(chart, 'Moon'),
      ninthHouse: chart.houses[8],
      ninthLord: signLord(chart.houses[8].signIndex),
      sun: planetFacts(chart, 'Sun'),
      d12: buildAllVargas(chart).D12,
      matriKaraka: (chart.karakas || []).find(k => k.title === 'Matrikaraka') || null,
      note: 'PARENTS — 2-3 short paragraphs covering mother (4H + Moon + Matrikaraka + D12) and father (9H + Sun + D12). Tone respectful, descriptive of relationship-flavour, not predictive of events. Under two pages.',
    }),
  },
  {
    id: 'health',
    title: 'සෞඛ්‍යය සහ ශාරීරික ශක්තිය',
    pageTarget: 3,
    illustrate: true,
    visualHint: 'a meditative figure performing simple yoga asana at sunrise on a riverbank',
    facts: chart => ({
      lagna: lagnaFacts(chart),
      sixthHouse: chart.houses[5],
      sixthLord: signLord(chart.houses[5].signIndex),
      eighthHouse: chart.houses[7],
      moon: planetFacts(chart, 'Moon'),
      sun: planetFacts(chart, 'Sun'),
      mars: planetFacts(chart, 'Mars'),
      saturn: chart.saturn || null,
    }),
  },
  {
    id: 'property',
    title: 'දේපළ, වාහන සහ ස්ථාවර සම්පත්',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a modest tile-roofed home with a coconut tree, small jeep parked in the front yard',
    facts: chart => ({
      fourthHouse: chart.houses[3],
      fourthLord: signLord(chart.houses[3].signIndex),
      mars: planetFacts(chart, 'Mars'),
      venus: planetFacts(chart, 'Venus'),
      saturn: planetFacts(chart, 'Saturn'),
      d4: buildAllVargas(chart).D4,
      note: 'PROPERTY — 2 short paragraphs. (a) Land/home prospects (4H lord, Mars, Saturn, D4). (b) Vehicles + comfort goods (Venus). One pragmatic suggestion at the end. Under two pages.',
    }),
  },
  {
    id: 'education',
    title: 'අධ්‍යාපනය සහ විද්‍යා මාර්ග',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a small library nook with palm-leaf manuscripts stacked, single oil lamp casting warm light',
    facts: chart => ({
      fourthHouse: chart.houses[3],
      fifthHouse: chart.houses[4],
      ninthHouse: chart.houses[8],
      mercury: planetFacts(chart, 'Mercury'),
      jupiter: planetFacts(chart, 'Jupiter'),
      d24: buildAllVargas(chart).D24,
      note: 'EDUCATION — 2 short paragraphs covering (a) learning style + capacity (4H, 5H, Mercury, D24), (b) suitable fields / higher-study leanings (9H, Jupiter). Under two pages.',
    }),
  },
  {
    id: 'travel',
    title: 'විදේශ ගමන් සහ සංචාර',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a single figure with a small bundle walking toward a distant ship at a quiet harbour at dawn',
    facts: chart => ({
      thirdHouse: chart.houses[2],
      ninthHouse: chart.houses[8],
      twelfthHouse: chart.houses[11],
      rahu: planetFacts(chart, 'Rahu'),
      moon: planetFacts(chart, 'Moon'),
      note: 'TRAVEL — 1-2 short paragraphs. Short journeys (3H), long/foreign journeys (9H, 12H), restless/foreign-pull tendency (Rahu, 12H). Under two pages.',
    }),
  },
  {
    id: 'spirituality',
    title: 'ආධ්‍යාත්මිකත්වය සහ මෝක්ෂ මාර්ගය',
    pageTarget: 2,
    illustrate: true,
    visualHint: 'a single seated figure under a bo tree at dawn, soft halo of light, deeply still',
    facts: chart => ({
      ninthHouse: chart.houses[8],
      ninthLord: signLord(chart.houses[8].signIndex),
      twelfthHouse: chart.houses[11],
      jupiter: planetFacts(chart, 'Jupiter'),
      ketu: planetFacts(chart, 'Ketu'),
      atmakaraka: chart.karakas?.[0] || null,
      note: 'SPIRITUALITY — 1-2 short paragraphs. Religious leaning (9H, Jupiter), renunciation / moksha pull (12H, Ketu, Atmakaraka). Honour both devotional and contemplative paths. Under two pages.',
    }),
  },

  // ========== CLOSING ==========

  {
    id: 'remedies',
    title: 'ප්‍රතිකර්ම සහ අවසන් වදන්',
    pageTarget: 5,
    illustrate: true,
    visualHint: 'an offering tray with flowers, betel leaves, an oil lamp and a small kalasha pot, simple and reverent',
    facts: chart => {
      const today = asOfDate();
      const cur = currentDasha(chart.dasha, today);
      return {
        currentDashaLord: cur?.maha.lord || null,
        currentAntarLord: cur?.antar.lord || null,
        saturn: planetFacts(chart, 'Saturn'),
        moon: planetFacts(chart, 'Moon'),
        weakerPlanets: chart.planets
          .filter(p => p.retrograde || p.combust || p.name === 'Saturn' || p.name === 'Mars')
          .map(p => p.name),
        // Deterministic remedies — planet → gemstone, rudraksha, mantra,
        // donation/colour/direction/fasting. The chooser focuses on the
        // Lagna lord, Atmakaraka, current mahadasha lord, and any combust/
        // debilitated/dusthana planets. The LLM elaborates on these rather
        // than inventing recommendations.
        remedyRecommendations: recommendRemedies(chart),
        note: 'REMEDIES — 5 short sub-sections with <h3> headings: (1) ආරක්ෂක ග්‍රහයෝ — explain why the focus planets were chosen (lagna lord, atmakaraka, current dasha lord, any weak planets), (2) රත්න — gemstone recommendations from the deterministic table, with finger/metal/day, (3) රුද්‍රාක්ෂ — appropriate mukhi rudraksha, (4) මන්ත්‍ර — bija mantras for the focus planets and recommended count, (5) දාන, වර්ණ සහ දිශා — donations, colours, fasting days. Do not invent gems or counts not in the facts.',
      };
    },
  },

  // ========== BACK MATTER (static HTML — no LLM call) ==========

  {
    id: 'glossary',
    title: 'ශබ්ද කෝෂය',
    pageTarget: 2,
    illustrate: false,
    static: glossaryHtml(),
  },
  {
    id: 'disclaimer',
    title: 'අවසන් සටහන සහ පැහැදිලි කිරීම',
    pageTarget: 1,
    illustrate: false,
    static: disclaimerHtml(),
  },
];

module.exports = { SECTIONS, asOfDate, signLord };
