// Transit (gochar) helpers — query the sweph sidecar for planetary
// positions at any moment, not just the birth moment. Used by:
//   - Sade Sati / Shani Dhaiya detection (current Saturn)
//   - The transits chapter (current slow movers)
//   - Varshaphal (positions at the solar-return moment)
//
// Lat/lon default to the sidecar's reference (Colombo). Ascendant from a
// transit query isn't used — the planets array is what we care about.

'use strict';

const SWEPH_URL = process.env.SWEPH_SIDECAR_URL || 'http://127.0.0.1:5544';

function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

async function fetchTransitPositions(asOfDate, { lat = 6.9271, lon = 79.8612 } = {}) {
  const jd = julianDay(asOfDate);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${SWEPH_URL}/positions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd, lat, lon }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`sweph sidecar HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error(`sweph sidecar: ${data.error || 'unknown'}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// Convenience: get only the sidereal longitude of one planet at `asOfDate`.
async function transitLongitude(planetName, asOfDate, opts) {
  const data = await fetchTransitPositions(asOfDate, opts);
  const p = (data.planets || []).find(x => x.name === planetName);
  return p ? p.siderealLon : null;
}

const signOf = lon => Math.floor((((lon % 360) + 360) % 360) / 30);

// Scan forward from `startDate` for up to `windowDays` days looking for the
// first sign change ("ingress") of each given planet. Uses coarse 7-day
// steps then binary-searches to ~1-hour precision. Returns:
//   { planet, fromSign, toSign, atUT (ISO), atJD }[]
//
// Designed for slow movers (Saturn, Jupiter, Rahu, Ketu). Fast movers like
// Moon would need much finer stepping and aren't useful here anyway.
async function ingressScan(planets, startDate, windowDays = 365, opts) {
  const results = [];
  for (const planet of planets) {
    const startLon = await transitLongitude(planet, startDate, opts);
    if (startLon == null) continue;
    const startSign = signOf(startLon);

    // Coarse scan
    let prevDate = startDate, prevLon = startLon, prevSign = startSign;
    let found = null;
    for (let d = 7; d <= windowDays; d += 7) {
      const ts = new Date(startDate.getTime() + d * 86400000);
      const lon = await transitLongitude(planet, ts, opts);
      const sign = signOf(lon);
      if (sign !== prevSign) { found = { lo: prevDate, hi: ts, fromSign: prevSign, toSign: sign }; break; }
      prevDate = ts; prevLon = lon; prevSign = sign;
    }
    if (!found) continue;

    // Binary search within [lo, hi] down to ~1 hour
    let lo = found.lo, hi = found.hi;
    while (hi.getTime() - lo.getTime() > 3600 * 1000) {
      const mid = new Date((lo.getTime() + hi.getTime()) / 2);
      const midLon = await transitLongitude(planet, mid, opts);
      const midSign = signOf(midLon);
      if (midSign === found.fromSign) lo = mid; else hi = mid;
    }
    results.push({
      planet,
      fromSign: found.fromSign,
      toSign: found.toSign,
      atUT: hi.toISOString(),
      atJD: hi.getTime() / 86400000 + 2440587.5,
    });
  }
  return results;
}

module.exports = { fetchTransitPositions, transitLongitude, ingressScan };
