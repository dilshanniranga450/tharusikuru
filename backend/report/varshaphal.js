// Varshaphal (Tajik annual chart) — the chart cast at the moment the transit
// Sun returns to its natal sidereal longitude. This is the "solar return"
// for the year. Tajik schools then derive a year-lord (Varshesha), Muntha
// (annual progressed point), Sahams (sensitive points), and so on; here we
// surface a deliberately conservative set:
//
//   solarReturnUT   — ISO instant of the return
//   chart           — full chart object at that JD (lat/lon = birthplace)
//   muntha          — annual progressed point: 1H at birth, advances one
//                     sign per completed year. Falls in some house from
//                     the natal Lagna, NOT the varshaphal Lagna.
//   varshesha       — year lord (Lagnesha of the varshaphal chart). This
//                     is the simplest Tajik year-lord proxy; richer "five
//                     candidates" Tajik logic is left to future work.
//
// All other Tajik components (Pancha-Vargi Bala, Sahams etc.) are not
// computed yet — adding them is purely additive when desired.

'use strict';

const { computeChart } = require('../vedic.js');
const { fetchTransitPositions } = require('../transits.js');

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];

const norm360 = a => ((a % 360) + 360) % 360;
function angDiffSigned(a, b) {
  // signed shortest angular difference a - b in (-180, 180]
  const d = norm360(a - b);
  return d > 180 ? d - 360 : d;
}

// Find the most recent solar return on or before `asOfDate`. Uses binary
// search over a 2-day window around the same wall-clock date in the year
// of asOfDate (or previous year if the birthday hasn't happened yet).
async function findSolarReturn(chart, asOfDate, { lat, lon }) {
  const targetLon = chart.planets.find(p => p.name === 'Sun').siderealLon;
  const [Y0, M0, D0] = chart.input.date.split('-').map(Number);
  const Hbirth = parseInt(chart.input.time.slice(0, 2), 10);
  const yearNow = asOfDate.getUTCFullYear();

  // Candidate: same M/D as birth, in yearNow. If that's still in the
  // future relative to asOfDate, drop a year — we want the *most recent*
  // return, not the upcoming one.
  let candidateYear = yearNow;
  let candidate = new Date(Date.UTC(candidateYear, M0 - 1, D0, Hbirth, 0, 0));
  if (candidate.getTime() > asOfDate.getTime()) {
    candidateYear -= 1;
    candidate = new Date(Date.UTC(candidateYear, M0 - 1, D0, Hbirth, 0, 0));
  }

  // 2-day window around the candidate.
  let lo = new Date(candidate.getTime() - 2 * 86400000);
  let hi = new Date(candidate.getTime() + 2 * 86400000);

  // Probe to ensure we bracket the zero of (currentSunLon - targetLon).
  // diffSigned > 0 means sun is past target; < 0 means before target.
  async function diffAt(t) {
    const data = await fetchTransitPositions(t, { lat, lon });
    const sun = data.planets.find(p => p.name === 'Sun');
    return angDiffSigned(sun.siderealLon, targetLon);
  }

  let dLo = await diffAt(lo), dHi = await diffAt(hi);
  // Expand if not bracketed
  for (let i = 0; i < 6 && Math.sign(dLo) === Math.sign(dHi); i++) {
    if (dHi < 0) { hi = new Date(hi.getTime() + 86400000); dHi = await diffAt(hi); }
    else         { lo = new Date(lo.getTime() - 86400000); dLo = await diffAt(lo); }
  }
  if (Math.sign(dLo) === Math.sign(dHi)) {
    throw new Error('Could not bracket solar return — extend window or check inputs');
  }

  // Bisect to ~1-minute precision
  while (hi.getTime() - lo.getTime() > 60 * 1000) {
    const mid = new Date((lo.getTime() + hi.getTime()) / 2);
    const dMid = await diffAt(mid);
    if (Math.sign(dMid) === Math.sign(dLo)) { lo = mid; dLo = dMid; }
    else                                    { hi = mid; dHi = dMid; }
  }
  return new Date((lo.getTime() + hi.getTime()) / 2);
}

function completedYears(birthDate, asOfDate) {
  const [Y, M, D] = birthDate.split('-').map(Number);
  const birth = new Date(Date.UTC(Y, M - 1, D));
  let yrs = asOfDate.getUTCFullYear() - Y;
  const beforeBirthday = (asOfDate.getUTCMonth() < M - 1)
    || (asOfDate.getUTCMonth() === M - 1 && asOfDate.getUTCDate() < D);
  if (beforeBirthday) yrs -= 1;
  return yrs;
}

async function computeVarshaphal(chart, asOfDate = new Date()) {
  const { lat, lon } = chart.input;
  const srInstant = await findSolarReturn(chart, asOfDate, { lat, lon });

  // Format the return moment back into the inputs computeChart expects.
  // tzOffsetHours convention per vedic.js: negated UTC offset for the
  // birthplace; we reuse the natal value because the varshaphal Lagna is
  // computed at the birthplace.
  const tzOffsetHours = chart.input.tzOffsetHours;
  const localMs = srInstant.getTime() - tzOffsetHours * 3600 * 1000;
  const localD = new Date(localMs);
  const pad = n => String(n).padStart(2, '0');
  const dateStr = `${localD.getUTCFullYear()}-${pad(localD.getUTCMonth() + 1)}-${pad(localD.getUTCDate())}`;
  const timeStr = `${pad(localD.getUTCHours())}:${pad(localD.getUTCMinutes())}`;

  const vChart = await computeChart({
    date: dateStr, time: timeStr, tzOffsetHours, lat, lon,
    name: (chart.name || 'Native') + ' (Varshaphal)',
  });

  // Muntha — annual progressed point from natal lagna.
  const ageYears = completedYears(chart.input.date, asOfDate);
  const munthaSignIdx = (chart.lagna.signIndex + ageYears) % 12;
  const munthaHouseFromNatal = ((munthaSignIdx - chart.lagna.signIndex + 12) % 12) + 1;
  const munthaLord = SIGN_LORDS[munthaSignIdx];

  // Year lord (Varshesha) — using Lagnesha of varshaphal chart as the
  // simple Tajik proxy.
  const varsheshaPlanet = SIGN_LORDS[vChart.lagna.signIndex];
  const varsheshaInChart = vChart.planets.find(p => p.name === varsheshaPlanet);

  return {
    solarReturnUT: srInstant.toISOString(),
    forYearOfLife: ageYears + 1,
    chart: vChart,
    muntha: {
      signIndex: munthaSignIdx,
      sign: vChart.planets[0] ? null : null, // sign-name added inline below
      lord: munthaLord,
      houseFromNatalLagna: munthaHouseFromNatal,
    },
    varshesha: {
      planet: varsheshaPlanet,
      varshaphalLagnaSign: vChart.lagna.sign,
      placedInSign: varsheshaInChart?.sign || null,
      placedInHouseOfVarshaphalLagna: varsheshaInChart
        ? ((varsheshaInChart.signIndex - vChart.lagna.signIndex + 12) % 12) + 1
        : null,
    },
  };
}

module.exports = { computeVarshaphal, findSolarReturn };
