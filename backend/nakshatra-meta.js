// Per-nakshatra metadata used for character/temperament/compatibility chapters.
//
// Source: Brihat Parashara Hora Shastra + Phaladeepika consolidated tables.
// Each entry covers the five classical attributes a Vedic report references:
//
//   deity   — presiding deity (devata)
//   gana    — temperament class: deva / manushya / rakshasa
//   yoni    — animal symbol + sex; the 14-yoni system used in Ashtakuta
//             marriage matching. ('mongoose' is solo and has no pairing.)
//   nadi    — adi / madhya / antya; used for dosha checks in compatibility
//   varna   — brahmin / kshatriya / vaishya / shudra (some classical sources
//             give shudra further sub-classes — we collapse to the standard
//             four; "servant" / "butcher" / "mleccha" exists in some tables
//             but they map onto shudra for Ashtakuta purposes)
//
// Sinhala renderings are kept in glossary.js so they stay near the other
// translation tables.

'use strict';

// Order matches vedic.js NAKSHATRAS so the index aligns 1:1.
const NAKSHATRA_META = [
  { name: 'Ashwini',          deity: 'Ashwini Kumaras', gana: 'deva',     yoni: 'horse',     yoniSex: 'male',   nadi: 'adi',    varna: 'vaishya' },
  { name: 'Bharani',          deity: 'Yama',            gana: 'manushya', yoni: 'elephant',  yoniSex: 'male',   nadi: 'madhya', varna: 'shudra' },
  { name: 'Krittika',         deity: 'Agni',            gana: 'rakshasa', yoni: 'sheep',     yoniSex: 'female', nadi: 'antya',  varna: 'brahmin' },
  { name: 'Rohini',           deity: 'Brahma',          gana: 'manushya', yoni: 'serpent',   yoniSex: 'male',   nadi: 'antya',  varna: 'shudra' },
  { name: 'Mrigashira',       deity: 'Soma',            gana: 'deva',     yoni: 'serpent',   yoniSex: 'female', nadi: 'madhya', varna: 'shudra' },
  { name: 'Ardra',            deity: 'Rudra',           gana: 'manushya', yoni: 'dog',       yoniSex: 'female', nadi: 'adi',    varna: 'shudra' },
  { name: 'Punarvasu',        deity: 'Aditi',           gana: 'deva',     yoni: 'cat',       yoniSex: 'female', nadi: 'adi',    varna: 'vaishya' },
  { name: 'Pushya',           deity: 'Brihaspati',      gana: 'deva',     yoni: 'sheep',     yoniSex: 'male',   nadi: 'madhya', varna: 'kshatriya' },
  { name: 'Ashlesha',         deity: 'Nagas',           gana: 'rakshasa', yoni: 'cat',       yoniSex: 'male',   nadi: 'antya',  varna: 'shudra' },
  { name: 'Magha',            deity: 'Pitris',          gana: 'rakshasa', yoni: 'rat',       yoniSex: 'male',   nadi: 'antya',  varna: 'shudra' },
  { name: 'Purva Phalguni',   deity: 'Bhaga',           gana: 'manushya', yoni: 'rat',       yoniSex: 'female', nadi: 'madhya', varna: 'brahmin' },
  { name: 'Uttara Phalguni',  deity: 'Aryaman',         gana: 'manushya', yoni: 'cow',       yoniSex: 'male',   nadi: 'adi',    varna: 'kshatriya' },
  { name: 'Hasta',            deity: 'Surya',           gana: 'deva',     yoni: 'buffalo',   yoniSex: 'male',   nadi: 'adi',    varna: 'vaishya' },
  { name: 'Chitra',           deity: 'Vishwakarma',     gana: 'rakshasa', yoni: 'tiger',     yoniSex: 'female', nadi: 'madhya', varna: 'shudra' },
  { name: 'Swati',            deity: 'Vayu',            gana: 'deva',     yoni: 'buffalo',   yoniSex: 'female', nadi: 'antya',  varna: 'shudra' },
  { name: 'Vishakha',         deity: 'Indra-Agni',      gana: 'rakshasa', yoni: 'tiger',     yoniSex: 'male',   nadi: 'antya',  varna: 'shudra' },
  { name: 'Anuradha',         deity: 'Mitra',           gana: 'deva',     yoni: 'deer',      yoniSex: 'female', nadi: 'madhya', varna: 'shudra' },
  { name: 'Jyeshtha',         deity: 'Indra',           gana: 'rakshasa', yoni: 'deer',      yoniSex: 'male',   nadi: 'adi',    varna: 'shudra' },
  { name: 'Mula',             deity: 'Nirriti',         gana: 'rakshasa', yoni: 'dog',       yoniSex: 'male',   nadi: 'adi',    varna: 'shudra' },
  { name: 'Purva Ashadha',    deity: 'Apas',            gana: 'manushya', yoni: 'monkey',    yoniSex: 'male',   nadi: 'madhya', varna: 'brahmin' },
  { name: 'Uttara Ashadha',   deity: 'Vishvedevas',     gana: 'manushya', yoni: 'mongoose',  yoniSex: 'male',   nadi: 'antya',  varna: 'kshatriya' },
  { name: 'Shravana',         deity: 'Vishnu',          gana: 'deva',     yoni: 'monkey',    yoniSex: 'female', nadi: 'antya',  varna: 'shudra' },
  { name: 'Dhanishta',        deity: 'Vasus',           gana: 'rakshasa', yoni: 'lion',      yoniSex: 'female', nadi: 'madhya', varna: 'shudra' },
  { name: 'Shatabhisha',      deity: 'Varuna',          gana: 'rakshasa', yoni: 'horse',     yoniSex: 'female', nadi: 'adi',    varna: 'shudra' },
  { name: 'Purva Bhadrapada', deity: 'Aja Ekapada',     gana: 'manushya', yoni: 'lion',      yoniSex: 'male',   nadi: 'adi',    varna: 'brahmin' },
  { name: 'Uttara Bhadrapada',deity: 'Ahir Budhnya',    gana: 'manushya', yoni: 'cow',       yoniSex: 'female', nadi: 'madhya', varna: 'kshatriya' },
  { name: 'Revati',           deity: 'Pushan',          gana: 'deva',     yoni: 'elephant',  yoniSex: 'female', nadi: 'antya',  varna: 'shudra' },
];

const _byName = Object.fromEntries(NAKSHATRA_META.map(m => [m.name, m]));

// Look up the metadata block for a nakshatra by its canonical English name
// (as used in vedic.js). Returns null for unknown names.
function nakshatraMeta(name) {
  return _byName[name] || null;
}

module.exports = { NAKSHATRA_META, nakshatraMeta };
