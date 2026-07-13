// Classical Vedic yoga detection. Pure geometry — no predictions.
// Each detector returns null OR a yoga object: { key, planets: [...] }.
// Translations of names + descriptions live in /var/www/tharusikuru/i18n.

// signIndex convention: 0=Mesha (Aries) ... 11=Meena (Pisces).
const SIGN_LORDS = [
  'Mars',     // 0 Mesha
  'Venus',    // 1 Vrishabha
  'Mercury',  // 2 Mithuna
  'Moon',     // 3 Karka
  'Sun',      // 4 Simha
  'Mercury',  // 5 Kanya
  'Venus',    // 6 Tula
  'Mars',     // 7 Vrischika
  'Jupiter',  // 8 Dhanu
  'Saturn',   // 9 Makara
  'Saturn',   // 10 Kumbha
  'Jupiter',  // 11 Meena
];

const OWN_SIGNS = {
  Sun:     [4],
  Moon:    [3],
  Mars:    [0, 7],
  Mercury: [2, 5],
  Jupiter: [8, 11],
  Venus:   [1, 6],
  Saturn:  [9, 10],
};
// Rahu/Ketu: Sri Lankan convention — exalt in Vrishabha/Vrischika (matches lib/derivations.js).
const EXALT_SIGN = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6, Rahu: 1, Ketu: 7 };
const DEBIL_SIGN = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0, Rahu: 7, Ketu: 1 };

const findP = (planets, name) => planets.find(p => p.name === name);

function houseFrom(refSignIdx, targetSignIdx) {
  return ((targetSignIdx - refSignIdx + 12) % 12) + 1;
}
function inKendraFrom(refSignIdx, targetSignIdx) {
  return [1, 4, 7, 10].includes(houseFrom(refSignIdx, targetSignIdx));
}

// ── Pancha Mahapurusha Yogas ─────────────────────────────────────────────
// One of Mars/Mercury/Jupiter/Venus/Saturn in OWN or EXALTED sign,
// AND placed in a kendra (1/4/7/10) from Lagna or from Moon.
function detectPMP(planets, lagnaSignIdx) {
  const moonSign = findP(planets, 'Moon').signIndex;
  const list = [
    { planet: 'Mars',    key: 'pmp_ruchaka' },
    { planet: 'Mercury', key: 'pmp_bhadra' },
    { planet: 'Jupiter', key: 'pmp_hamsa' },
    { planet: 'Venus',   key: 'pmp_malavya' },
    { planet: 'Saturn',  key: 'pmp_sasa' },
  ];
  const out = [];
  for (const { planet, key } of list) {
    const p = findP(planets, planet);
    if (!p) continue;
    const isOwn      = OWN_SIGNS[planet].includes(p.signIndex);
    const isExalted  = EXALT_SIGN[planet] === p.signIndex;
    if (!(isOwn || isExalted)) continue;
    const fromLagna = inKendraFrom(lagnaSignIdx, p.signIndex);
    const fromMoon  = inKendraFrom(moonSign,     p.signIndex);
    if (fromLagna || fromMoon) out.push({ key, planets: [planet] });
  }
  return out;
}

// ── Gaja Kesari ──────────────────────────────────────────────────────────
function detectGajaKesari(planets) {
  const moon = findP(planets, 'Moon');
  const jup  = findP(planets, 'Jupiter');
  if (!moon || !jup) return null;
  return inKendraFrom(moon.signIndex, jup.signIndex)
    ? { key: 'gaja_kesari', planets: ['Moon', 'Jupiter'] }
    : null;
}

// ── Conjunctions ─────────────────────────────────────────────────────────
function detectConjunction(planets, a, b, key) {
  const pa = findP(planets, a);
  const pb = findP(planets, b);
  if (pa && pb && pa.signIndex === pb.signIndex)
    return { key, planets: [a, b] };
  return null;
}

// ── Yogas around a luminary (Sun / Moon) ────────────────────────────────
// inPrev (planets in 12th from luminary), inNext (planets in 2nd from luminary).
// Exclusions per classical rules: for Moon-based yogas exclude Sun + nodes;
// for Sun-based exclude Moon + nodes.
function planetsAround(planets, luminaryName) {
  const lum = findP(planets, luminaryName);
  const exclude = luminaryName === 'Moon'
    ? new Set(['Sun', 'Rahu', 'Ketu', 'Moon'])
    : new Set(['Moon', 'Rahu', 'Ketu', 'Sun']);
  const prev = (lum.signIndex - 1 + 12) % 12;
  const next = (lum.signIndex + 1) % 12;
  return {
    luminarySign: lum.signIndex,
    prev: planets.filter(p => p.signIndex === prev && !exclude.has(p.name)),
    next: planets.filter(p => p.signIndex === next && !exclude.has(p.name)),
    sameSign: planets.filter(p => p.signIndex === lum.signIndex && !exclude.has(p.name)),
  };
}

function detectMoonYogas(planets) {
  const around = planetsAround(planets, 'Moon');
  const out = [];
  if (around.next.length && around.prev.length) {
    out.push({ key: 'durudhara', planets: ['Moon', ...around.next.map(p => p.name), ...around.prev.map(p => p.name)] });
  } else if (around.next.length) {
    out.push({ key: 'sunapha', planets: ['Moon', ...around.next.map(p => p.name)] });
  } else if (around.prev.length) {
    out.push({ key: 'anapha', planets: ['Moon', ...around.prev.map(p => p.name)] });
  } else if (around.sameSign.length === 0) {
    // Kemadruma: Moon alone, nothing in 2nd, 12th, or same sign (Sun/nodes excluded).
    out.push({ key: 'kemadruma', planets: ['Moon'] });
  }
  return out;
}

function detectSunYogas(planets) {
  const around = planetsAround(planets, 'Sun');
  const out = [];
  if (around.next.length && around.prev.length) {
    out.push({ key: 'ubhayachari', planets: ['Sun', ...around.next.map(p => p.name), ...around.prev.map(p => p.name)] });
  } else if (around.next.length) {
    out.push({ key: 'vesi', planets: ['Sun', ...around.next.map(p => p.name)] });
  } else if (around.prev.length) {
    out.push({ key: 'vasi', planets: ['Sun', ...around.prev.map(p => p.name)] });
  }
  return out;
}

// ── Kala Sarpa ───────────────────────────────────────────────────────────
// All seven grahas (Sun..Saturn) lie within one of the two 180° arcs
// defined by the Rahu-Ketu axis.
//
// When detected, the *variety* is classified by Rahu's house from Lagna —
// twelve named subtypes per classical reference tables. This drives the
// flavour-language in the doshas chapter.
const KALA_SARPA_TYPES = [
  null,            // index 0 unused — Rahu house is 1..12
  'Ananta',        // Rahu in 1H, Ketu in 7H
  'Kulika',        // 2H/8H
  'Vasuki',        // 3H/9H
  'Shankhapala',   // 4H/10H
  'Padma',         // 5H/11H
  'Mahapadma',     // 6H/12H
  'Takshaka',      // 7H/1H
  'Karkotaka',     // 8H/2H
  'Shankhachooda', // 9H/3H
  'Ghatak',        // 10H/4H
  'Vishakta',      // 11H/5H
  'Sheshnaag',     // 12H/6H
];
function detectKalaSarpa(planets, lagnaSignIdx) {
  const rahu = findP(planets, 'Rahu');
  const ketu = findP(planets, 'Ketu');
  if (!rahu || !ketu) return null;
  const grahas = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']
    .map(n => findP(planets, n))
    .filter(Boolean);

  // Arc forward from `start` for ~180°: a point P is "in arc" if (P-start) mod 360 ∈ (0, 180).
  const inArc = (lon, start) => {
    const d = (lon - start + 360) % 360;
    return d > 0 && d < 180;
  };
  const allFwd = grahas.every(p => inArc(p.siderealLon, rahu.siderealLon));
  const allBwd = grahas.every(p => inArc(p.siderealLon, ketu.siderealLon));
  if (!(allFwd || allBwd)) return null;

  const rahuHouse = ((rahu.signIndex - lagnaSignIdx + 12) % 12) + 1;
  return {
    key: 'kala_sarpa',
    planets: ['Rahu', 'Ketu'],
    type: KALA_SARPA_TYPES[rahuHouse] || null,
    rahuHouse,
  };
}

// ── Raj / Dhana / Vipreet Raj yogas ───────────────────────────────────────

// Houses → sign index helper. Lagna sign-index plus an N→0-based offset.
function signOfHouse(lagnaSignIdx, houseNum) {
  return (lagnaSignIdx + houseNum - 1) % 12;
}

// Two planets are "associated" (Sambandha) if they:
//   (a) sit in the same sign (conjunction), OR
//   (b) aspect each other (each has at least the 7th aspect; Mars adds
//       4/8, Jupiter adds 5/9, Saturn adds 3/10 — we approximate with the
//       mutual 7th plus those special aspects), OR
//   (c) are in mutual exchange (parivartana): A in B's sign and B in A's sign
function sambandha(planets, lagnaSignIdx, lordA, lordB) {
  const a = findP(planets, lordA);
  const b = findP(planets, lordB);
  if (!a || !b) return null;
  const aSign = a.signIndex, bSign = b.signIndex;

  // Conjunction
  if (aSign === bSign) return 'conjunction';

  // 7th-from-each-other (every planet has it)
  const diff = (bSign - aSign + 12) % 12;
  if (diff === 6) return 'mutual-7th-aspect';

  // Special aspects
  const special = {
    Mars:    [3, 7],   // 4th and 8th
    Jupiter: [4, 8],   // 5th and 9th
    Saturn:  [2, 9],   // 3rd and 10th
  };
  if (special[lordA] && special[lordA].includes(diff)) return `aspect-from-${lordA}`;
  const revDiff = (aSign - bSign + 12) % 12;
  if (special[lordB] && special[lordB].includes(revDiff)) return `aspect-from-${lordB}`;

  // Parivartana (sign exchange): A in sign ruled by B AND B in sign ruled by A.
  // We approximate "ruled by" via SIGN_LORDS for both directions.
  if (SIGN_LORDS[aSign] === lordB && SIGN_LORDS[bSign] === lordA) return 'parivartana';

  return null;
}

// Raj Yoga: a kendra lord (1/4/7/10) and a trikona lord (1/5/9) form
// Sambandha. The 1st-lord is both kendra and trikona, so excludes itself.
function detectRajYoga(planets, lagnaSignIdx) {
  const kendras  = [1, 4, 7, 10];
  const trikonas = [1, 5, 9];
  const kendraLords  = new Set(kendras.map(h => SIGN_LORDS[signOfHouse(lagnaSignIdx, h)]));
  const trikonaLords = new Set(trikonas.map(h => SIGN_LORDS[signOfHouse(lagnaSignIdx, h)]));
  const out = [];
  const seen = new Set();
  for (const k of kendraLords) {
    for (const t of trikonaLords) {
      if (k === t) continue;
      const key = [k, t].sort().join('-');
      if (seen.has(key)) continue;
      const link = sambandha(planets, lagnaSignIdx, k, t);
      if (link) {
        out.push({ key: 'raj_yoga', planets: [k, t], link });
        seen.add(key);
      }
    }
  }
  return out;
}

// Dhana Yoga: lord of a wealth house (2 or 11) forms Sambandha with the
// lord of another wealth or kona house (2, 5, 9, 11).
function detectDhanaYoga(planets, lagnaSignIdx) {
  const wealthHouses = [2, 11];
  const partnerHouses = [2, 5, 9, 11];
  const lordOf = h => SIGN_LORDS[signOfHouse(lagnaSignIdx, h)];
  const out = [];
  const seen = new Set();
  for (const w of wealthHouses) {
    for (const p of partnerHouses) {
      if (w === p) continue;
      const la = lordOf(w), lb = lordOf(p);
      if (la === lb) continue;
      const key = [la, lb].sort().join('-');
      if (seen.has(key)) continue;
      const link = sambandha(planets, lagnaSignIdx, la, lb);
      if (link) {
        out.push({ key: 'dhana_yoga', planets: [la, lb], link, houses: [w, p] });
        seen.add(key);
      }
    }
  }
  return out;
}

// Vipreet Raj Yoga: lord of a dusthana (6, 8, 12) placed in another dusthana.
// Three classical named variants:
//   Harsha — 6th lord in 6/8/12
//   Sarala — 8th lord in 6/8/12
//   Vimala — 12th lord in 6/8/12
const VIPREET_NAMES = { 6: 'Harsha', 8: 'Sarala', 12: 'Vimala' };
function detectVipreetRajYoga(planets, lagnaSignIdx) {
  const dusthanas = [6, 8, 12];
  const out = [];
  for (const h of dusthanas) {
    const lord = SIGN_LORDS[signOfHouse(lagnaSignIdx, h)];
    const p = findP(planets, lord);
    if (!p) continue;
    const lordHouse = ((p.signIndex - lagnaSignIdx + 12) % 12) + 1;
    if (dusthanas.includes(lordHouse) && lordHouse !== h) {
      out.push({
        key: 'vipreet_raj_yoga',
        planets: [lord],
        variant: VIPREET_NAMES[h],
        sourceHouse: h,
        placedInHouse: lordHouse,
      });
    }
  }
  return out;
}

// ── Neecha Bhanga (debility cancellation) ────────────────────────────────
// One common rule set: a debilitated planet's debility is cancelled if EITHER
//   (a) the lord of the sign where it sits is in a kendra from Lagna, OR
//   (b) the lord of its exaltation sign is in a kendra from Lagna.
function detectNeechaBhanga(planets, lagnaSignIdx) {
  const out = [];
  for (const p of planets) {
    if (DEBIL_SIGN[p.name] === undefined) continue;
    if (DEBIL_SIGN[p.name] !== p.signIndex) continue;
    const debSignLord   = SIGN_LORDS[p.signIndex];
    const exaltSignLord = SIGN_LORDS[EXALT_SIGN[p.name]];
    const debLordP   = findP(planets, debSignLord);
    const exaltLordP = findP(planets, exaltSignLord);
    let cancelledBy = null;
    if (debLordP && inKendraFrom(lagnaSignIdx, debLordP.signIndex)) {
      cancelledBy = debSignLord;
    } else if (exaltLordP && inKendraFrom(lagnaSignIdx, exaltLordP.signIndex)) {
      cancelledBy = exaltSignLord;
    }
    if (cancelledBy) {
      out.push({ key: 'neecha_bhanga', planets: [p.name, cancelledBy] });
    }
  }
  return out;
}

// ════════════════════════════════════════════════════════════════════════
// Extended yoga set — commonly-cited classical combinations beyond the core.
// All pure geometry on the same helpers. Each returns null | yoga | yoga[].
// ════════════════════════════════════════════════════════════════════════

const uniq = arr => [...new Set(arr)];

// Natural benefics/malefics. The Moon is a benefic when waxing (Sun→Moon
// elongation 0–180°), malefic when waning. Mercury treated as benefic.
function classify(planets) {
  const moon = findP(planets, 'Moon'), sun = findP(planets, 'Sun');
  let moonBenefic = true;
  if (moon && sun) {
    const e = (((moon.siderealLon - sun.siderealLon) % 360) + 360) % 360;
    moonBenefic = e > 0 && e < 180;
  }
  const benefics = new Set(['Jupiter', 'Venus', 'Mercury']);
  const malefics = new Set(['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu']);
  (moonBenefic ? benefics : malefics).add('Moon');
  return { benefics, malefics };
}

// "Strong" proxy: own/exalted (and not combust), or in a kendra/kona and not
// debilitated/combust. Good enough for the yoga conditions that need it.
function isStrong(p, lagnaSignIdx) {
  if (!p || p.combust) return false;
  if (DEBIL_SIGN[p.name] === p.signIndex) return false;
  if ((OWN_SIGNS[p.name] || []).includes(p.signIndex) || EXALT_SIGN[p.name] === p.signIndex) return true;
  return [1, 4, 5, 7, 9, 10].includes(houseFrom(lagnaSignIdx, p.signIndex));
}

// Does planet p cast a graha-drishti onto targetSignIdx? 7th for all; Mars
// adds 4/8, Jupiter 5/9, Saturn 3/10.
function aspectsSign(p, targetSignIdx) {
  const h = houseFrom(p.signIndex, targetSignIdx);
  let asp = [7];
  if (p.name === 'Mars') asp = [4, 7, 8];
  else if (p.name === 'Jupiter') asp = [5, 7, 9];
  else if (p.name === 'Saturn') asp = [3, 7, 10];
  return asp.includes(h);
}

const occupantsOfHouse = (planets, lagnaSignIdx, house) =>
  planets.filter(p => houseFrom(lagnaSignIdx, p.signIndex) === house);
const lordOfHouse = (lagnaSignIdx, house) => SIGN_LORDS[signOfHouse(lagnaSignIdx, house)];

// Adhi yoga — benefics occupying the 6th, 7th, 8th from the Moon.
function detectAdhi(planets) {
  const { benefics } = classify(planets);
  const moon = findP(planets, 'Moon');
  const here = planets.filter(p => benefics.has(p.name) && [6, 7, 8].includes(houseFrom(moon.signIndex, p.signIndex)));
  const housesCovered = new Set(here.map(p => houseFrom(moon.signIndex, p.signIndex)));
  return housesCovered.size >= 2 ? { key: 'adhi', planets: uniq(here.map(p => p.name)) } : null;
}

// Amala yoga — a benefic in the 10th from Lagna or Moon (spotless reputation).
function detectAmala(planets, lagnaSignIdx) {
  const { benefics } = classify(planets);
  const moon = findP(planets, 'Moon');
  const here = planets.filter(p => benefics.has(p.name) &&
    (houseFrom(lagnaSignIdx, p.signIndex) === 10 || houseFrom(moon.signIndex, p.signIndex) === 10));
  return here.length ? { key: 'amala', planets: uniq(here.map(p => p.name)) } : null;
}

// Vasumati yoga — benefics in the upachayas (3,6,10,11) from Lagna.
function detectVasumati(planets, lagnaSignIdx) {
  const { benefics } = classify(planets);
  const here = planets.filter(p => benefics.has(p.name) && [3, 6, 10, 11].includes(houseFrom(lagnaSignIdx, p.signIndex)));
  return new Set(here.map(p => houseFrom(lagnaSignIdx, p.signIndex))).size >= 2
    ? { key: 'vasumati', planets: uniq(here.map(p => p.name)) } : null;
}

// Shubha / Papa Kartari — Lagna hemmed by benefics / malefics (2nd & 12th).
function detectKartari(planets, lagnaSignIdx) {
  const { benefics, malefics } = classify(planets);
  const h2 = occupantsOfHouse(planets, lagnaSignIdx, 2), h12 = occupantsOfHouse(planets, lagnaSignIdx, 12);
  const out = [];
  if (h2.length && h12.length && h2.every(p => benefics.has(p.name)) && h12.every(p => benefics.has(p.name)))
    out.push({ key: 'shubha_kartari', planets: uniq([...h2, ...h12].map(p => p.name)) });
  if (h2.length && h12.length && h2.every(p => malefics.has(p.name)) && h12.every(p => malefics.has(p.name)))
    out.push({ key: 'papa_kartari', planets: uniq([...h2, ...h12].map(p => p.name)) });
  return out;
}

// Dharma-Karmadhipati — 9th and 10th lords in sambandha (powerful raja yoga).
function detectDharmaKarma(planets, lagnaSignIdx) {
  const l9 = lordOfHouse(lagnaSignIdx, 9), l10 = lordOfHouse(lagnaSignIdx, 10);
  if (l9 === l10) return null;
  const link = sambandha(planets, lagnaSignIdx, l9, l10);
  return link ? { key: 'dharma_karmadhipati', planets: [l9, l10], link } : null;
}

// Lakshmi yoga — 9th lord dignified in a kendra/kona, Lagna lord strong.
function detectLakshmi(planets, lagnaSignIdx) {
  const l9 = lordOfHouse(lagnaSignIdx, 9), l1 = lordOfHouse(lagnaSignIdx, 1);
  const p9 = findP(planets, l9), p1 = findP(planets, l1);
  if (!p9 || !p1) return null;
  const dignified = (OWN_SIGNS[l9] || []).includes(p9.signIndex) || EXALT_SIGN[l9] === p9.signIndex;
  const inKK = [1, 4, 5, 7, 9, 10].includes(houseFrom(lagnaSignIdx, p9.signIndex));
  return dignified && inKK && isStrong(p1, lagnaSignIdx) ? { key: 'lakshmi', planets: uniq([l9, l1]) } : null;
}

// Saraswati yoga — Me/Ju/Ve in kendra/kona/2nd, Jupiter not debilitated.
function detectSaraswati(planets, lagnaSignIdx) {
  const houses = [1, 2, 4, 5, 7, 9, 10];
  const me = findP(planets, 'Mercury'), ju = findP(planets, 'Jupiter'), ve = findP(planets, 'Venus');
  if (!me || !ju || !ve) return null;
  const placed = [me, ju, ve].every(p => houses.includes(houseFrom(lagnaSignIdx, p.signIndex)));
  const juOk = DEBIL_SIGN.Jupiter !== ju.signIndex;
  return placed && juOk ? { key: 'saraswati', planets: ['Mercury', 'Jupiter', 'Venus'] } : null;
}

// Parvata yoga — benefics in kendras, and 6th & 8th free of malefics.
function detectParvata(planets, lagnaSignIdx) {
  const { benefics, malefics } = classify(planets);
  const kendraBenefics = planets.filter(p => benefics.has(p.name) && [1, 4, 7, 10].includes(houseFrom(lagnaSignIdx, p.signIndex)));
  const dusthanaMalefic = planets.some(p => malefics.has(p.name) && [6, 8].includes(houseFrom(lagnaSignIdx, p.signIndex)));
  return kendraBenefics.length >= 2 && !dusthanaMalefic
    ? { key: 'parvata', planets: uniq(kendraBenefics.map(p => p.name)) } : null;
}

// Two house-lords in mutual kendras + a strong Lagna lord (Kahala 4&9,
// Shankha 5&6). Returns the yoga if the geometry holds.
function detectMutualKendra(planets, lagnaSignIdx, hA, hB, key) {
  const lA = lordOfHouse(lagnaSignIdx, hA), lB = lordOfHouse(lagnaSignIdx, hB);
  const pA = findP(planets, lA), pB = findP(planets, lB);
  const p1 = findP(planets, lordOfHouse(lagnaSignIdx, 1));
  if (!pA || !pB || lA === lB) return null;
  return inKendraFrom(pA.signIndex, pB.signIndex) && isStrong(p1, lagnaSignIdx)
    ? { key, planets: uniq([lA, lB]) } : null;
}

// Chamara yoga — Lagna lord exalted/own in a kendra, aspected by Jupiter.
function detectChamara(planets, lagnaSignIdx) {
  const l1 = lordOfHouse(lagnaSignIdx, 1), p1 = findP(planets, l1);
  const ju = findP(planets, 'Jupiter');
  if (!p1 || !ju) return null;
  const dignified = (OWN_SIGNS[l1] || []).includes(p1.signIndex) || EXALT_SIGN[l1] === p1.signIndex;
  const inKendra = [1, 4, 7, 10].includes(houseFrom(lagnaSignIdx, p1.signIndex));
  return dignified && inKendra && (ju.signIndex === p1.signIndex || aspectsSign(ju, p1.signIndex))
    ? { key: 'chamara', planets: uniq([l1, 'Jupiter']) } : null;
}

// Kalanidhi yoga — Jupiter in 2nd or 5th, joined or aspected by Mercury & Venus.
function detectKalanidhi(planets, lagnaSignIdx) {
  const ju = findP(planets, 'Jupiter'), me = findP(planets, 'Mercury'), ve = findP(planets, 'Venus');
  if (!ju || !me || !ve) return null;
  if (![2, 5].includes(houseFrom(lagnaSignIdx, ju.signIndex))) return null;
  const touches = q => q.signIndex === ju.signIndex || aspectsSign(q, ju.signIndex);
  return touches(me) && touches(ve) ? { key: 'kalanidhi', planets: ['Jupiter', 'Mercury', 'Venus'] } : null;
}

// Lagnadhi yoga — benefics in the 7th & 8th from Lagna, no malefics there.
function detectLagnadhi(planets, lagnaSignIdx) {
  const { benefics, malefics } = classify(planets);
  const here = planets.filter(p => [7, 8].includes(houseFrom(lagnaSignIdx, p.signIndex)));
  if (!here.length || here.some(p => malefics.has(p.name))) return null;
  const ben = here.filter(p => benefics.has(p.name));
  return new Set(ben.map(p => houseFrom(lagnaSignIdx, p.signIndex))).size >= 1 && ben.length
    ? { key: 'lagnadhi', planets: uniq(ben.map(p => p.name)) } : null;
}

// Sakata yoga — Moon in the 6th, 8th or 12th from Jupiter (caution-flavoured).
function detectSakata(planets) {
  const moon = findP(planets, 'Moon'), ju = findP(planets, 'Jupiter');
  if (!moon || !ju) return null;
  return [6, 8, 12].includes(houseFrom(ju.signIndex, moon.signIndex))
    ? { key: 'sakata', planets: ['Moon', 'Jupiter'] } : null;
}

// Daridra yoga — the Lagna lord, or the 11th (gains) lord, fallen in a
// dusthana (6/8/12): a poverty/struggle indication.
function detectDaridra(planets, lagnaSignIdx) {
  const out = [];
  for (const h of [1, 11]) {
    const lord = lordOfHouse(lagnaSignIdx, h), p = findP(planets, lord);
    if (p && [6, 8, 12].includes(houseFrom(lagnaSignIdx, p.signIndex)))
      out.push({ key: 'daridra', planets: [lord], sourceHouse: h });
  }
  return out;
}

// Parivartana (mutual sign exchange) between two house-lords. Classified:
//   Dainya — involves a dusthana (6/8/12); Khala — involves the 3rd; else Maha.
function detectParivartana(planets, lagnaSignIdx) {
  const houseOfLord = {};
  for (let h = 1; h <= 12; h++) {
    const p = findP(planets, lordOfHouse(lagnaSignIdx, h));
    houseOfLord[h] = p ? houseFrom(lagnaSignIdx, p.signIndex) : null;
  }
  const out = [];
  const seen = new Set();
  for (let a = 1; a <= 12; a++) {
    const b = houseOfLord[a];
    if (!b || b === a) continue;
    if (houseOfLord[b] !== a) continue;          // must be mutual
    const k = [a, b].sort((x, y) => x - y).join('-');
    if (seen.has(k)) continue; seen.add(k);
    const dusthana = [6, 8, 12].some(d => d === a || d === b);
    const khala = a === 3 || b === 3;
    const variant = dusthana ? 'Dainya' : khala ? 'Khala' : 'Maha';
    out.push({ key: 'parivartana', planets: uniq([lordOfHouse(lagnaSignIdx, a), lordOfHouse(lagnaSignIdx, b)]), variant, houses: [a, b] });
  }
  return out;
}

// ── Main entry ───────────────────────────────────────────────────────────
function computeYogas({ planets, lagnaSignIdx }) {
  const all = [];
  all.push(...detectPMP(planets, lagnaSignIdx));
  const gk = detectGajaKesari(planets);                  if (gk) all.push(gk);
  const cm = detectConjunction(planets, 'Moon', 'Mars', 'chandra_mangal');     if (cm) all.push(cm);
  const ba = detectConjunction(planets, 'Sun',  'Mercury', 'budha_aditya');    if (ba) all.push(ba);
  const gm = detectConjunction(planets, 'Jupiter', 'Mars', 'guru_mangala');    if (gm) all.push(gm);
  all.push(...detectMoonYogas(planets));
  all.push(...detectSunYogas(planets));
  const ks = detectKalaSarpa(planets, lagnaSignIdx);     if (ks) all.push(ks);
  all.push(...detectNeechaBhanga(planets, lagnaSignIdx));
  all.push(...detectRajYoga(planets, lagnaSignIdx));
  all.push(...detectDhanaYoga(planets, lagnaSignIdx));
  all.push(...detectVipreetRajYoga(planets, lagnaSignIdx));
  // Extended set
  const adhi = detectAdhi(planets);                      if (adhi) all.push(adhi);
  const amala = detectAmala(planets, lagnaSignIdx);      if (amala) all.push(amala);
  const vasu = detectVasumati(planets, lagnaSignIdx);    if (vasu) all.push(vasu);
  all.push(...detectKartari(planets, lagnaSignIdx));
  const dk = detectDharmaKarma(planets, lagnaSignIdx);   if (dk) all.push(dk);
  const lak = detectLakshmi(planets, lagnaSignIdx);      if (lak) all.push(lak);
  const sar = detectSaraswati(planets, lagnaSignIdx);    if (sar) all.push(sar);
  const par = detectParvata(planets, lagnaSignIdx);      if (par) all.push(par);
  const kah = detectMutualKendra(planets, lagnaSignIdx, 4, 9, 'kahala');  if (kah) all.push(kah);
  const sha = detectMutualKendra(planets, lagnaSignIdx, 5, 6, 'shankha'); if (sha) all.push(sha);
  const cha = detectChamara(planets, lagnaSignIdx);      if (cha) all.push(cha);
  const kal = detectKalanidhi(planets, lagnaSignIdx);    if (kal) all.push(kal);
  const lag = detectLagnadhi(planets, lagnaSignIdx);     if (lag) all.push(lag);
  const sak = detectSakata(planets);                     if (sak) all.push(sak);
  all.push(...detectDaridra(planets, lagnaSignIdx));
  all.push(...detectParivartana(planets, lagnaSignIdx));
  return all;
}

module.exports = { computeYogas };
