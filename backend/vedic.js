// Vedic (sidereal) astrology helpers.
// - Raw planetary positions, ayanamsa, ascendant: fetched from the local
//   Swiss Ephemeris sidecar (Python) at SWEPH_SIDECAR_URL.
// - Nakshatras, navamsa (D9), whole-sign houses, Vimshottari dasha, yogas:
//   computed in JS here.

const { computeYogas } = require('./yogas');

// Sinhala yoga-name labels (key → name), mirroring lib/chart.js's YOGA_SI so the
// REPORT names every detected yoga — not just the legacy subset. computeYogas
// returns { key, planets } only; we attach nameSi below (parallel to how the
// in-app chart screen enriches in lib/chart.js).
const YOGA_SI = {
  vesi: 'වේසි යෝගය', vasi: 'වාසි යෝගය', ubhayachari: 'උභයචරී යෝගය',
  sunapha: 'සුනඵ යෝගය', anapha: 'අනඵ යෝගය', durudhara: 'දුරුධරා යෝගය',
  kemadruma: 'කේමද්‍රැම යෝගය', gaja_kesari: 'ගජකේසරී යෝගය',
  budha_aditya: 'බුධ-ආදිත්‍ය යෝගය', chandra_mangal: 'චන්ද්‍ර-මංගල යෝගය',
  pmp_ruchaka: 'රුචක යෝගය (පංච මහා පුරුෂ)', pmp_bhadra: 'භද්‍ර යෝගය (පංච මහා පුරුෂ)',
  pmp_hamsa: 'හංස යෝගය (පංච මහා පුරුෂ)', pmp_malavya: 'මාලව්‍ය යෝගය (පංච මහා පුරුෂ)',
  pmp_sasa: 'ශශ යෝගය (පංච මහා පුරුෂ)',
  raj_yoga: 'රාජ යෝගය', dhana_yoga: 'ධන යෝගය', vipreet_raj_yoga: 'විපරීත රාජ යෝගය',
  neecha_bhanga: 'නීචභංග රාජ යෝගය', kala_sarpa: 'කාල සර්ප යෝගය',
  guru_mangala: 'ගුරු-මංගල යෝගය', adhi: 'අධි යෝගය', amala: 'අමල යෝගය',
  vasumati: 'වසුමති යෝගය', shubha_kartari: 'ශුභ කර්තරී යෝගය', papa_kartari: 'පාප කර්තරී යෝගය',
  dharma_karmadhipati: 'ධර්ම-කර්මාධිපති යෝගය', lakshmi: 'ලක්ෂ්මී යෝගය', saraswati: 'සරස්වතී යෝගය',
  parvata: 'පර්වත යෝගය', kahala: 'කහල යෝගය', shankha: 'ශංඛ යෝගය', chamara: 'චාමර යෝගය',
  kalanidhi: 'කලානිධි යෝගය', lagnadhi: 'ලග්නාධි යෝගය', sakata: 'ශකට යෝගය',
  daridra: 'දාරිද්‍ර යෝගය', parivartana: 'පරිවර්තන යෝගය',
};
const { nakshatraMeta } = require('./nakshatra-meta');
const { buildPanchang } = require('./panchang');

const SWEPH_URL = process.env.SWEPH_SIDECAR_URL || 'http://127.0.0.1:5544';

const SIGNS = [
  'Mesha', 'Vrishabha', 'Mithuna', 'Karka',
  'Simha', 'Kanya', 'Tula', 'Vrischika',
  'Dhanu', 'Makara', 'Kumbha', 'Meena'
];

const NAKSHATRAS = [
  { name: 'Ashwini',       lord: 'Ketu' },
  { name: 'Bharani',       lord: 'Venus' },
  { name: 'Krittika',      lord: 'Sun' },
  { name: 'Rohini',        lord: 'Moon' },
  { name: 'Mrigashira',    lord: 'Mars' },
  { name: 'Ardra',         lord: 'Rahu' },
  { name: 'Punarvasu',     lord: 'Jupiter' },
  { name: 'Pushya',        lord: 'Saturn' },
  { name: 'Ashlesha',      lord: 'Mercury' },
  { name: 'Magha',         lord: 'Ketu' },
  { name: 'Purva Phalguni',lord: 'Venus' },
  { name: 'Uttara Phalguni',lord: 'Sun' },
  { name: 'Hasta',         lord: 'Moon' },
  { name: 'Chitra',        lord: 'Mars' },
  { name: 'Swati',         lord: 'Rahu' },
  { name: 'Vishakha',      lord: 'Jupiter' },
  { name: 'Anuradha',      lord: 'Saturn' },
  { name: 'Jyeshtha',      lord: 'Mercury' },
  { name: 'Mula',          lord: 'Ketu' },
  { name: 'Purva Ashadha', lord: 'Venus' },
  { name: 'Uttara Ashadha',lord: 'Sun' },
  { name: 'Shravana',      lord: 'Moon' },
  { name: 'Dhanishta',     lord: 'Mars' },
  { name: 'Shatabhisha',   lord: 'Rahu' },
  { name: 'Purva Bhadrapada',lord: 'Jupiter' },
  { name: 'Uttara Bhadrapada',lord: 'Saturn' },
  { name: 'Revati',        lord: 'Mercury' }
];

// Vimshottari mahadasha periods (years), ordered by nakshatra lord cycle.
const DASHA_YEARS = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7,
  Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17
};
const DASHA_ORDER = ['Ketu','Venus','Sun','Moon','Mars','Rahu','Jupiter','Saturn','Mercury'];

const norm360 = a => ((a % 360) + 360) % 360;

// Julian Day from a JS Date (UT).
function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

// Fetch raw planetary positions from the Swiss Ephemeris sidecar. Returns
// the parsed JSON: { ayanamsa, ascendant: {tropicalLon, siderealLon},
// planets: [{name, tropicalLon, siderealLon, retrograde, speed}, ...] }.
async function fetchPositions(jd, lat, lon) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${SWEPH_URL}/positions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd, lat, lon }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`sweph sidecar HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data.ok) throw new Error(`sweph sidecar: ${data.error || 'unknown'}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// Sign index (0=Mesha) and degree-within-sign from a longitude.
function signOf(lon) {
  const idx = Math.floor(norm360(lon) / 30);
  return { index: idx, name: SIGNS[idx], degree: norm360(lon) - idx * 30 };
}

// Nakshatra info from sidereal longitude. Each nakshatra = 13°20' = 13.3333°.
function nakshatraOf(lon) {
  const seg = 360 / 27; // 13.333...
  const total = norm360(lon);
  const nIdx = Math.floor(total / seg);
  const within = total - nIdx * seg;
  const pada = Math.floor(within / (seg / 4)) + 1; // 1..4
  const nak = NAKSHATRAS[nIdx];
  return { name: nak.name, lord: nak.lord, pada, index: nIdx };
}

// Navamsa (D9) sign from a sidereal longitude. Each sign is split into 9 sub-divisions
// of 3°20' each. Starting sign for the navamsa series depends on the sign's element:
//   Fire (Mesha, Simha, Dhanu)   → start at Mesha
//   Earth (Vrishabha, Kanya, Makara) → start at Makara
//   Air (Mithuna, Tula, Kumbha)  → start at Tula
//   Water (Karka, Vrischika, Meena) → start at Karka
function navamsaSign(lon) {
  const s = signOf(lon);
  const padIdx = Math.floor(s.degree / (30 / 9)); // 0..8
  const startMap = [0, 9, 6, 3, 0, 9, 6, 3, 0, 9, 6, 3]; // by sign index
  const startSign = startMap[s.index];
  const navIdx = (startSign + padIdx) % 12;
  return { index: navIdx, name: SIGNS[navIdx] };
}

// Combustion (Asta / Astangata) — BPHS / Mantreswara orb thresholds in
// degrees from the Sun. Mercury and Venus have a smaller orb when retrograde.
// Sun and the lunar nodes are never combust themselves.
const COMBUSTION_ORB = {
  Moon:    { direct: 12, retro: 12 },
  Mars:    { direct: 17, retro: 17 },
  Mercury: { direct: 14, retro: 12 },
  Jupiter: { direct: 11, retro: 11 },
  Venus:   { direct: 10, retro:  8 },
  Saturn:  { direct: 15, retro: 15 },
};

// Shortest angular distance between two longitudes (0..180).
function angularSep(a, b) {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
}

function isCombust(planet, sunLon) {
  const orb = COMBUSTION_ORB[planet.name];
  if (!orb) return false; // Sun, Rahu, Ketu never combust
  const sep = angularSep(planet.siderealLon, sunLon);
  const threshold = planet.retrograde ? orb.retro : orb.direct;
  return sep < threshold;
}

// Format a degree as DD°MM'SS"
function fmtDeg(d) {
  const totalSec = Math.floor(d * 3600); // floor, not round — avoids 30°00'00" at a sign edge
  const deg = Math.floor(totalSec / 3600);
  const min = Math.floor((totalSec - deg * 3600) / 60);
  const sec = totalSec - deg * 3600 - min * 60;
  return `${deg}°${String(min).padStart(2, '0')}'${String(sec).padStart(2, '0')}"`;
}

// Vimshottari dasha: returns mahadashas from birth onwards for the full 120-year cycle.
function vimshottariDasha(moonSiderealLon, birthDate) {
  const seg = 360 / 27;
  const nIdx = Math.floor(norm360(moonSiderealLon) / seg);
  const within = norm360(moonSiderealLon) - nIdx * seg;
  const startLord = NAKSHATRAS[nIdx].lord;

  const totalYears = DASHA_YEARS[startLord];
  const consumedFraction = within / seg;
  const balanceYears = totalYears * (1 - consumedFraction);

  const startOrderIdx = DASHA_ORDER.indexOf(startLord);
  const dashas = [];
  let cursor = new Date(birthDate.getTime());

  // First mahadasha: only the balance.
  const firstEnd = addYears(cursor, balanceYears);
  dashas.push({
    lord: startLord,
    start: cursor.toISOString().slice(0, 10),
    end: firstEnd.toISOString().slice(0, 10),
    years: +balanceYears.toFixed(2)
  });
  cursor = firstEnd;

  for (let i = 1; i < 9; i++) {
    const lord = DASHA_ORDER[(startOrderIdx + i) % 9];
    const yrs = DASHA_YEARS[lord];
    const end = addYears(cursor, yrs);
    dashas.push({
      lord,
      start: cursor.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
      years: yrs
    });
    cursor = end;
  }
  return dashas;
}

function addYears(date, years) {
  // 365.25 days per year — keeps things consistent with Vimshottari tradition.
  return new Date(date.getTime() + years * 365.25 * 86400000);
}

// Main entry point. Async because positions come from the Swiss Ephemeris
// sidecar over HTTP. Inputs are validated by the caller.
//
// IMPORTANT — tzOffsetHours convention: this is the value produced by
// assets/js/chart.js `offsetForTz()` for the birthplace's IANA zone, i.e.
// the *negated* UTC offset (-5.5 for Asia/Colombo, +5 for US Eastern).
// To convert local wall time to real UT we *add* tzOffsetHours:
//   real-UT-ms = (local-as-UTC-ms) + tzOffsetHours × 3600 × 1000
// e.g. Colombo 19:32 (tz=-5.5) → "19:32" interpreted as UTC + (-5.5h)
//      = 14:02 UTC same day. ✓
async function computeChart({ date, time, tzOffsetHours, lat, lon, name }) {
  const [Y, M, D] = date.split('-').map(Number);
  const [h, m] = time.split(':').map(Number);
  // Build via year 2000 then setUTCFullYear so years 0–99 aren't remapped to
  // 1900–1999 by Date.UTC() (BCE-safe; CE charts are unchanged).
  const localBase = new Date(Date.UTC(2000, M - 1, D, h, m, 0));
  localBase.setUTCFullYear(Y);
  const utcMs = localBase.getTime() + tzOffsetHours * 3600 * 1000;
  const utDate = new Date(utcMs);
  const jd = julianDay(utDate);

  // Pull planets, ayanamsa, ascendant from the sidecar (Swiss Ephemeris).
  const sweph = await fetchPositions(jd, lat, lon);

  const ayan = sweph.ayanamsa;
  const ascSidereal = sweph.ascendant.siderealLon;
  const lagna = signOf(ascSidereal);

  const planets = sweph.planets.map(p => {
    const sidLon = norm360(p.siderealLon);
    const s = signOf(sidLon);
    const nak = nakshatraOf(sidLon);
    const nav = navamsaSign(sidLon);
    return {
      name: p.name,
      tropicalLon: +p.tropicalLon.toFixed(4),
      siderealLon: +sidLon.toFixed(4),
      sign: s.name,
      signIndex: s.index,
      degreeInSign: +s.degree.toFixed(4),
      degreeFmt: fmtDeg(s.degree),
      nakshatra: nak.name,
      nakshatraLord: nak.lord,
      pada: nak.pada,
      navamsaSign: nav.name,
      navamsaIndex: nav.index,
      retrograde: !!p.retrograde,
      // Full astronomical row (only present when the sidecar surfaces them).
      latitude: typeof p.latitude === 'number' ? +p.latitude.toFixed(4) : null,
      distance: typeof p.distance === 'number' ? +p.distance.toFixed(6) : null,
      speed: typeof p.speed === 'number' ? +p.speed.toFixed(4) : null,
      speedLatitude: typeof p.speedLatitude === 'number' ? +p.speedLatitude.toFixed(4) : null,
      speedDistance: typeof p.speedDistance === 'number' ? +p.speedDistance.toFixed(6) : null,
    };
  });

  // Combustion: flag each planet that sits within its classical orb of the Sun.
  const sun = planets.find(p => p.name === 'Sun');
  for (const p of planets) p.combust = sun ? isCombust(p, sun.siderealLon) : false;

  // Whole-sign houses: lagna sign = house 1.
  const houses = [];
  for (let i = 0; i < 12; i++) {
    const idx = (lagna.index + i) % 12;
    houses.push({
      number: i + 1,
      sign: SIGNS[idx],
      signIndex: idx,
      planets: planets.filter(p => p.signIndex === idx).map(p => p.name)
    });
  }

  // Navamsa houses: lagna of D9 = navamsa of ascendant longitude.
  const navLagna = navamsaSign(ascSidereal);
  const navamsaHouses = [];
  for (let i = 0; i < 12; i++) {
    const idx = (navLagna.index + i) % 12;
    navamsaHouses.push({
      number: i + 1,
      sign: SIGNS[idx],
      signIndex: idx,
      planets: planets.filter(p => p.navamsaIndex === idx).map(p => p.name)
    });
  }

  const moon = planets.find(p => p.name === 'Moon');
  const dasha = vimshottariDasha(moon.siderealLon, utDate);
  const yogas = computeYogas({ planets, lagnaSignIdx: lagna.index });
  for (const y of yogas) y.nameSi = YOGA_SI[y.key] || y.key; // Sinhala label for the report
  const panchang = buildPanchang({
    sunLon: sun.siderealLon, moonLon: moon.siderealLon,
    date, time, tzOffsetHours,
  });

  return {
    name: name || null,
    input: { date, time, tzOffsetHours, lat, lon },
    ayanamsa: +ayan.toFixed(4),
    ayanamsaFmt: fmtDeg(ayan),
    lagna: {
      sign: lagna.name,
      signIndex: lagna.index,
      degreeInSign: +lagna.degree.toFixed(4),
      degreeFmt: fmtDeg(lagna.degree),
      siderealLon: +ascSidereal.toFixed(4)
    },
    moonNakshatra: {
      name: moon.nakshatra,
      lord: moon.nakshatraLord,
      pada: moon.pada,
      meta: nakshatraMeta(moon.nakshatra),
    },
    planets,
    houses,
    navamsa: {
      lagna: { sign: navLagna.name, signIndex: navLagna.index },
      houses: navamsaHouses
    },
    dasha,
    yogas,
    panchang,
  };
}

module.exports = {
  computeChart,
  SIGNS,
  NAKSHATRAS
};
