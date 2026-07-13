// Ashta Kuta (Guna Milan) — the canonical 36-point Vedic compatibility system.
// 8 kutas: Varna(1) + Vashya(2) + Tara(3) + Yoni(4) + Graha Maitri(5) +
//          Gana(6) + Bhakoot(7) + Nadi(8) = 36 points.
// All inputs are derived from the natal Moon (sign, nakshatra, nakshatra lord).

const NAKSHATRA_NAMES = [
  'Ashwini','Bharani','Krittika','Rohini','Mrigashira','Ardra','Punarvasu',
  'Pushya','Ashlesha','Magha','Purva Phalguni','Uttara Phalguni','Hasta',
  'Chitra','Swati','Vishakha','Anuradha','Jyeshtha','Mula','Purva Ashadha',
  'Uttara Ashadha','Shravana','Dhanishta','Shatabhisha','Purva Bhadrapada',
  'Uttara Bhadrapada','Revati'
];

const SIGN_NAMES = [
  'Mesha','Vrishabha','Mithuna','Karka','Simha','Kanya',
  'Tula','Vrischika','Dhanu','Makara','Kumbha','Meena'
];

// ─── 1. Varna (1 pt) — caste/element grouping by Moon sign ──────────────────
// Brahmin (water) > Kshatriya (fire) > Vaishya (earth) > Shudra (air).
// Classical rule: groom's varna ≥ bride's. Reverse → 0; equal or above → 1.
const VARNA_BY_SIGN = [
  'Kshatriya','Vaishya','Shudra','Brahmin',
  'Kshatriya','Vaishya','Shudra','Brahmin',
  'Kshatriya','Vaishya','Shudra','Brahmin'
];
const VARNA_RANK = { Brahmin: 4, Kshatriya: 3, Vaishya: 2, Shudra: 1 };

// ─── 2. Vashya (2 pts) — biological/temperament classification ──────────────
// Mesha=Chatushpada, Vrishabha=Chatushpada, Mithuna=Manava, Karka=Jalachara,
// Simha=Vanachara, Kanya=Manava, Tula=Manava, Vrischika=Keeta,
// Dhanu=Manava, Makara=Jalachara, Kumbha=Manava, Meena=Jalachara.
const VASHYA_BY_SIGN = [
  'Chatushpada','Chatushpada','Manava','Jalachara',
  'Vanachara','Manava','Manava','Keeta',
  'Manava','Jalachara','Manava','Jalachara'
];
const VASHYA_MATRIX = {
  Manava:      { Manava: 2,   Chatushpada: 0.5, Jalachara: 1, Vanachara: 1, Keeta: 1 },
  Chatushpada: { Manava: 0.5, Chatushpada: 2,   Jalachara: 1, Vanachara: 0, Keeta: 1 },
  Jalachara:   { Manava: 1,   Chatushpada: 1,   Jalachara: 2, Vanachara: 1, Keeta: 1 },
  Vanachara:   { Manava: 1,   Chatushpada: 0,   Jalachara: 1, Vanachara: 2, Keeta: 0 },
  Keeta:       { Manava: 1,   Chatushpada: 1,   Jalachara: 1, Vanachara: 0, Keeta: 2 }
};

// ─── 3. Tara (3 pts) — birth-star compatibility, 9-fold cycle ───────────────
// For each direction (A→B, B→A): count nakshatras (inclusive), mod 9.
// Even remainders (0,2,4,6,8) are auspicious → 1.5 pts each direction.
const TARA_NAMES = ['Janma','Sampat','Vipat','Kshema','Pratyari','Sadhaka','Vadha','Mitra','Atimitra'];
function taraDir(fromIdx, toIdx) {
  const count = ((toIdx - fromIdx + 27) % 27) + 1;
  const rem   = count % 9; // 0 means 9th = Atimitra
  const auspicious = (rem % 2) === 0; // 0,2,4,6,8 good
  return { count, remainder: rem, name: TARA_NAMES[rem === 0 ? 8 : rem - 1], auspicious };
}

// ─── 4. Yoni (4 pts) — animal symbol per nakshatra ──────────────────────────
// 14 yonis (animals), each tagged Male or Female. Each nakshatra maps to one.
// (Pairs of nakshatras share an animal.)
const YONI_BY_NAK = [
  { animal:'Horse',    sex:'M' }, // 0  Ashwini
  { animal:'Elephant', sex:'M' }, // 1  Bharani
  { animal:'Goat',     sex:'F' }, // 2  Krittika
  { animal:'Snake',    sex:'M' }, // 3  Rohini
  { animal:'Snake',    sex:'F' }, // 4  Mrigashira
  { animal:'Dog',      sex:'F' }, // 5  Ardra
  { animal:'Cat',      sex:'F' }, // 6  Punarvasu
  { animal:'Goat',     sex:'M' }, // 7  Pushya
  { animal:'Cat',      sex:'M' }, // 8  Ashlesha
  { animal:'Rat',      sex:'M' }, // 9  Magha
  { animal:'Rat',      sex:'F' }, //10  Purva Phalguni
  { animal:'Cow',      sex:'F' }, //11  Uttara Phalguni
  { animal:'Buffalo',  sex:'F' }, //12  Hasta
  { animal:'Tiger',    sex:'F' }, //13  Chitra
  { animal:'Buffalo',  sex:'M' }, //14  Swati
  { animal:'Tiger',    sex:'M' }, //15  Vishakha
  { animal:'Deer',     sex:'F' }, //16  Anuradha
  { animal:'Deer',     sex:'M' }, //17  Jyeshtha
  { animal:'Dog',      sex:'M' }, //18  Mula
  { animal:'Monkey',   sex:'M' }, //19  Purva Ashadha
  { animal:'Mongoose', sex:'M' }, //20  Uttara Ashadha
  { animal:'Monkey',   sex:'F' }, //21  Shravana
  { animal:'Lion',     sex:'F' }, //22  Dhanishta
  { animal:'Horse',    sex:'F' }, //23  Shatabhisha
  { animal:'Lion',     sex:'M' }, //24  Purva Bhadrapada
  { animal:'Cow',      sex:'M' }, //25  Uttara Bhadrapada
  { animal:'Elephant', sex:'F' }  //26  Revati
];
// Classical enemy pairs: bidirectional 0 score.
const YONI_ENEMIES = [
  ['Cow','Tiger'], ['Elephant','Lion'], ['Horse','Buffalo'],
  ['Dog','Deer'],  ['Snake','Mongoose'],['Cat','Rat'],
  ['Monkey','Goat'], ['Lion','Elephant']
];
function yoniIsEnemy(a, b) {
  return YONI_ENEMIES.some(([x,y]) => (x===a && y===b) || (x===b && y===a));
}

// ─── 5. Graha Maitri (5 pts) — friendship between Moon-sign lords ────────────
const SIGN_LORDS = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
const FRIENDSHIP = {
  Sun:     { Sun:'self', Moon:'F',    Mars:'F', Mercury:'N', Jupiter:'F', Venus:'E', Saturn:'E' },
  Moon:    { Sun:'F',    Moon:'self', Mars:'N', Mercury:'F', Jupiter:'N', Venus:'N', Saturn:'N' },
  Mars:    { Sun:'F',    Moon:'F',    Mars:'self', Mercury:'E', Jupiter:'F', Venus:'N', Saturn:'N' },
  Mercury: { Sun:'F',    Moon:'E',    Mars:'N', Mercury:'self', Jupiter:'N', Venus:'F', Saturn:'N' },
  Jupiter: { Sun:'F',    Moon:'F',    Mars:'F', Mercury:'E', Jupiter:'self', Venus:'E', Saturn:'N' },
  Venus:   { Sun:'E',    Moon:'E',    Mars:'N', Mercury:'F', Jupiter:'N', Venus:'self', Saturn:'F' },
  Saturn:  { Sun:'E',    Moon:'E',    Mars:'E', Mercury:'F', Jupiter:'N', Venus:'F', Saturn:'self' }
};
function maitriScore(lordA, lordB) {
  const ab = FRIENDSHIP[lordA][lordB];
  const ba = FRIENDSHIP[lordB][lordA];
  // Same lord → both treat each other as 'self' → max friendship.
  if (ab === 'self' || ba === 'self') return { score: 5, pair: 'Self' };
  // Map mutual relationship to score.
  const pair = ab + ba; // 'FF','FN','NN','FE','NE','EE' (any order)
  const map = {
    FF: 5, FN: 4, NF: 4,
    NN: 3,
    FE: 1, EF: 1,
    NE: 0.5, EN: 0.5,
    EE: 0
  };
  return { score: map[pair] ?? 0, pair };
}

// ─── 6. Gana (6 pts) — temperament class per nakshatra ──────────────────────
const GANA_BY_NAK = [
  'Deva','Manushya','Rakshasa','Manushya','Deva','Manushya','Deva',
  'Deva','Rakshasa','Rakshasa','Manushya','Manushya','Deva','Rakshasa',
  'Deva','Rakshasa','Deva','Rakshasa','Rakshasa','Manushya','Manushya',
  'Deva','Rakshasa','Rakshasa','Manushya','Manushya','Deva'
];
function ganaScore(a, b) {
  if (a === b) return 6;
  if ((a === 'Deva' && b === 'Manushya') || (a === 'Manushya' && b === 'Deva')) return 5;
  if ((a === 'Manushya' && b === 'Rakshasa') || (a === 'Rakshasa' && b === 'Manushya')) return 1;
  // Deva ↔ Rakshasa
  return 0;
}

// ─── 7. Bhakoot (7 pts) — Moon-sign distance both ways ──────────────────────
// Inauspicious distances: 6/8, 9/5, 12/2 → 0. Otherwise → 7.
function bhakootScore(signA, signB) {
  const fwd = ((signB - signA + 12) % 12) + 1; // 1..12
  const rev = ((signA - signB + 12) % 12) + 1;
  const pair = [fwd, rev].sort((a,b)=>a-b).join('/');
  const bad = pair === '6/8' || pair === '5/9' || pair === '2/12';
  return { score: bad ? 0 : 7, pair };
}

// ─── 8. Nadi (8 pts) — pulse type, same nadi = nadi dosha ───────────────────
const NADI_BY_NAK = [
  'Adi','Madhya','Antya','Antya','Madhya','Adi','Adi',
  'Madhya','Antya','Antya','Madhya','Adi','Adi','Madhya',
  'Antya','Antya','Madhya','Adi','Adi','Madhya','Antya',
  'Antya','Madhya','Adi','Adi','Madhya','Antya'
];
function nadiScore(a, b) { return a === b ? 0 : 8; }

// ─── Verdict band ───────────────────────────────────────────────────────────
function verdictKey(total) {
  if (total >= 32) return 'excellent';
  if (total >= 25) return 'verygood';
  if (total >= 18) return 'acceptable';
  return 'notrecommended';
}

// ─── Helpers ────────────────────────────────────────────────────────────────
function moonOf(chart) {
  const m = chart.planets.find(p => p.name === 'Moon');
  if (!m) throw new Error('Moon position missing from chart');
  const nakIdx = NAKSHATRA_NAMES.indexOf(chart.moonNakshatra.name);
  return {
    signIdx: m.signIndex,
    signName: m.sign,
    nakIdx,
    nakName: chart.moonNakshatra.name,
    nakLord: chart.moonNakshatra.lord
  };
}

function sumScores(kutas) { return kutas.reduce((s, k) => s + k.score, 0); }

// ─── Main entry ─────────────────────────────────────────────────────────────
function computePorondam(chartA, chartB, opts = {}) {
  const a = moonOf(chartA);
  const b = moonOf(chartB);
  // Genders are optional — only Varna's classical scoring needs them. Without
  // gender, fall back to a permissive symmetric rule: same varna = 1, adjacent
  // = 0.5, otherwise 0.
  const genderA = opts.genderA || null; // 'male' | 'female' | null
  const genderB = opts.genderB || null;

  // 1. Varna
  const varnaA = VARNA_BY_SIGN[a.signIdx];
  const varnaB = VARNA_BY_SIGN[b.signIdx];
  let varnaScore;
  if (genderA && genderB && genderA !== genderB) {
    const groom = genderA === 'male' ? varnaA : varnaB;
    const bride = genderA === 'male' ? varnaB : varnaA;
    varnaScore = VARNA_RANK[groom] >= VARNA_RANK[bride] ? 1 : 0;
  } else {
    const diff = Math.abs(VARNA_RANK[varnaA] - VARNA_RANK[varnaB]);
    varnaScore = diff === 0 ? 1 : diff === 1 ? 0.5 : 0;
  }

  // 2. Vashya
  const vashyaA = VASHYA_BY_SIGN[a.signIdx];
  const vashyaB = VASHYA_BY_SIGN[b.signIdx];
  const vashyaScore = VASHYA_MATRIX[vashyaA][vashyaB];

  // 3. Tara — directional both ways, each worth 1.5.
  const taraAB = taraDir(a.nakIdx, b.nakIdx);
  const taraBA = taraDir(b.nakIdx, a.nakIdx);
  const taraScore = (taraAB.auspicious ? 1.5 : 0) + (taraBA.auspicious ? 1.5 : 0);

  // 4. Yoni
  const yA = YONI_BY_NAK[a.nakIdx];
  const yB = YONI_BY_NAK[b.nakIdx];
  let yoniScore;
  let yoniDetail;
  if (yA.animal === yB.animal) {
    if (yA.sex !== yB.sex) { yoniScore = 4; yoniDetail = 'same-opposite-sex'; }
    else                   { yoniScore = 3; yoniDetail = 'same-same-sex'; }
  } else if (yoniIsEnemy(yA.animal, yB.animal)) {
    yoniScore = 0; yoniDetail = 'enemy';
  } else {
    yoniScore = 2; yoniDetail = 'neutral';
  }

  // 5. Graha Maitri
  const lordA = SIGN_LORDS[a.signIdx];
  const lordB = SIGN_LORDS[b.signIdx];
  const maitri = maitriScore(lordA, lordB);

  // 6. Gana
  const ganaA = GANA_BY_NAK[a.nakIdx];
  const ganaB = GANA_BY_NAK[b.nakIdx];
  const ganaSc = ganaScore(ganaA, ganaB);

  // 7. Bhakoot
  const bhak = bhakootScore(a.signIdx, b.signIdx);

  // 8. Nadi
  const nadiA = NADI_BY_NAK[a.nakIdx];
  const nadiB = NADI_BY_NAK[b.nakIdx];
  const nadiSc = nadiScore(nadiA, nadiB);

  const kutas = [
    {
      key: 'varna',  max: 1, score: varnaScore,
      a: varnaA, b: varnaB
    },
    {
      key: 'vashya', max: 2, score: vashyaScore,
      a: vashyaA, b: vashyaB
    },
    {
      key: 'tara',   max: 3, score: taraScore,
      forward:  { count: taraAB.count, name: taraAB.name, auspicious: taraAB.auspicious },
      backward: { count: taraBA.count, name: taraBA.name, auspicious: taraBA.auspicious }
    },
    {
      key: 'yoni',   max: 4, score: yoniScore,
      a: `${yA.animal} (${yA.sex})`, b: `${yB.animal} (${yB.sex})`, detail: yoniDetail
    },
    {
      key: 'maitri', max: 5, score: maitri.score,
      a: lordA, b: lordB, pair: maitri.pair
    },
    {
      key: 'gana',   max: 6, score: ganaSc,
      a: ganaA, b: ganaB
    },
    {
      key: 'bhakoot', max: 7, score: bhak.score,
      pair: bhak.pair
    },
    {
      key: 'nadi',   max: 8, score: nadiSc,
      a: nadiA, b: nadiB
    }
  ];

  const total = sumScores(kutas);
  return {
    total: +total.toFixed(1),
    max: 36,
    verdict: verdictKey(total),
    kutas,
    moons: {
      a: { sign: a.signName, nakshatra: a.nakName, nakshatraLord: a.nakLord },
      b: { sign: b.signName, nakshatra: b.nakName, nakshatraLord: b.nakLord }
    }
  };
}

module.exports = {
  computePorondam,
  NAKSHATRA_NAMES,
  SIGN_NAMES,
  VARNA_BY_SIGN,
  VASHYA_BY_SIGN,
  GANA_BY_NAK,
  NADI_BY_NAK,
  YONI_BY_NAK
};
