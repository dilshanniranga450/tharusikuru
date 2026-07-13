// Report-time enrichment. Takes a base chart from computeChart() and attaches
// the derived data the report's chapter extractors expect:
//   chart.karakas        — Atmakaraka & the 7 Jaimini chara karakas
//   chart.mangalDosha    — Mars affliction status from L/Moon/Venus + cancels
//   chart.transits       — today's sidereal positions of Sa/Ju/Ra/Ke
//   chart.saturn         — Sade Sati / Shani Dhaiya / Kantaka Shani status
//   chart.pratyantarTable — all 9 PDs of the currently-running antardasha
//
// Anything that requires a sidecar transit call (today's Saturn position
// etc.) happens here, not in vedic.js, so the natal-only chart path used
// by the free site stays a single sidecar round-trip.

'use strict';

const { computeKarakas } = require('./jaimini.js');
const { mangalDosha, saturnAfflictions } = require('./dosha.js');
const { currentAntardashaPratyantars } = require('./chart-extras.js');
const { fetchTransitPositions, ingressScan } = require('../transits.js');
const { computeShadbala, computeBhavaBala } = require('./shadbala.js');
const { computeAshtakavarga } = require('./ashtakavarga.js');
const { computeVarshaphal } = require('./varshaphal.js');

const TRANSIT_TRACKED = ['Saturn', 'Jupiter', 'Rahu', 'Ketu', 'Sun', 'Moon', 'Mars', 'Mercury', 'Venus'];

async function enrichChartForReport(chart, asOfDate = new Date()) {
  // Karakas + Mangal Dosha are pure — no sidecar call needed.
  chart.karakas = computeKarakas(chart);
  chart.mangalDosha = mangalDosha(chart);
  chart.pratyantarTable = currentAntardashaPratyantars(chart.dasha, asOfDate);

  // P4 pure compute: Shadbala, Bhava Bala, Ashtakavarga. Deterministic
  // numerical derivations — no network. Skipped on failure (defensive).
  try { chart.shadbala = computeShadbala(chart); }     catch (e) { chart.shadbala = null; }
  try { chart.bhavaBala = computeBhavaBala(chart); }   catch (e) { chart.bhavaBala = null; }
  try { chart.ashtakavarga = computeAshtakavarga(chart); } catch (e) { chart.ashtakavarga = null; }

  // Transits — one sidecar call for the as-of date; failures are non-fatal
  // (the report still generates, just without the Saturn-affliction section).
  try {
    const data = await fetchTransitPositions(asOfDate);
    const map = {};
    for (const p of (data.planets || [])) {
      if (TRANSIT_TRACKED.includes(p.name)) {
        map[p.name] = {
          siderealLon: +p.siderealLon.toFixed(4),
          signIndex:   Math.floor(((p.siderealLon % 360) + 360) % 360 / 30),
          retrograde:  !!p.retrograde,
        };
      }
    }
    chart.transits = {
      asOf: asOfDate.toISOString().slice(0, 10),
      planets: map,
    };
    chart.saturn = saturnAfflictions(chart, map.Saturn?.siderealLon);

    // 12-month ingress scan for the slow movers. Best-effort: failures
    // here don't abort the rest of the enrichment.
    try {
      chart.transits.upcomingIngresses = await ingressScan(
        ['Saturn', 'Jupiter', 'Rahu', 'Ketu'], asOfDate, 365,
      );
    } catch (e) {
      chart.transits.upcomingIngresses = [];
    }
  } catch (err) {
    chart.transits = { asOf: asOfDate.toISOString().slice(0, 10), planets: {}, error: String(err.message || err) };
    chart.saturn = null;
  }

  // Varshaphal (annual chart). Fails silently if the sidecar is unreachable.
  try { chart.varshaphal = await computeVarshaphal(chart, asOfDate); }
  catch (err) { chart.varshaphal = { error: String(err.message || err) }; }

  return chart;
}

module.exports = { enrichChartForReport };
