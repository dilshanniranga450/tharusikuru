// Porondam (Ashta Kuta / Guna Milan) Report outline — a ~30-35 page couple
// compatibility reading for TWO natal charts.
//
// This report is unusual: it is about a PAIR, not one reader. The job runner
// (jobs.js) builds a "composite" chart for person A and hangs the partner's
// chart and the computed match off it:
//   chart            — person A's enriched natal chart
//   chart.partner    — person B's enriched natal chart
//   chart.porondam   — computePorondam(chartA, chartB) result (see porondam.js)
//   chart.isPorondam — true (flips the writer into couple-framing mode)
//
// Anchors:
//   - The 8 Ashta Kuta (Guna Milan) factors, 36 points total
//       Varna(1) Vashya(2) Tara(3) Yoni(4) Graha Maitri(5) Gana(6) Bhakoot(7) Nadi(8)
//   - Both natal Moons (sign, nakshatra, nakshatra lord) — the heart of the match
//   - Mangal (Kuja) Dosha for each, and the combined picture
//   - D9 Navamsa of both — the marriage divisional chart
//   - Each chart's marriage-timing dashas (Venus / Jupiter / 7th lord windows)

'use strict';

const { glossaryHtml, disclaimerHtml, DASHA_LORD_THEMES } = require('./glossary.js');
const { currentDasha, upcomingMahadashas } = require('./chart-extras.js');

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

// Names used throughout the report. Fall back to neutral Sinhala labels when
// a name wasn't supplied so the prose never says "null".
function nameA(chart) { return chart.name || 'පළමු අය'; }
function nameB(chart) { return (chart.partner && chart.partner.name) || 'දෙවැනි අය'; }

// Sinhala labels + life-area theme for each of the 8 kutas.
const KUTA_SI = {
  varna:   { label: 'වර්ණ',          max: 1, theme: 'අධ්‍යාත්මික හා මානසික පරිණතභාවය' },
  vashya:  { label: 'වශ්‍ය',         max: 2, theme: 'අන්‍යෝන්‍ය ආකර්ෂණය හා බලය' },
  tara:    { label: 'තාරා (දින)',    max: 3, theme: 'සෞභාග්‍යය හා සෞඛ්‍යය' },
  yoni:    { label: 'යෝනි',          max: 4, theme: 'ශාරීරික හා ලිංගික ගැළපීම' },
  maitri:  { label: 'ග්‍රහ මෛත්‍රී', max: 5, theme: 'මානසික හා බුද්ධිමය මිත්‍රත්වය' },
  gana:    { label: 'ගණ',            max: 6, theme: 'ස්වභාවය හා දෛනික හැසිරීම' },
  bhakoot: { label: 'භකූට (රාශි)',   max: 7, theme: 'චිත්තවේගීය බැඳීම හා පවුලේ සමෘද්ධිය' },
  nadi:    { label: 'නාඩි',          max: 8, theme: 'සෞඛ්‍යය හා දරු සම්පත' },
};

const VERDICT_SI = {
  excellent:      'ඉතා හොඳ ගැළපීමක්',
  verygood:       'හොඳ ගැළපීමක්',
  acceptable:     'පිළිගත හැකි ගැළපීමක්',
  notrecommended: 'අවධානයෙන් සැලකිය යුතු ගැළපීමක්',
};

function kutaByKey(porondam, key) {
  return (porondam?.kutas || []).find(k => k.key === key) || null;
}

// Flatten the porondam.kutas into an LLM-friendly array with Sinhala labels.
function kutaFacts(porondam) {
  return (porondam?.kutas || []).map(k => ({
    key: k.key,
    label: KUTA_SI[k.key]?.label || k.key,
    theme: KUTA_SI[k.key]?.theme || '',
    score: k.score,
    max: k.max,
    detail: { a: k.a, b: k.b, pair: k.pair, forward: k.forward, backward: k.backward, detail: k.detail },
  }));
}

function matchSummary(chart) {
  const por = chart.porondam || {};
  const max = por.max || 36;
  return {
    total: por.total, max,
    pct: max ? Math.round((por.total || 0) / max * 100) : 0,
    verdictKey: por.verdict || null,
    verdict: VERDICT_SI[por.verdict] || null,
    moons: por.moons || null,
  };
}

const SECTIONS_PORONDAM = [
  {
    id: 'cover',
    title: 'පොරොන්දම් වාර්තාව',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'two oil lamps burning side by side on a temple sill, a single jasmine garland strung between them, warm dusk light',
    facts: chart => ({
      personA: nameA(chart),
      personB: nameB(chart),
      birthA: birthSummary(chart),
      birthB: chart.partner ? birthSummary(chart.partner) : null,
      match: matchSummary(chart),
      note: 'COVER — one warm welcome paragraph. Name both people. Say plainly this is a porondam (Ashta Kuta) compatibility reading prepared from their two birth charts. Do not give the score here.',
    }),
  },
  {
    id: 'por-summary',
    title: 'ගැළපීම — සංගෘහී දැක්ම',
    pageTarget: 2, illustrate: true, brief: true,
    visualHint: 'two interlinked lotus stems rising from still water, soft warm light',
    facts: chart => {
      const por = chart.porondam || {};
      return {
        personA: nameA(chart), personB: nameB(chart),
        match: matchSummary(chart),
        kutas: kutaFacts(por),
        mangalA: chart.mangalDosha || null,
        mangalB: chart.partner?.mangalDosha || null,
        note: 'EXECUTIVE SUMMARY — one tight page, three short paragraphs. (1) State the total score out of 36 AND the overall compatibility as a percentage (match.pct, e.g. "36න් 23ක් — එනම් 64%ක ගැලපීමක්"), then say what that band means in plain words (use the Sinhala verdict given). (2) Name the two or three kutas that scored strongest and the one or two that scored lowest, in everyday language. (3) Note whether Mangal Dosha is a factor for either person and the overall tone the couple should carry into the decision. Balanced, non-alarming, honest. No sub-headings.',
      };
    },
  },
  {
    id: 'por-charts',
    title: 'හඳහන් දෙක — මූලික පිහිටීම්',
    pageTarget: 3, illustrate: false, brief: false,
    facts: chart => ({
      personA: nameA(chart), personB: nameB(chart),
      a: { lagna: chart.lagna.sign, moon: planetFacts(chart, 'Moon'), sun: planetFacts(chart, 'Sun'),
           moonNakshatra: chart.moonNakshatra },
      b: chart.partner ? {
        lagna: chart.partner.lagna.sign, moon: planetFacts(chart.partner, 'Moon'),
        sun: planetFacts(chart.partner, 'Sun'), moonNakshatra: chart.partner.moonNakshatra,
      } : null,
      note: 'TWO CHARTS — introduce both natal charts side by side (the diagrams are placed for you above). One short paragraph per person: their lagna, moon rashi + nakshatra, and sun. Then one paragraph noting how their two moon signs / nakshatras sit relative to each other, since the whole porondam is built from the Moon. Keep it factual and brief — the deep kuta analysis comes next.',
    }),
  },
  {
    id: 'por-ashtakuta',
    title: 'අෂ්ට කූට පොරොන්දම් — ලකුණු 36',
    pageTarget: 5, illustrate: true, brief: false,
    visualHint: 'two open palm-leaf manuscripts overlapping, a small brass kalasha between them, eight tiny flames in a row',
    facts: chart => {
      const por = chart.porondam || {};
      return {
        personA: nameA(chart), personB: nameB(chart),
        match: matchSummary(chart),
        kutas: kutaFacts(por),
        note: 'ASHTA KUTA OVERVIEW — the central chapter (the scored table is placed above). Open with one paragraph explaining what the 8 kutas are and that they total 36 points. Then walk through ALL EIGHT in order — varna, vashya, tara, yoni, maitri, gana, bhakoot, nadi — one short paragraph each: what that kuta measures (use the theme), what it scored out of its max, and what that score means for this couple in plain words. Use the canonical Sinhala kuta labels given. Close with one paragraph restating the total and the verdict band. Sub-headings (one per kuta) are welcome.',
      };
    },
  },
  {
    id: 'por-nakshatra-kutas',
    title: 'නක්ෂත්‍ර පදනම් කූට — යෝනි, ගණ, නාඩි, තාරා',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'a ring of twenty-seven small stars around two facing crescent moons, indigo and gold',
    facts: chart => {
      const por = chart.porondam || {};
      return {
        personA: nameA(chart), personB: nameB(chart),
        moons: por.moons || null,
        yoni: { ...KUTA_SI.yoni, ...kutaByKey(por, 'yoni') },
        gana: { ...KUTA_SI.gana, ...kutaByKey(por, 'gana') },
        nadi: { ...KUTA_SI.nadi, ...kutaByKey(por, 'nadi') },
        tara: { ...KUTA_SI.tara, ...kutaByKey(por, 'tara') },
        note: 'NAKSHATRA-BASED KUTAS — the four kutas that come from the birth stars: Yoni (physical/temperamental fit), Gana (deva/manushya/rakshasa temperament), Nadi (health & progeny — same nadi is the major dosha), Tara (the 9-fold star cycle for mutual fortune). One sub-section per kuta: name the two people\'s values, the score, and what it means warmly and practically. If Nadi scored 0 (same nadi), explain it calmly — note classical relievers exist and that one factor does not decide a marriage. Counselling tone.',
      };
    },
  },
  {
    id: 'por-rashi-kutas',
    title: 'රාශි පදනම් කූට — වර්ණ, වශ්‍ය, මෛත්‍රී, භකූට',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'two zodiac wheels gently overlapping, lamplight catching the rims',
    facts: chart => {
      const por = chart.porondam || {};
      return {
        personA: nameA(chart), personB: nameB(chart),
        moons: por.moons || null,
        varna:   { ...KUTA_SI.varna,   ...kutaByKey(por, 'varna') },
        vashya:  { ...KUTA_SI.vashya,  ...kutaByKey(por, 'vashya') },
        maitri:  { ...KUTA_SI.maitri,  ...kutaByKey(por, 'maitri') },
        bhakoot: { ...KUTA_SI.bhakoot, ...kutaByKey(por, 'bhakoot') },
        note: 'RASHI-BASED KUTAS — the four kutas that come from the Moon sign and its lord: Varna (mental/spiritual maturity), Vashya (mutual influence & attraction), Graha Maitri (friendship between the two Moon-sign lords — mental rapport), Bhakoot (the Moon-sign distance — emotional bond and household prosperity). One sub-section per kuta: the two values, the score, and the everyday meaning. If Bhakoot scored 0, explain the dosha gently and note that strong Graha Maitri or other factors soften it. Warm, practical.',
      };
    },
  },
  {
    id: 'por-mangal',
    title: 'කුජ දෝෂය — දෙදෙනාම',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'two small brass lamps at a household shrine, one slightly brighter, calm quieting light around them',
    facts: chart => ({
      personA: nameA(chart), personB: nameB(chart),
      mangalA: chart.mangalDosha || null,
      marsA: planetFacts(chart, 'Mars'),
      mangalB: chart.partner?.mangalDosha || null,
      marsB: chart.partner ? planetFacts(chart.partner, 'Mars') : null,
      note: 'MANGAL DOSHA (both people) — for EACH person say whether Kuja/Mangal Dosha is present and from which reference points (Lagna/Moon/Venus) Mars triggers it. Then the key classical principle: when BOTH partners carry the dosha it largely cancels, and several other cancellations exist. Give the couple a calm, practical reading of where they stand. If neither has it, say so plainly. 2-4 short paragraphs. Never frighten — this is guidance.',
    }),
  },
  {
    id: 'por-navamsa',
    title: 'නවාංශක (D9) — විවාහ චක්‍රය දෙක',
    pageTarget: 4, illustrate: true, brief: false,
    visualHint: 'two nine-petalled lotus mandalas side by side, a single thread linking their centres',
    facts: chart => {
      const navA = chart.navamsa, navB = chart.partner?.navamsa;
      return {
        personA: nameA(chart), personB: nameB(chart),
        a: navA ? {
          navamsaLagna: navA.lagna, navamsaLagnaLord: signLord(navA.lagna.signIndex),
          navamsaSeventhSign: navA.houses[6].sign, venusInNav: planet(chart, 'Venus')?.navamsaSign,
          jupiterInNav: planet(chart, 'Jupiter')?.navamsaSign, moonInNav: planet(chart, 'Moon')?.navamsaSign,
        } : null,
        b: navB ? {
          navamsaLagna: navB.lagna, navamsaLagnaLord: signLord(navB.lagna.signIndex),
          navamsaSeventhSign: navB.houses[6].sign, venusInNav: planet(chart.partner, 'Venus')?.navamsaSign,
          jupiterInNav: planet(chart.partner, 'Jupiter')?.navamsaSign, moonInNav: planet(chart.partner, 'Moon')?.navamsaSign,
        } : null,
        note: 'NAVAMSA (D9) — explain that D9 is the marriage and dharma chart (the diagrams are placed above). One sub-section per person covering their D9 Lagna and lord, D9 7th house, and the D9 placement of Venus, Jupiter and Moon. Then one short paragraph reading the two D9 charts together — do their marriage charts point in compatible directions? Under four pages.',
      };
    },
  },
  {
    id: 'por-synthesis',
    title: 'ශක්තීන් සහ අවධානය යොමු කළ යුතු තැන්',
    pageTarget: 3, illustrate: true, brief: false,
    visualHint: 'two hands placing a single lit lamp together onto a shared brass tray',
    facts: chart => {
      const por = chart.porondam || {};
      const kutas = kutaFacts(por);
      const strong = kutas.filter(k => k.score >= k.max * 0.75).map(k => k.label);
      const weak = kutas.filter(k => k.score <= k.max * 0.25).map(k => k.label);
      return {
        personA: nameA(chart), personB: nameB(chart),
        match: matchSummary(chart),
        strongAreas: strong, weakAreas: weak,
        mangalEither: !!(chart.mangalDosha?.present || chart.partner?.mangalDosha?.present),
        note: 'SYNTHESIS — pull the whole reading together. (1) One paragraph on the relationship\'s natural strengths (the high-scoring kutas — what comes easily to this couple). (2) One paragraph on the areas needing conscious effort (the low-scoring kutas / any dosha — framed as things to be aware of and work on, never as doom). (3) One closing paragraph of balanced perspective: porondam is guidance, the two people\'s maturity and effort matter most. Warm, honest, encouraging.',
      };
    },
  },
  {
    id: 'por-timing',
    title: 'විවාහ කාලය — දෙදෙනාගේ දශා',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'two unspooling palm-leaf scrolls meeting at a single tied ribbon',
    facts: chart => {
      const today = asOfDate();
      const curA = currentDasha(chart.dasha, today);
      const curB = chart.partner ? currentDasha(chart.partner.dasha, today) : null;
      return {
        personA: nameA(chart), personB: nameB(chart),
        today: today.toISOString().slice(0, 10),
        a: { current: curA, upcoming: upcomingMahadashas(chart.dasha, today, 2),
             seventhLord: signLord(chart.houses[6].signIndex) },
        b: chart.partner ? { current: curB, upcoming: upcomingMahadashas(chart.partner.dasha, today, 2),
             seventhLord: signLord(chart.partner.houses[6].signIndex) } : null,
        themes: DASHA_LORD_THEMES,
        note: 'MARRIAGE TIMING — favourable marriage windows are typically the dashas/antardashas of Venus, Jupiter, the 7th lord (and Rahu, in modern readings). For EACH person, name their current mahadasha/antardasha and whether it is a marriage-friendly period, plus the next 1-2 mahadashas. Then one short paragraph on when the two timelines overlap favourably. Tables are fine. Tendencies, not fixed dates.',
      };
    },
  },
  {
    id: 'por-guidance',
    title: 'යුවළට මඟ පෙන්වීම',
    pageTarget: 3, illustrate: true, brief: true,
    visualHint: 'an offering tray with two lotus blossoms, betel leaves, and a shared oil lamp',
    facts: chart => {
      const por = chart.porondam || {};
      return {
        personA: nameA(chart), personB: nameB(chart),
        match: matchSummary(chart),
        nadiDosha: kutaByKey(por, 'nadi')?.score === 0,
        bhakootDosha: kutaByKey(por, 'bhakoot')?.score === 0,
        mangalEither: !!(chart.mangalDosha?.present || chart.partner?.mangalDosha?.present),
        note: 'GUIDANCE FOR THE COUPLE — practical, grounded advice. (1) What this pairing can build on. (2) Where to be patient and communicate. (3) If a Nadi / Bhakoot dosha or Mangal Dosha is present, mention that classical traditions describe relievers/cancellations and that consulting an elder astrologer for the specifics is wise — but DO NOT prescribe specific pujas, gems, or rituals, and DO NOT sell remedies. Keep the tone of a wise, calm counsellor. Make clear the final decision rests with the two people and their families.',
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

module.exports = { SECTIONS_PORONDAM };
