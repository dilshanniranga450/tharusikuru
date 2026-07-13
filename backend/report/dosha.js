// Doshas (afflictions) that classical Vedic readers look for in a chart.
//
// MANGAL (Kuja) DOSHA — Mars in houses 1, 2, 4, 7, 8, 12 counted from any
// of three reference points: Lagna, Moon, Venus. Common cancellations:
//   - Mars in own sign (Aries/Scorpio), exaltation (Capricorn), or
//     debilitation cancelled
//   - Mars conjunct or aspected by Jupiter / Moon
//   - Mars in 2nd house but in Mercury/Venus signs (Gemini/Virgo/Taurus/Libra)
//   - Other partner also has Mangal Dosha (mutual cancellation in match)
//   - Birth after age 28 (a Vedic conventional softening; we surface as note)
//
// SADE SATI — transit Saturn over the 12th/1st/2nd from natal Moon. Each
// phase ≈ 2.5 years (Saturn's stay per sign). Total ≈ 7.5 years.
// SHANI DHAIYA / ASHTAMA SHANI — Saturn transit through 4th or 8th from
// natal Moon (~2.5 years each).
// KANTAKA SHANI — Saturn in 1/4/7/10 from natal Moon; a related affliction.

'use strict';

const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];

function houseFrom(refSignIdx, targetSignIdx) {
  return ((targetSignIdx - refSignIdx + 12) % 12) + 1;
}

// --------------------------------------------------------- Mangal Dosha ----

const MANGAL_HOUSES = new Set([1, 2, 4, 7, 8, 12]);
const MARS_OWN_OR_EXALT = new Set([0, 7, 9]); // Aries, Scorpio, Capricorn
const MARS_FRIENDLY_2H_SIGNS = new Set([1, 2, 5, 6]); // Taurus, Gemini, Virgo, Libra
const SOFT_PLANETS_NEAR_MARS = new Set(['Jupiter', 'Moon']);

function mangalDosha(chart) {
  const mars = chart.planets.find(p => p.name === 'Mars');
  if (!mars) return { present: false };

  const lagnaIdx = chart.lagna.signIndex;
  const moonIdx  = chart.planets.find(p => p.name === 'Moon')?.signIndex;
  const venusIdx = chart.planets.find(p => p.name === 'Venus')?.signIndex;

  const fromLagna = houseFrom(lagnaIdx, mars.signIndex);
  const fromMoon  = moonIdx  != null ? houseFrom(moonIdx,  mars.signIndex) : null;
  const fromVenus = venusIdx != null ? houseFrom(venusIdx, mars.signIndex) : null;

  const triggers = [];
  if (MANGAL_HOUSES.has(fromLagna)) triggers.push({ from: 'Lagna', house: fromLagna });
  if (fromMoon  && MANGAL_HOUSES.has(fromMoon))  triggers.push({ from: 'Moon',  house: fromMoon  });
  if (fromVenus && MANGAL_HOUSES.has(fromVenus)) triggers.push({ from: 'Venus', house: fromVenus });

  const present = triggers.length > 0;
  if (!present) return { present: false, fromLagna, fromMoon, fromVenus };

  // Cancellations
  const cancellations = [];
  if (MARS_OWN_OR_EXALT.has(mars.signIndex)) {
    cancellations.push('Mars in own sign or exaltation (Aries / Scorpio / Capricorn)');
  }
  if (fromLagna === 2 && MARS_FRIENDLY_2H_SIGNS.has(mars.signIndex)) {
    cancellations.push('Mars in 2nd house but in a Mercury / Venus sign');
  }
  // Conjunct Jupiter or Moon
  const marsHouseTenants = chart.houses
    .find(h => h.signIndex === mars.signIndex)?.planets || [];
  for (const co of marsHouseTenants) {
    if (SOFT_PLANETS_NEAR_MARS.has(co)) {
      cancellations.push(`Mars conjunct ${co}`);
    }
  }
  // 7th-house aspect from Jupiter (every planet has a 7th aspect)
  const jup = chart.planets.find(p => p.name === 'Jupiter');
  if (jup && houseFrom(jup.signIndex, mars.signIndex) === 7) {
    cancellations.push('Mars aspected by Jupiter (7th from)');
  }
  const moon = chart.planets.find(p => p.name === 'Moon');
  if (moon && houseFrom(moon.signIndex, mars.signIndex) === 7) {
    cancellations.push('Mars aspected by Moon (7th from)');
  }

  return {
    present: true,
    severity: cancellations.length === 0 ? 'manifest' : 'cancelled',
    triggers,
    cancellations,
    fromLagna, fromMoon, fromVenus,
    marsSign: mars.sign, marsSignIndex: mars.signIndex,
  };
}

// ----------------------------------------------------- Saturn afflictions ---
//
// These all depend on Saturn's *transit* position — i.e. a sidereal longitude
// at the asOf date, not at birth. We expose a helper that takes the natal
// chart plus today's Saturn sidereal longitude and returns the status. The
// caller is responsible for fetching the transit Saturn position (via the
// sweph sidecar) and passing it in — keeps this module pure-compute.

function saturnAfflictions(chart, transitSaturnSiderealLon) {
  if (transitSaturnSiderealLon == null) return null;
  const sat = ((Math.floor(transitSaturnSiderealLon / 30) % 12) + 12) % 12;
  const moonIdx = chart.planets.find(p => p.name === 'Moon')?.signIndex;
  if (moonIdx == null) return null;

  const houseFromMoon = houseFrom(moonIdx, sat);

  // Sade Sati phase: Saturn in 12 / 1 / 2 from natal Moon.
  let sadeSati = null;
  if ([12, 1, 2].includes(houseFromMoon)) {
    const phase = houseFromMoon === 12 ? 'rising'
                : houseFromMoon === 1  ? 'peak'
                : 'setting';
    sadeSati = { active: true, phase, houseFromMoon };
  } else {
    sadeSati = { active: false, houseFromMoon };
  }

  // Shani Dhaiya (Ashtama Shani / Kantaka Shani in 4 or 8 from Moon).
  const shaniDhaiya = [4, 8].includes(houseFromMoon)
    ? { active: true, type: houseFromMoon === 4 ? 'kantaka-4' : 'ashtama-8', houseFromMoon }
    : { active: false, houseFromMoon };

  // Kantaka Shani — Saturn in any kendra (1/4/7/10) from natal Moon. Overlaps
  // with Sade Sati peak (1) and the Dhaiya cases (4); kept as a separate flag
  // because the classical interpretation differs.
  const kantakaShani = [1, 4, 7, 10].includes(houseFromMoon)
    ? { active: true, kendraFromMoon: houseFromMoon }
    : { active: false, kendraFromMoon: houseFromMoon };

  return {
    transitSaturnSignIndex: sat,
    houseFromMoon,
    sadeSati,
    shaniDhaiya,
    kantakaShani,
  };
}

module.exports = {
  mangalDosha,
  saturnAfflictions,
  houseFrom,
};
