// Birth Panchang — the five limbs of the Vedic almanac applied to a moment
// of birth. Pure functions over Sun + Moon sidereal longitudes and the
// civil date in the birth-place timezone. Sunrise-based vara is a refinement
// we don't currently model — for births before local sunrise the vara may
// differ by one weekday from the strict Drik convention.

'use strict';

const TITHI_NAMES = [
  // Shukla paksha (waxing moon) 1..15
  'Shukla Pratipada','Shukla Dvitiya','Shukla Tritiya','Shukla Chaturthi','Shukla Panchami',
  'Shukla Shashthi','Shukla Saptami','Shukla Ashtami','Shukla Navami','Shukla Dashami',
  'Shukla Ekadashi','Shukla Dvadashi','Shukla Trayodashi','Shukla Chaturdashi','Purnima',
  // Krishna paksha (waning moon) 1..15 (15 = Amavasya / new moon)
  'Krishna Pratipada','Krishna Dvitiya','Krishna Tritiya','Krishna Chaturthi','Krishna Panchami',
  'Krishna Shashthi','Krishna Saptami','Krishna Ashtami','Krishna Navami','Krishna Dashami',
  'Krishna Ekadashi','Krishna Dvadashi','Krishna Trayodashi','Krishna Chaturdashi','Amavasya',
];

const YOGA_NAMES = [
  'Vishkambha','Priti','Ayushman','Saubhagya','Shobhana','Atiganda','Sukarma','Dhriti','Shula',
  'Ganda','Vridhi','Dhruva','Vyaghata','Harshana','Vajra','Siddhi','Vyatipata','Variyana',
  'Parigha','Shiva','Siddha','Sadhya','Shubha','Shukla','Brahma','Indra','Vaidhriti',
];

// 7 movable (chara) karanas — cycle through half-tithis 1..56.
const CHARA_KARANAS = ['Bava','Balava','Kaulava','Taitila','Garaja','Vanija','Vishti'];
// 4 fixed (sthira) karanas occupy half-tithis 57, 58, 59, 0 in that order.
const STHIRA_KARANAS = { 57: 'Shakuni', 58: 'Chatushpada', 59: 'Naga', 0: 'Kimstughna' };

// Sunday = 0 .. Saturday = 6, matching JavaScript's Date.getUTCDay().
const VARA_NAMES = ['Ravivara','Somavara','Mangalavara','Budhavara','Guruvara','Shukravara','Shanivara'];
const VARA_LORDS = ['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn'];

const norm360 = a => ((a % 360) + 360) % 360;

function tithiAt(sunLon, moonLon) {
  const angle = norm360(moonLon - sunLon);
  const idx = Math.floor(angle / 12);         // 0..29
  const within = (angle - idx * 12) / 12;     // 0..1 fraction elapsed
  return {
    index: idx,
    number: idx + 1,
    name: TITHI_NAMES[idx],
    paksha: idx < 15 ? 'Shukla' : 'Krishna',
    elapsedFraction: +within.toFixed(4),
  };
}

function yogaAt(sunLon, moonLon) {
  const angle = norm360(sunLon + moonLon);
  const seg = 360 / 27;
  const idx = Math.floor(angle / seg);        // 0..26
  return { index: idx, number: idx + 1, name: YOGA_NAMES[idx] };
}

function karanaAt(sunLon, moonLon) {
  const angle = norm360(moonLon - sunLon);
  const halfIdx = Math.floor(angle / 6);      // 0..59
  if (STHIRA_KARANAS[halfIdx]) {
    return { index: halfIdx, name: STHIRA_KARANAS[halfIdx], type: 'sthira' };
  }
  // halfTithi 1..56 → cyclical chara karanas, offset so half-tithi 1 = Bava
  const charaIdx = (halfIdx - 1) % 7;
  return { index: halfIdx, name: CHARA_KARANAS[charaIdx], type: 'chara' };
}

// Vara (weekday) at the birth-place local date. We use the civil-date
// weekday rather than the sunrise-anchored convention, so an early-morning
// pre-sunrise birth lists the date's weekday rather than the previous day's.
// For tz convention see vedic.js: tzOffsetHours is the negated UTC offset.
function varaAt(dateStr, timeStr, tzOffsetHours) {
  const [Y, M, D] = dateStr.split('-').map(Number);
  const [h, m] = timeStr.split(':').map(Number);
  const localMs = Date.UTC(Y, M - 1, D, h, m, 0);
  // Civil date in the birth zone — the calendar day the locals would call it.
  const utcMs = localMs + tzOffsetHours * 3600 * 1000;
  // Re-derive the local-zone weekday from the local-as-UTC instant.
  const localDow = new Date(localMs).getUTCDay(); // 0 = Sunday
  return {
    weekdayIndex: localDow,
    name: VARA_NAMES[localDow],
    lord: VARA_LORDS[localDow],
    utInstant: new Date(utcMs).toISOString(),
  };
}

// Build the full birth panchang from the chart's sun/moon longitudes plus
// the original input (for the local-date weekday).
function buildPanchang({ sunLon, moonLon, date, time, tzOffsetHours }) {
  return {
    tithi:   tithiAt(sunLon, moonLon),
    vara:    varaAt(date, time, tzOffsetHours),
    nakshatra: null, // moonNakshatra already lives on chart.moonNakshatra
    yoga:    yogaAt(sunLon, moonLon),
    karana:  karanaAt(sunLon, moonLon),
  };
}

module.exports = {
  buildPanchang,
  tithiAt, yogaAt, karanaAt, varaAt,
  TITHI_NAMES, YOGA_NAMES, CHARA_KARANAS, STHIRA_KARANAS, VARA_NAMES, VARA_LORDS,
};
