// Deterministic (no-LLM) chapter writer for the Sinhala Vedic report.
//
// Produces the SAME shape of output as writer.js's DeepSeek path — Sinhala HTML
// fragments per chapter — but composes everything from a built-in knowledge
// base + the computed chart facts. Zero API cost, fully reproducible.
//
// Design: small knowledge tables (planets, signs, houses, nakshatras, dignity,
// dasha themes, yogas, doshas, karakas) + composition helpers + one composer
// per chapter id, dispatched by composeChapter(). Any chapter without a bespoke
// composer falls back to a readable facts dump so nothing renders blank.

'use strict';

// ── escape (chart.name is the only user-supplied string we interpolate) ──
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── signs (signIndex 0..11) ─────────────────────────────────────────
const SIGN_SI = ['මේෂ', 'වෘෂභ', 'මිථුන', 'කටක', 'සිංහ', 'කන්‍යා', 'තුලා', 'වෘශ්චික', 'ධනු', 'මකර', 'කුම්භ', 'මීන'];
const SIGN_IDX = { Mesha: 0, Vrishabha: 1, Mithuna: 2, Karka: 3, Simha: 4, Kanya: 5, Tula: 6, Vrischika: 7, Dhanu: 8, Makara: 9, Kumbha: 10, Meena: 11 };
const SIGN_LORD = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
// element + modality + one-line nature, per sign.
const SIGN_TRAIT = [
  'ගිනි තත්ත්වයේ චර රාශියකි — ක්‍රියාශීලී, ධෛර්යවන්ත හා ඉදිරිගාමී ස්වභාවයක්',
  'පෘථිවි තත්ත්වයේ ස්ථිර රාශියකි — ස්ථාවර, ඉවසිලිවන්ත හා සැප කැමති ස්වභාවයක්',
  'වායු තත්ත්වයේ ද්විස්වභාව රාශියකි — බුද්ධිමත්, කථික හා විචල්‍ය ස්වභාවයක්',
  'ජල තත්ත්වයේ චර රාශියකි — හැඟීම්බර, රැකවරණශීලී හා මනෝමය ස්වභාවයක්',
  'ගිනි තත්ත්වයේ ස්ථිර රාශියකි — ආඩම්බර, නායකත්ව සහ කීර්ති කැමති ස්වභාවයක්',
  'පෘථිවි තත්ත්වයේ ද්විස්වභාව රාශියකි — විශ්ලේෂණශීලී, සැලකිලිමත් හා ක්‍රමවත් ස්වභාවයක්',
  'වායු තත්ත්වයේ චර රාශියකි — සමබර, සබඳතා කැමති හා සෞන්දර්යවාදී ස්වභාවයක්',
  'ජල තත්ත්වයේ ස්ථිර රාශියකි — තීව්‍ර, ගැඹුරු හා රහස්‍යවාදී ස්වභාවයක්',
  'ගිනි තත්ත්වයේ ද්විස්වභාව රාශියකි — ධාර්මික, ආශාවාදී හා දාර්ශනික ස්වභාවයක්',
  'පෘථිවි තත්ත්වයේ චර රාශියකි — වගකීම්සහගත, කැපවූ හා ඉලක්කගාමී ස්වභාවයක්',
  'වායු තත්ත්වයේ ස්ථිර රාශියකි — ස්වාධීන, මානවවාදී හා නවෝත්පාදක ස්වභාවයක්',
  'ජල තත්ත්වයේ ද්විස්වභාව රාශියකි — කරුණාබර, කල්පනාශීලී හා ආධ්‍යාත්මික ස්වභාවයක්',
];

// nakshatra English → Sinhala
const NAK_SI = {
  'Ashwini': 'අශ්වයුජ', 'Bharani': 'භරණි', 'Krittika': 'කෘත්තිකා', 'Rohini': 'රෝහිණී', 'Mrigashira': 'මෘගශීර්ෂ',
  'Ardra': 'ආර්ද්‍රා', 'Punarvasu': 'පුනර්වසු', 'Pushya': 'පුෂ්‍ය', 'Ashlesha': 'ආශ්ලේෂා', 'Magha': 'මඝා',
  'Purva Phalguni': 'පූර්ව ඵල්ගුණී', 'Uttara Phalguni': 'උත්තර ඵල්ගුණී', 'Hasta': 'හස්ත', 'Chitra': 'චිත්‍රා',
  'Swati': 'ස්වාති', 'Vishakha': 'විශාඛා', 'Anuradha': 'අනුරාධා', 'Jyeshtha': 'ජ්‍යේෂ්ඨා', 'Mula': 'මූල',
  'Purva Ashadha': 'පූර්වාෂාඪා', 'Uttara Ashadha': 'උත්තරාෂාඪා', 'Shravana': 'ශ්‍රවණ', 'Dhanishta': 'ධනිෂ්ඨා',
  'Shatabhisha': 'ශතභිෂා', 'Purva Bhadrapada': 'පූර්ව භාද්‍රපදා', 'Uttara Bhadrapada': 'උත්තර භාද්‍රපදා', 'Revati': 'රේවතී',
};
const nak = n => NAK_SI[n] || n || '—';

// ── planets ──────────────────────────────────────────────────────────
const PSI = { Sun: 'රවි', Moon: 'චන්ද්‍ර', Mars: 'කුජ', Mercury: 'බුධ', Jupiter: 'ගුරු', Venus: 'සිකුරු', Saturn: 'සෙනසුරු', Rahu: 'රාහු', Ketu: 'කේතු' };
const KARAKA = {
  Sun: 'ආත්මය, පියා, තනතුර හා නායකත්වය',
  Moon: 'මනස, මව, හැඟීම් හා ජනප්‍රියතාව',
  Mars: 'ශක්තිය, ධෛර්යය, සහෝදරයන් හා දේපළ',
  Mercury: 'බුද්ධිය, සන්නිවේදනය, වෙළඳාම හා අධ්‍යාපනය',
  Jupiter: 'ඥානය, ගුරුවරු, දරුවන්, ධනය හා භාග්‍යය',
  Venus: 'විවාහය, සහකරු, කලාව හා සැප සම්පත්',
  Saturn: 'කර්මය, විනය, සේවය, ආයුෂ හා පසුබෑම්',
  Rahu: 'විදේශ, තාක්ෂණය, අභිලාෂ හා අවිනිශ්චිතතාව',
  Ketu: 'ආධ්‍යාත්මිකත්වය, මෝක්ෂය, වියෝග හා රහස්',
};
const NATURE = {
  Sun: 'ක්‍රෑර (මෘදු)', Moon: 'සෞම්‍ය', Mars: 'ක්‍රෑර', Mercury: 'සම (සංගතය අනුව)',
  Jupiter: 'මහා සෞම්‍ය', Venus: 'සෞම්‍ය', Saturn: 'ක්‍රෑර (මන්දගාමී)', Rahu: 'ඡායා (ක්‍රෑර)', Ketu: 'ඡායා (ක්‍රෑර)',
};

// dignity by signIndex
const EXALT = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };
const OWN = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10], Rahu: [], Ketu: [] };
function dignityOf(name, signIndex) {
  if (EXALT[name] === signIndex) return { state: 'උච්ච', q: 'ඉතා ශක්තිමත් — උපරිම ඵල', sense: 'මෙම ග්‍රහයාගේ සියලු ශුභ ගුණ මනාව ප්‍රකාශ වේ.' };
  if (DEBIL[name] === signIndex) return { state: 'නීච', q: 'දුර්වල — ඵල සඳහා වෙහෙසක්', sense: 'මෙහි දුර්වලත්වය ශාන්ති කර්ම මගින් සමනය කළ හැකි බව සම්ප්‍රදාය කියයි; නීචභංග යෝගයක් ඇත්නම් එය යළි ශක්තිමත් වේ.' };
  if ((OWN[name] || []).includes(signIndex)) return { state: 'ස්වක්ෂේත්‍ර', q: 'ශක්තිමත් — මනා ඵල', sense: 'ස්වකීය රාශියේ සිටීම ග්‍රහයාට බලය හා ස්ථාවරත්වය දෙයි.' };
  return { state: '', q: 'මධ්‍යස්ථ ඵල', sense: 'ග්‍රහයා එහි පිහිටි රාශියේ අධිපතියා සමඟ ඇති මිත්‍රත්වය මත ඵල තීව්‍රතාව වෙනස් වේ.' };
}

// ── houses (1..12) ───────────────────────────────────────────────────
const HAREA = ['ශරීරය/පෞරුෂය', 'ධනය/පවුල', 'සහෝදර/ධෛර්ය', 'මව/නිවස', 'දරුවන්/බුද්ධිය', 'රෝග/සතුරු', 'විවාහ/හවුල්', 'ආයුෂ/බාධා', 'භාග්‍ය/ධර්ම', 'වෘත්තිය/කීර්තිය', 'ලාභ/ආදායම', 'වියදම/විදේශ'];
const HFULL = ['ශරීරය, පෞරුෂය, ආත්මය හා සෞඛ්‍යය', 'ධනය, පවුල, කථාව හා ආහාර', 'සහෝදරයන්, ධෛර්යය, උත්සාහය හා කෙටි ගමන්', 'මව, නිවස, දේපළ, සුවය හා මූලික අධ්‍යාපනය', 'දරුවන්, බුද්ධිය, පූර්ව පුණ්‍ය හා ආදරය', 'රෝග, සතුරන්, ණය හා සේවය', 'විවාහය, සහකරු, හවුල් හා ව්‍යාපාර', 'ආයුෂ, බාධා, උරුමය, රහස් හා හදිසි සිදුවීම්', 'භාග්‍යය, ධර්මය, පියා, ගුරුවරු හා දිගු ගමන්', 'වෘත්තිය, තනතුර, කීර්තිය හා කර්මය', 'ලාභ, ආදායම, මිතුරන් හා අභිලාෂ', 'වියදම, විදේශ, මෝක්ෂය හා පාඩු'];

// ── dasha lord themes ───────────────────────────────────────────────
const DASHA_THEME = {
  Ketu: 'මෝක්ෂය, විකාශය, හදිසි වෙනස්කම් — අතහැරීමේ දැල්වීමක්',
  Venus: 'ප්‍රේමය, විනෝදය, පවුල් ජීවිතය, කලාත්මක සංවර්ධනය',
  Sun: 'ආත්ම ශක්තිය, ආඥාපතිත්වය, පිතෘ බන්ධනය, කීර්තිය',
  Moon: 'චිත්ත සුවය, මව, ස්ත්‍රී පක්ෂ බන්ධුතා, අභ්‍යන්තර සමතුලිතතාව',
  Mars: 'ක්‍රියාකාරීත්වය, ධෛර්යය, ණය, ශරීර ශක්තිය',
  Rahu: 'බාහිර ජයග්‍රහණ, විදේශ අවස්ථා, අසම්මත මාර්ග',
  Jupiter: 'ඥානය, දරු සම්පත, ආගමික වර්ධනය, සම්ප්‍රදායේ ආශීර්වාදය',
  Saturn: 'වැඩ, විනය, ප්‍රමාද, දිගුකාලීන ශිල්පය — සෙමින් ලැබෙන ප්‍රතිඵල',
  Mercury: 'සන්නිවේදනය, ව්‍යාපාර, ඉගෙනීම, බුද්ධිමය වෘත්තිය',
};

// ── yogas (key → name + meaning) ─────────────────────────────────────
const YOGA_KB = {
  pmp_ruchaka: { si: 'රුචක යෝගය', d: 'කුජ කේන්ද්‍රයක ස්වක්ෂේත්‍ර/උච්චව පිහිටීමෙන් උපදී — ධෛර්යය, නායකත්වය හා ශාරීරික ශක්තිය දෙයි. පඤ්ච මහාපුරුෂ යෝගයකි.' },
  pmp_bhadra: { si: 'භද්‍ර යෝගය', d: 'බුධ කේන්ද්‍රයක ශක්තිමත්ව පිහිටීමෙන් උපදී — තියුණු බුද්ධිය, කථන කුසලතා හා ව්‍යාපාරික සාර්ථකත්වය. පඤ්ච මහාපුරුෂ යෝගයකි.' },
  pmp_hamsa: { si: 'හංස යෝගය', d: 'ගුරු කේන්ද්‍රයක ශක්තිමත්ව පිහිටීමෙන් උපදී — ඥානය, ධර්මිෂ්ඨකම හා ගෞරවය. පඤ්ච මහාපුරුෂ යෝගයකි.' },
  pmp_malavya: { si: 'මාලව්‍ය යෝගය', d: 'සිකුරු කේන්ද්‍රයක ශක්තිමත්ව පිහිටීමෙන් උපදී — සැප සම්පත්, කලා රසය හා සුන්දරත්වය. පඤ්ච මහාපුරුෂ යෝගයකි.' },
  pmp_sasa: { si: 'ශශ යෝගය', d: 'සෙනසුරු කේන්ද්‍රයක ශක්තිමත්ව පිහිටීමෙන් උපදී — විනය, දිගුකාලීන බලය හා ජනනායකත්වය. පඤ්ච මහාපුරුෂ යෝගයකි.' },
  gaja_kesari: { si: 'ගජකේසරී යෝගය', d: 'ගුරු-චන්ද්‍ර කේන්ද්‍ර සම්බන්ධයෙන් උපදී — බුද්ධිය, කීර්තිය, සමාජ ගෞරවය හා දිගුකල් පවතින සුබ ඵල.' },
  budha_aditya: { si: 'බුධාදිත්‍ය යෝගය', d: 'රවි-බුධ එක් රාශියක එක්වීමෙන් උපදී — තියුණු බුද්ධිය, ශාස්ත්‍ර හා වාග්මීත්ව කුසලතා හා දැනුමින් ලබන කීර්තිය දෙයි.' },
  chandra_mangal: { si: 'චන්ද්‍ර මංගල යෝගය', d: 'චන්ද්‍ර-කුජ එකම රාශියේ සංයෝගයෙන් උපදී — ව්‍යාපාරික දක්ෂතාව, ධන සම්පාදන හැකියාව හා ව්‍යවසායශීලී උද්‍යෝගය ගෙන දෙයි.' },
  durudhara: { si: 'දුරුධර යෝගය', d: 'චන්ද්‍රයාගේ දෙපස (2-12) ග්‍රහ පිහිටීමෙන් උපදී — සම්පත් හා සහාය නොඅඩුව ලැබීම.' },
  sunapha: { si: 'සුනඵා යෝගය', d: 'චන්ද්‍රයාගෙන් 2 වැනි භාවයේ ග්‍රහ පිහිටීමෙන් උපදී — ස්වයං උත්සාහයෙන් ධනය හා කීර්තිය.' },
  anapha: { si: 'අනඵා යෝගය', d: 'චන්ද්‍රයාගෙන් 12 වැනි භාවයේ ග්‍රහ පිහිටීමෙන් උපදී — යහපත් ශරීර සෞඛ්‍යය හා සංයමය.' },
  kemadruma: { si: 'කේමද්‍රැම යෝගය', d: 'චන්ද්‍රයා හුදෙකලාව පිහිටීමෙන් උපදී — මුල් කාලයේ අරගල; අන් ශුභ පිහිටීම් මගින් මෙය බොහෝවිට භංග වේ.' },
  ubhayachari: { si: 'උභයචරී යෝගය', d: 'රවියාගේ දෙපස ග්‍රහ පිහිටීමෙන් උපදී — මනා කීර්තිය හා බහුවිධ දක්ෂතා.' },
  vesi: { si: 'වේසි යෝගය', d: 'රවියාගෙන් 2 වැනි භාවයේ ග්‍රහ පිහිටීමෙන් උපදී — ස්ථාවර ස්වභාවය හා සැලකිය යුතු තත්ත්වය.' },
  vasi: { si: 'වාසි යෝගය', d: 'රවියාගෙන් 12 වැනි භාවයේ ග්‍රහ පිහිටීමෙන් උපදී — දක්ෂතා හා සමාජ පිළිගැනීම.' },
  kala_sarpa: { si: 'කාල සර්ප යෝගය', d: 'සියලු ග්‍රහයන් රාහු-කේතු අක්ෂය තුළ සිරවීමෙන් උපදී — ජීවිතයේ තීව්‍ර වෙහෙස හා පසුව විශිෂ්ට නැගිටීම් ද ගෙන දෙයි. දෝෂයක් ලෙස පමණක් නොව, ඒකාග්‍ර ශක්තියක් ලෙස ද සැලකේ.' },
  raj_yoga: { si: 'රාජ යෝගය', d: 'කේන්ද්‍ර-ත්‍රිකෝණ අධිපතීන්ගේ සම්බන්ධයෙන් උපදින බල යෝගයකි — තත්ත්වය, බලය හා සමෘද්ධිය ගෙන දෙයි.' },
  vipreet_raj_yoga: { si: 'විපරීත රාජ යෝගය', d: 'දුස්ථාන (6/8/12) අධිපතීන්ගේ සම්බන්ධයෙන් උපදී — බාධා මැද්දෙන් අනපේක්ෂිත නැගිටීම් ගෙන දෙයි.' },
  dhana_yoga: { si: 'ධන යෝගය', d: 'ධන-ලාභ අධිපතීන්ගේ සම්බන්ධයෙන් උපදී — ආදායම් මාර්ග හා සම්පත් රැස්වීම පෙන්වයි.' },
  neecha_bhanga: { si: 'නීචභංග රාජ යෝගය', d: 'නීච ග්‍රහයෙකුගේ දුර්වලත්වය භංග වී යළි බලවත් වීමෙන් උපදී — මුල් අඩුපාඩු පසුව විශිෂ්ට ශක්තියක් බවට හැරේ.' },
};
const KARAKA_SI = {
  Atmakaraka: 'ආත්මකාරක (ආත්මයේ අරමුණ)', Amatyakaraka: 'අමාත්‍යකාරක (වෘත්තිය/මාර්ගය)',
  Bhratrikaraka: 'භ්‍රාතෘකාරක (සහෝදරයන්)', Matrikaraka: 'මාතෘකාරක (මව)',
  Putrakaraka: 'පුත්‍රකාරක (දරුවන්)', Gnatikaraka: 'ඥාතිකාරක (ඥාති/අභියෝග)', Darakaraka: 'දාරාකාරක (සහකරු)',
};

// ── helpers ──────────────────────────────────────────────────────────
function byName(chart, n) { return chart.planets.find(p => p.name === n); }
function houseOf(chart, n) { const i = chart.houses.findIndex(h => h.planets.includes(n)); return i < 0 ? null : i + 1; }
function p(html) { return `<p>${html}</p>`; }
function h3(t) { return `<h3>${t}</h3>`; }
function si(idx) { return SIGN_SI[idx] || '—'; }
function siOf(p_) { return p_ ? si(p_.signIndex) : '—'; }

// One rich planet section — sign, house, dignity, nakshatra, flags, co-tenants.
function planetSection(chart, name) {
  const pl = byName(chart, name);
  if (!pl) return p(`${PSI[name]} පිහිටීම මෙම හඳහනේ ගණනය කළ නොහැකි විය.`);
  const hn = houseOf(chart, name);
  const dig = dignityOf(name, pl.signIndex);
  const out = [];
  out.push(p(`${PSI[name]} (${KARAKA[name]}) ඔබේ හඳහනේ <strong>${si(pl.signIndex)}</strong> රාශියේ` +
    (hn ? ` <strong>${hn} වැනි භාවයේ</strong> (${HAREA[hn - 1]})` : '') +
    ` පිහිටා ඇත. ${SIGN_TRAIT[pl.signIndex]} වන මෙම රාශියේ ලක්ෂණ ${PSI[name]}ගේ ක්‍රියාකාරිත්වයට මුසු වේ.`));
  out.push(p(`මෙහි ${PSI[name]} ${dig.state ? '<strong>' + dig.state + '</strong> තත්ත්වයේ ' : ''}පිහිටා ඇති බැවින් එහි ඵල <strong>${dig.q}</strong> ලෙස ලැබේ. ${dig.sense}`));
  if (pl.nakshatra) {
    out.push(p(`${PSI[name]} <strong>${nak(pl.nakshatra)}</strong> නක්ෂත්‍රයේ පාද ${pl.pada} හි ගමන් කරයි` +
      (pl.nakshatraLord ? `; එහි අධිපති ${PSI[pl.nakshatraLord] || pl.nakshatraLord}ගේ ස්වභාවය ද මෙයට මුසු වේ` : '') + '.'));
  }
  if (hn) out.push(p(`${hn} වැනි භාවය ${HFULL[hn - 1]} නියෝජනය කරයි. එබැවින් ${PSI[name]}ගේ ${KARAKA[name]} යන කරුණු ඔබේ ජීවිතයේ මෙම ක්ෂේත්‍ර හරහා ප්‍රධාන වශයෙන් ප්‍රකාශ වේ.`));
  const flags = [];
  if (pl.retrograde) flags.push(`${PSI[name]} වක්‍රී (retrograde) ගමනක යෙදී ඇත — එහි ඵල අභ්‍යන්තරගත වී, එම කරුණු කරා නැවත නැවත හැරී යාමක් පෙන්වයි`);
  if (pl.combust) flags.push(`${PSI[name]} රවියට ඉතා ආසන්නව (අස්ථ/combust) පිහිටා ඇත — එහි ඵල කෙටි කලකට යටපත් විය හැක`);
  if (hn) { const asp = ((pl.signIndex + 6 - chart.lagna.signIndex + 12) % 12) + 1; flags.push(`දෘෂ්ටියෙන් ${PSI[name]} ${asp} වැනි භාවය බලයි`); }
  if (flags.length) out.push(p(flags.join('. ') + '.'));
  const co = (chart.houses.find(h => h.planets.includes(name))?.planets || []).filter(n => n !== name);
  if (co.length) out.push(p(`මෙම භාවයේ ${PSI[name]} සමඟ ${co.map(n => PSI[n] || n).join(', ')} ද එක්ව සිටී — මෙම ග්‍රහයන්ගේ ගුණ එකිනෙකට බලපායි.`));
  return out.join('\n');
}

// ── per-chapter composers ────────────────────────────────────────────
const C = {};

C['cover'] = (chart) => {
  if (chart.isPorondam) {
    const a = esc(chart.name || 'පළමු අය'); const b = esc((chart.partner && chart.partner.name) || 'දෙවැනි අය');
    return [
      p(`මෙය <strong>${a}</strong> සහ <strong>${b}</strong> යන දෙදෙනා සඳහා වෛදික ජ්‍යෝතිෂයේ අෂ්ට කූට (පොරොන්දම්) ක්‍රමය අනුව සකස් කළ විවාහ ගැළපීම් වාර්තාවයි.`),
      p(`දෙදෙනාගේම උපන් හඳහන් මත පදනම්ව, විවාහ ජීවිතයේ ගැළපීම අංග අටක් ඔස්සේ ලකුණු 36කින් විග්‍රහ වේ. මෙය මඟ පෙන්වීමක් මිස නියමයක් නොවේ — අවසන් තීරණය සැම විටම දෙදෙනා හා පවුල් අතේ ය.`),
    ].join('\n');
  }
  const reader = chart.name ? esc(chart.name) : 'ඔබ';
  return [
    p(`මෙය ${reader} සඳහා වෛදික ජ්‍යෝතිෂය අනුව සකස් කළ සම්පූර්ණ හඳහන් විග්‍රහයයි. ඔබේ උපන් මොහොතේ අහසේ පැවති ග්‍රහ පිහිටීම් මත පදනම්ව, ඔබේ ස්වභාවය, ශක්තීන්, අභියෝග හා ජීවිත කාල රේඛාව මෙහි පියවරෙන් පියවර විග්‍රහ වේ.`),
    p(`ලග්නය <strong>${si(chart.lagna.signIndex)}</strong> · චන්ද්‍ර නක්ෂත්‍රය <strong>${nak(chart.moonNakshatra?.name)}</strong> (පාද ${chart.moonNakshatra?.pada || '—'}) · අයනාංශය ${esc(chart.ayanamsaFmt || '')}.`),
    p(`මෙම වාර්තාව ජ්‍යෝතිෂ සම්ප්‍රදායානුකූලව ගණනය කරන ලද්දකි. එහි අරමුණ අනාගතය නියත වශයෙන් පැවසීම නොව, ඔබේ ජීවිතයේ ප්‍රවණතා හා කාල වකවානු තේරුම් ගැනීමට මඟ පෙන්වීමයි.`),
  ].join('\n');
};

C['exec-summary'] = (chart) => {
  const moon = byName(chart, 'Moon'); const sun = byName(chart, 'Sun');
  const ak = (chart.karakas || [])[0];
  const yogaNames = (chart.yogas || []).map(y => YOGA_KB[y.key]?.si || y.nameSi).filter(Boolean).slice(0, 4);
  const md = (chart.dasha || []).find(d => Date.parse(d.start) <= Date.now() && Date.parse(d.end) > Date.now());
  const out = [];
  out.push(p(`ඔබ <strong>${si(chart.lagna.signIndex)}</strong> ලග්නයෙන් උපන් අතර, චන්ද්‍රයා ${siOf(moon)} රාශියේ ${nak(chart.moonNakshatra?.name)} නක්ෂත්‍රයේ ය. රවි ${siOf(sun)} රාශියේ පිහිටයි. මෙය ඔබේ පෞරුෂයේ හා මනසේ මූලික වර්ණය සකසයි: ${SIGN_TRAIT[chart.lagna.signIndex]}.`));
  if (ak) out.push(p(`ඔබේ ආත්මකාරකය ${PSI[ak.planet] || ak.planet} වන අතර, එය ඔබේ ආත්මයේ ගැඹුරු අරමුණ පෙන්වයි.` + (yogaNames.length ? ` හඳහනේ සැලකිය යුතු යෝග අතර ${yogaNames.join(', ')} වැනි ඒවා දක්නට ලැබේ — මේවා ඔබේ ප්‍රබල පැති ලෙස ක්‍රියා කරයි.` : '')));
  const cautions = [];
  if (chart.mangalDosha?.present) cautions.push('කුජ දෝෂයක්');
  if (chart.saturn?.sadeSati?.active) cautions.push('සක්‍රිය සාඩේ සාති අවධියක්');
  out.push(p((md ? `වර්තමානයේ ${PSI[md.lord]} මහා දශාව (${DASHA_THEME[md.lord] || ''}) ක්‍රියාත්මක වේ. ` : '') +
    (cautions.length ? `අවධානය යොමු කළ යුතු කරුණු අතර ${cautions.join(' සහ ')} වේ — මේවා ශාප නොව, සැලකිල්ලෙන් කළමනාකරණය කළ හැකි ප්‍රවණතා ය.` : 'හඳහනේ විශේෂ බරපතළ දෝෂ දක්නට නොලැබේ.')));
  return out.join('\n');
};

C['glance'] = (chart) => {
  const out = [p(`ඔබේ හඳහනේ මූලික කුළුණු තුන — ලග්නය, රවි හා චන්ද්‍රයා — පහත දැක්වේ.`)];
  out.push(h3('ලග්නය') + planetLagnaLine(chart));
  out.push(h3('රවි') + planetSection(chart, 'Sun'));
  out.push(h3('චන්ද්‍ර') + planetSection(chart, 'Moon'));
  const yc = (chart.yogas || []).length;
  if (yc) out.push(p(`මෙම හඳහනේ යෝග ${yc}ක් හඳුනාගෙන ඇත — ඒවා "ඔබේ හඳහනේ යෝග" පරිච්ඡේදයේ විස්තර වේ.`));
  return out.join('\n');
};
function planetLagnaLine(chart) {
  const ll = SIGN_LORD[chart.lagna.signIndex];
  const llh = houseOf(chart, ll);
  return p(`ඔබේ ලග්නය <strong>${si(chart.lagna.signIndex)}</strong> (${chart.lagna.degreeFmt}). ${SIGN_TRAIT[chart.lagna.signIndex]}. ලග්නාධිපති ${PSI[ll]}` +
    (llh ? ` ${llh} වැනි භාවයේ (${HAREA[llh - 1]}) පිහිටා ඇති අතර, එම ක්ෂේත්‍රය ඔබේ ජීවිතයේ විශේෂ වැදගත්කමක් ගනී.` : ' පිහිටීම ගණනය කළ නොහැකි විය.'));
}

C['panchang'] = (chart) => {
  const pc = chart.panchang || {};
  const out = [p(`ඔබේ උපන් දිනයේ පඤ්චාංගය (පස් අංගය) ඔබේ ස්වභාවය පිළිබඳ සියුම් ඉඟි දෙයි.`)];
  if (pc.tithi) out.push(p(`<strong>තිථිය:</strong> ${pc.tithi.name || ''} (${pc.tithi.paksha === 'Krishna' ? 'කෘෂ්ණ පක්ෂ — අවරෝහණ සඳ' : 'ශුක්ල පක්ෂ — වර්ධන සඳ'}). තිථිය මනසේ ප්‍රවාහය හා ආරම්භක ශක්තිය පෙන්වයි.`));
  if (pc.vara) out.push(p(`<strong>වාරය:</strong> ${pc.vara.name || ''} — අධිපති ${PSI[pc.vara.lord] || pc.vara.lord || ''}. උපන් දිනයේ අධිපති ග්‍රහයා ඔබේ සතියේ රිද්මයට බලපායි.`));
  if (chart.moonNakshatra) {
    const m = chart.moonNakshatra.meta || {};
    out.push(p(`<strong>නක්ෂත්‍රය:</strong> ${nak(chart.moonNakshatra.name)} — දෙවියා ${m.deity || ''}, ගණය ${ganaSi(m.gana)}, යෝනිය ${m.yoni || ''}, නාඩිය ${m.nadi || ''}, වර්ණය ${m.varna || ''}. නක්ෂත්‍රය ඔබේ ගැඹුරු මනෝ ස්වභාවය හා සමාජ ගැළපීම පෙන්වයි.`));
  }
  if (pc.yoga) out.push(p(`<strong>යෝගය:</strong> ${pc.yoga.name || ''} — උපන් මොහොතේ සූර්ය-චන්ද්‍ර එකතුවෙන් සැකසෙන ශුභාශුභ ගුණය.`));
  if (pc.karana) out.push(p(`<strong>කරණය:</strong> ${pc.karana.name || ''} — තිථියේ අර්ධයක ක්‍රියාශීලී ගුණය.`));
  return out.join('\n');
};
function ganaSi(g) { return g === 'deva' ? 'දේව' : g === 'manushya' ? 'මනුෂ්‍ය' : g === 'rakshasa' ? 'රාක්ෂස' : (g || ''); }

C['atmakaraka'] = (chart) => {
  const ks = chart.karakas || [];
  const ak = ks[0];
  const out = [p(`ජෛමිනි ක්‍රමයේ දී, උපන් මොහොතේ වැඩිම අංශක ඇති ග්‍රහයා <strong>ආත්මකාරකය</strong> ලෙස හැඳින්වේ — එය ඔබේ ආත්මයේ ගැඹුරුම අරමුණ සංකේතවත් කරයි.`)];
  if (ak) out.push(p(`ඔබේ ආත්මකාරකය <strong>${PSI[ak.planet] || ak.planet}</strong> (${si(SIGN_IDX[ak.sign] ?? -1)} රාශියේ). එනම් ${KARAKA[ak.planet] || ''} යන කරුණු ඔබේ ආත්මික ගමනේ කේන්ද්‍රය වේ.`));
  if (ks.length > 1) {
    out.push(h3('අනෙකුත් කාරකයෝ'));
    out.push('<ul>' + ks.map(k => `<li><strong>${KARAKA_SI[k.title] || k.title}:</strong> ${PSI[k.planet] || k.planet}</li>`).join('') + '</ul>');
  }
  return out.join('\n');
};

C['lagna'] = (chart) => {
  const out = [planetLagnaLine(chart)];
  out.push(p(`${si(chart.lagna.signIndex)} ලග්නයෙන් උපන් අයෙකුට ${SIGN_TRAIT[chart.lagna.signIndex]} ඇත. මෙය ඔබේ ශාරීරික පෙනුම, මූලික පෞරුෂය හා ලෝකය හා ඔබ ගනුදෙනු කරන ආකාරය හැඩගස්වයි.`));
  const occ = chart.houses[0].planets;
  if (occ.length) {
    out.push(h3('ලග්නයේ ග්‍රහයෝ'));
    occ.forEach(n => out.push(planetSection(chart, n)));
  } else {
    out.push(p(`ඔබේ ලග්නයේ කිසිදු ග්‍රහයෙක් කෙළින්ම පිහිටා නැත; එබැවින් ලග්නාධිපතියාගේ පිහිටීම ඔබේ පෞරුෂයේ ප්‍රධාන දර්ශකය වේ.`));
  }
  return out.join('\n');
};

// the seven graha chapters share one rich generator
['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].forEach(nm => {
  const id = { Sun: 'sun', Moon: 'moon', Mars: 'mars', Mercury: 'mercury', Jupiter: 'jupiter', Venus: 'venus', Saturn: 'saturn' }[nm];
  C[id] = (chart) => planetSection(chart, nm);
});
C['rahuketu'] = (chart) => {
  return [h3('රාහු'), planetSection(chart, 'Rahu'), h3('කේතු'), planetSection(chart, 'Ketu'),
    p('රාහු-කේතු අක්ෂය ඔබේ පෙර කර්මයේ දිශාව (කේතු) හා මේ ජීවිතයේ වර්ධනය විය යුතු දිශාව (රාහු) පෙන්වයි.')].join('\n');
};

C['houses'] = (chart) => {
  const out = [p('ද්වාදශ භාවයන් ඔබේ ජීවිතයේ ක්ෂේත්‍ර දොළහ නියෝජනය කරයි. එක් එක් භාවයේ රාශිය, අධිපතියා හා පිහිටි ග්‍රහයන් අනුව එහි ඵල සැකසේ.')];
  chart.houses.forEach((hh, i) => {
    const occ = hh.planets;
    out.push(p(`<strong>${i + 1} වැනි භාවය — ${HAREA[i]}.</strong> රාශිය ${si(hh.signIndex)}, අධිපති ${PSI[SIGN_LORD[hh.signIndex]]}. ` +
      (occ.length ? `මෙහි පිහිටා ඇත්තේ ${occ.map(n => PSI[n] || n).join(', ')} — ${HFULL[i]} යන කරුණුවලට මෙම ග්‍රහයන් සෘජුවම බලපායි.` : `මෙහි ග්‍රහයෙක් නැත; අධිපති ${PSI[SIGN_LORD[hh.signIndex]]}ගේ පිහිටීම මෙම ක්ෂේත්‍රයේ ඵල තීරණය කරයි.`)));
  });
  return out.join('\n');
};

C['yogas'] = (chart) => {
  const ys = chart.yogas || [];
  if (!ys.length) return p('මෙම හඳහනේ සම්මත ප්‍රධාන යෝග හඳුනා නොගැනුණි. එහෙත් සෑම හඳහනකම ග්‍රහ සම්බන්ධතා තමන්ගේම සියුම් ඵල දෙයි.');
  const out = [p(`ඔබේ හඳහනේ සැලකිය යුතු යෝග ${ys.length}ක් හඳුනාගෙන ඇත. යෝග යනු ග්‍රහයන් කිහිපයක එක්වීමෙන් සැකසෙන විශේෂ ඵල සංයෝග ය.`)];
  ys.forEach(y => {
    const k = YOGA_KB[y.key];
    const pls = (y.planets || []).map(n => PSI[n] || n).join(', ');
    out.push(p(`<strong>${k ? k.si : y.key}${pls ? ' (' + pls + ')' : ''}:</strong> ${k ? k.d : 'ග්‍රහ සංයෝගයකි.'}`));
  });
  return out.join('\n');
};

C['doshas'] = (chart) => {
  const out = [p('දෝෂ යනු හඳහනේ සැලකිල්ලෙන් බැලිය යුතු ග්‍රහ පිහිටීම් ය — ශාප නොව, කළමනාකරණය කළ හැකි ප්‍රවණතා ලෙස දැකිය යුතුය.')];
  const md = chart.mangalDosha;
  out.push(h3('කුජ (මංගල) දෝෂය'));
  if (md?.present) {
    const tr = (md.triggers || []).map(t => `${t.from === 'Lagna' ? 'ලග්නයෙන්' : t.from === 'Moon' ? 'චන්ද්‍රයෙන්' : 'සිකුරුගෙන්'} ${t.house}`).join(', ');
    out.push(p(`කුජ දෝෂය මෙම හඳහනේ <strong>පවතී</strong> (${md.severity === 'manifest' ? 'ප්‍රකට' : 'මෘදු'}). කුජ ${md.marsSign ? si(SIGN_IDX[md.marsSign] ?? -1) + ' රාශියේ' : ''} පිහිටීමෙන් ${tr} වැනි ස්ථානවලින් මෙය හටගනී. ` +
      ((md.cancellations || []).length ? `එහෙත් භංග (cancellation) කරුණු ද ඇති බැවින් එහි බලය අඩු වේ.` : `විවාහ ගැළපීමේදී මෙය සැලකිල්ලට ගත යුතුය; සමාන දෝෂයක් සහිත සහකරුවෙකු සමඟ එය සමනය වේ.`)));
  } else {
    out.push(p('කුජ දෝෂයක් මෙම හඳහනේ නොපවතී.'));
  }
  const ks = (chart.yogas || []).find(y => y.key === 'kala_sarpa');
  out.push(h3('කාල සර්ප යෝගය'));
  out.push(p(ks ? `කාල සර්ප යෝගය මෙහි පවතී. ${YOGA_KB.kala_sarpa.d}` : 'කාල සර්ප යෝගයක් මෙම හඳහනේ නොපවතී.'));
  out.push(h3('සෙනසුරු බලපෑම්'));
  const s = chart.saturn || {};
  if (s.sadeSati?.active) out.push(p('වර්තමානයේ <strong>සාඩේ සාති</strong> අවධිය සක්‍රියයි — මෙය වගකීම්, විනය හා පරිණතභාවය උගන්වන වසර හතහමාරක කාලයකි. ඉවසීමෙන් මුහුණ දුන් විට පසුව ස්ථාවර ශක්තියක් ලැබේ.'));
  else if (s.shaniDhaiya?.active) out.push(p('වර්තමානයේ <strong>අෂ්ටම ශනි (ඬෙයියා)</strong> බලපෑම සක්‍රියයි — සෞඛ්‍යය හා වියදම් කෙරෙහි අවධානය යොමු කරන කාලයකි.'));
  else out.push(p('වර්තමානයේ සාඩේ සාති හෝ අෂ්ටම ශනි වැනි විශේෂ සෙනසුරු බලපෑමක් සක්‍රිය නැත.'));
  return out.join('\n');
};

C['strengths'] = (chart) => {
  const sb = chart.shadbala || {};
  const out = [p('ෂඩ්බල යනු එක් එක් ග්‍රහයාගේ සැබෑ ශක්තිය මැනීමේ ක්‍රමයකි — ස්ථාන, දිශා, කාල, චේෂ්ටා, නෛසර්ගික හා දෘෂ්ටි යන බල හයක එකතුවකි (රූප වලින්).')];
  const sbTotal = o => o == null ? null : (typeof o === 'number' ? o
    : ((o.sthana?.total || 0) + (o.dig || 0) + (o.kala?.total || 0) + (o.cheshta || 0) + (o.naisargika || 0) + (o.drik || 0)) || (o.total ?? o.rupas ?? null));
  const rows = Object.keys(sb).map(k => ({ k, v: sbTotal(sb[k]) })).filter(r => r.v != null);
  if (rows.length) {
    rows.sort((a, b) => b.v - a.v);
    const top = rows.slice(0, 2).map(r => PSI[r.k] || r.k);
    const low = rows.slice(-2).map(r => PSI[r.k] || r.k);
    out.push(p(`මෙම හඳහනේ වඩාත්ම ශක්තිමත් ග්‍රහයෝ <strong>${top.join(', ')}</strong> වන අතර, වඩාත් දුර්වල ග්‍රහයෝ <strong>${low.join(', ')}</strong> වේ. ශක්තිමත් ග්‍රහයන්ගේ කරුණු ස්වභාවිකවම පහසුවෙන් ඉටු වන අතර, දුර්වල ග්‍රහයන්ට අදාළ ක්ෂේත්‍ර සඳහා වැඩි උත්සාහයක් අවශ්‍ය වේ.`));
  } else {
    out.push(p('ෂඩ්බල විස්තර මෙම ගණනයේ ඇතුළත් නොවීය.'));
  }
  return out.join('\n');
};

C['ashtakavarga'] = (chart) => {
  const av = chart.ashtakavarga;
  const out = [p('අෂ්ටකවර්ග යනු එක් එක් භාවයේ සමුච්චිත ශුභ බින්දු මැනීමේ ක්‍රමයකි. සර්වාෂ්ටකවර්ග (SAV) බින්දු 30ට වැඩි භාව ශක්තිමත් ලෙස සැලකේ; මුළු එකතුව සැම විටම 337 වේ.')];
  if (av?.savByHouse) {
    const arr = av.savByHouse.map((v, i) => ({ h: i + 1, v }));
    const sorted = [...arr].sort((a, b) => b.v - a.v);
    const hi = sorted.slice(0, 2), lo = sorted.slice(-2);
    out.push(p(`වැඩිම බල ඇති භාව: ${hi.map(x => `${x.h} (${x.v})`).join(', ')} — ${hi.map(x => HAREA[x.h - 1]).join(', ')} යන ක්ෂේත්‍ර ඔබට පහසුවෙන් ඉටු වේ. අඩුම බල ඇති භාව: ${lo.map(x => `${x.h} (${x.v})`).join(', ')} — මේවාට වැඩි අවධානයක් අවශ්‍යයි.`));
  } else {
    out.push(p('අෂ්ටකවර්ග විස්තර මෙම ගණනයේ ඇතුළත් නොවීය.'));
  }
  return out.join('\n');
};

C['navamsa'] = (chart) => {
  const v = byName(chart, 'Venus'); const j = byName(chart, 'Jupiter');
  return [
    p('නවාංශක (D9) යනු රාශියක් කොටස් නවයකට බෙදීමෙන් සැකසෙන වර්ග කොටුවකි. එය විවාහ ජීවිතය, සහකරු හා හඳහනේ අභ්‍යන්තර සැබෑ ශක්තිය පෙන්වයි — D1 හි පොරොන්දුව D9 හි ඔප් වැටේ.'),
    p(`නවාංශක ලග්නය ${chart.navamsa?.lagna != null ? si(chart.navamsa.lagna) : '—'}. සිකුරු නවාංශකයේ ${v?.navamsaSign ? si(SIGN_IDX[v.navamsaSign] ?? -1) : '—'} රාශියේ, ගුරු ${j?.navamsaSign ? si(SIGN_IDX[j.navamsaSign] ?? -1) : '—'} රාශියේ පිහිටයි — මේවා විවාහ සුවය හා ආධ්‍යාත්මික වර්ධනය පිළිබඳ සියුම් ඉඟි දෙයි.`),
    p('ග්‍රහයෙක් රාශියේ දුර්වල වුවද නවාංශකයේ ස්වක්ෂේත්‍ර/උච්ච නම් (වර්ගෝත්තම), එහි සැබෑ ශක්තිය වැඩි ය.'),
  ].join('\n');
};

C['vargas'] = (chart, facts) => {
  const out = [p('ෂෝඩශවර්ග යනු එක් රාශියක් විවිධ ආකාරයෙන් බෙදීමෙන් සැකසෙන වර්ග කොටු දහසයකි. එක් එක් වර්ගය ජීවිතයේ වෙනම අංශයක් විශ්ලේෂණය කරයි.')];
  const VN = { D1: 'රාශි (ශරීරය)', D2: 'හෝරා (ධනය)', D3: 'ද්‍රේෂ්කාණ (සහෝදර)', D4: 'චතුර්ථාංශ (දේපළ)', D7: 'සප්තාංශ (දරුවන්)', D9: 'නවාංශ (විවාහය)', D10: 'දශාංශ (වෘත්තිය)', D12: 'ද්වාදශාංශ (මාපියන්)', D16: 'ෂෝඩශාංශ (වාහන/සැප)', D20: 'විංශාංශ (ආගම)', D24: 'චතුර්විංශාංශ (අධ්‍යාපනය)', D27: 'භාංශ (ශක්තිය)', D30: 'ත්‍රිංශාංශ (අරිෂ්ට)', D40: 'ඛවේදාංශ (මාතෘ පක්ෂ)', D45: 'අක්ෂවේදාංශ (පිතෘ පක්ෂ)', D60: 'ෂෂ්ඨ්‍යංශ (පෙර කර්ම)' };
  Object.keys(VN).forEach(k => {
    const v = facts && facts[k];
    const lg = v && (v.lagna != null ? (typeof v.lagna === 'number' ? si(v.lagna) : (v.lagna.sign ? si(SIGN_IDX[v.lagna.sign] ?? -1) : '')) : '');
    out.push(p(`<strong>${k} — ${VN[k]}:</strong> ${lg ? 'ලග්නය ' + lg + '. ' : ''}මෙම වර්ගය ${VN[k].replace(/^[^(]*\(/, '').replace(')', '')} පිළිබඳ සියුම් විග්‍රහයක් සපයයි.`));
  });
  return out.join('\n');
};

C['dasha-intro'] = (chart) => {
  const out = [p('විම්ශෝත්තරී දශාව යනු වසර 120ක චක්‍රයක් — එක් එක් ග්‍රහයාට අයත් මහා දශා කාල වකවානු හරහා ඔබේ ජීවිතය ගලා යයි. චන්ද්‍ර නක්ෂත්‍රය මත පදනම්ව ආරම්භක දශාව තීරණය වේ.')];
  out.push(h3('මහා දශා කාල රේඛාව'));
  out.push('<table class="report-table"><thead><tr><th>මහා දශාව</th><th>ආරම්භය</th><th>අවසානය</th><th>වසර</th></tr></thead><tbody>' +
    (chart.dasha || []).map(d => `<tr><td>${PSI[d.lord] || d.lord}</td><td>${d.start}</td><td>${d.end}</td><td>${d.years}</td></tr>`).join('') + '</tbody></table>');
  out.push(p('එක් එක් ග්‍රහයාගේ දශාව එම ග්‍රහයාගේ ස්වභාවය, ඔහු පිහිටි රාශිය හා භාවය අනුව තමන්ගේම වර්ණයක් ජීවිතයට ගෙන එයි.'));
  return out.join('\n');
};

C['dasha-walk'] = (chart) => {
  const out = [p('පහත එක් එක් මහා දශාව සහ එහි මූලික වර්ණය විස්තර වේ.')];
  (chart.dasha || []).forEach(d => {
    const pl = byName(chart, d.lord); const hn = pl ? houseOf(chart, d.lord) : null;
    out.push(h3(`${PSI[d.lord] || d.lord} මහා දශාව (${d.start} — ${d.end})`));
    out.push(p(`${DASHA_THEME[d.lord] || ''}. ` +
      (pl && hn ? `ඔබේ හඳහනේ ${PSI[d.lord]} ${si(pl.signIndex)} රාශියේ ${hn} වැනි භාවයේ (${HAREA[hn - 1]}) පිහිටා ඇති බැවින්, මෙම දශාව විශේෂයෙන් ${HAREA[hn - 1]} ක්ෂේත්‍රය වෙත ශක්තිය යොමු කරයි.` : '')));
  });
  return out.join('\n');
};

C['current'] = (chart) => {
  const now = Date.now();
  const md = (chart.dasha || []).find(d => Date.parse(d.start) <= now && Date.parse(d.end) > now);
  const out = [p('ඔබ දැනට ගමන් කරන දශා-අන්තර්දශා කාලය මෙහි දැක්වේ — මෙය ඔබේ වර්තමාන ජීවිත වකවානුවේ වර්ණය තීරණය කරයි.')];
  if (md) {
    const pl = byName(chart, md.lord); const hn = pl ? houseOf(chart, md.lord) : null;
    out.push(p(`වර්තමාන මහා දශාව: <strong>${PSI[md.lord]}</strong> (${md.start} — ${md.end}). ${DASHA_THEME[md.lord] || ''}.` +
      (hn ? ` මෙම ග්‍රහයා ඔබේ ${hn} වැනි භාවයේ පිහිටි බැවින්, ${HAREA[hn - 1]} ක්ෂේත්‍රය මේ කාලයේ ඉස්මතු වේ.` : '')));
  } else {
    out.push(p('වර්තමාන දශා තොරතුරු ගණනය කළ නොහැකි විය.'));
  }
  return out.join('\n');
};

C['transits'] = (chart) => {
  const s = chart.saturn || {};
  const out = [p('ගෝචර (transits) යනු ග්‍රහයන්ගේ වර්තමාන ආකාශ ගමනයි. මන්දගාමී ග්‍රහයන් — සෙනසුරු, ගුරු, රාහු/කේතු — බහුවාර්ෂික ප්‍රවණතා හැඩගස්වයි.')];
  out.push(p(`<strong>සෙනසුරු:</strong> දැනට චන්ද්‍රයාගෙන් ${s.houseFromMoon || '—'} වැනි භාවයේ ගමන් කරයි. ` +
    (s.sadeSati?.active ? 'සාඩේ සාති අවධිය සක්‍රියයි — විනය හා පරිණතභාවය උගන්වන කාලයකි.' : s.shaniDhaiya?.active ? 'අෂ්ටම ශනි බලපෑම සක්‍රියයි.' : 'විශේෂ සෙනසුරු පීඩාවක් දැනට නැත.')));
  out.push(p('ගුරුගේ ගෝචරය වර්ධනය හා අවස්ථා පෙන්වන අතර, රාහු-කේතු අක්ෂයේ ගමන දිශාගත වෙනස්කම් ගෙන එයි. මේවා දශා ඵල සමඟ එක්ව කියවිය යුතුය.'));
  return out.join('\n');
};

C['varshaphal'] = (chart) => {
  const v = chart.varshaphal;
  const out = [p('වර්ෂඵල (වර්ෂඵල/තාජික) යනු මේ වසරේ සූර්ය ආවර්තනය මත සැකසෙන වාර්ෂික හඳහනකි — එය මේ වසරේ විශේෂ වර්ණය පෙන්වයි.')];
  if (v) {
    out.push(p(`මේ වසරේ වර්ෂ ලග්නය ${v.lagna != null ? si(typeof v.lagna === 'number' ? v.lagna : (SIGN_IDX[v.lagnaSign || v.lagna?.sign] ?? -1)) : '—'}.` +
      (v.muntha != null ? ` මුන්ථා ${v.muntha} වැනි භාවයේ — එම ක්ෂේත්‍රය මේ වසරේ ඉස්මතු වේ.` : '') +
      (v.varshesha ? ` වර්ෂේශ (වසරේ අධිපති) ${PSI[v.varshesha] || v.varshesha}.` : '')));
  } else {
    out.push(p('වර්ෂඵල විස්තර මෙම ගණනයේ ඇතුළත් නොවීය. දශා-ගෝචර විග්‍රහය මේ වසරේ ප්‍රවණතා පිළිබඳ මඟ පෙන්වයි.'));
  }
  out.push(p('මතක තබා ගන්න: මේවා ජීවිතයේ සෘතු මිස නියත සිදුවීම් නොවේ.'));
  return out.join('\n');
};

// life-area chapters: house-lord + significator driven
function areaChapter(chart, { intro, houses, planets }) {
  const out = [p(intro)];
  (houses || []).forEach(hn => {
    const hh = chart.houses[hn - 1]; const lord = SIGN_LORD[hh.signIndex]; const lh = houseOf(chart, lord);
    out.push(p(`<strong>${hn} වැනි භාවය (${HAREA[hn - 1]}):</strong> රාශිය ${si(hh.signIndex)}, අධිපති ${PSI[lord]}` +
      (lh ? ` ${lh} වැනි භාවයේ පිහිටයි` : '') +
      (hh.planets.length ? `; මෙහි ${hh.planets.map(n => PSI[n] || n).join(', ')} පිහිටා ඇත` : '') + '.'));
  });
  (planets || []).forEach(nm => {
    const pl = byName(chart, nm); if (!pl) return; const hn = houseOf(chart, nm);
    out.push(p(`<strong>${PSI[nm]}</strong> (${KARAKA[nm]}) ${si(pl.signIndex)} රාශියේ${hn ? ' ' + hn + ' වැනි භාවයේ' : ''} — ${dignityOf(nm, pl.signIndex).q}.`));
  });
  return out.join('\n');
}
C['career'] = (chart) => areaChapter(chart, { intro: 'රැකියාව හා වෘත්තීය මාර්ගය 10 වැනි භාවය, එහි අධිපතියා හා කර්ම කාරක ග්‍රහයන් (රවි, සෙනසුරු, බුධ) අනුව විග්‍රහ වේ.', houses: [10, 11], planets: ['Saturn', 'Sun', 'Mercury'] });
C['wealth'] = (chart) => {
  const dy = (chart.yogas || []).filter(y => y.key === 'dhana_yoga' || y.key === 'raj_yoga');
  return areaChapter(chart, { intro: 'ධනය හා ආදායම 2 වැනි (ධන) හා 11 වැනි (ලාභ) භාව, ඒවායේ අධිපතීන් හා ගුරු/සිකුරු අනුව සැකසේ.' + (dy.length ? ` ඔබේ හඳහනේ ධන/රාජ යෝග ${dy.length}ක් ඇත — ආදායම් මාර්ග සඳහා හිතකරයි.` : ''), houses: [2, 11], planets: ['Jupiter', 'Venus'] });
};
C['marriage'] = (chart) => {
  const out = [areaChapter(chart, { intro: 'විවාහය හා බන්ධුතා 7 වැනි භාවය, එහි අධිපතියා, සිකුරු (දාරා කාරක) හා නවාංශකය අනුව විග්‍රහ වේ.', houses: [7], planets: ['Venus', 'Jupiter'] })];
  if (chart.mangalDosha?.present) out.push(p('කුජ දෝෂයක් ඇති බැවින්, ගැළපීමේදී එය සැලකිල්ලට ගත යුතුය — සමාන දෝෂයක් සහිත සහකරුවෙකු සමඟ එය සමනය වේ.'));
  const m = chart.moonNakshatra?.meta || {};
  if (m.gana || m.nadi) out.push(p(`චන්ද්‍ර නක්ෂත්‍රයේ ගණය ${ganaSi(m.gana)}, නාඩිය ${m.nadi || ''}, යෝනිය ${m.yoni || ''} — මේවා පොරොන්දම් ගැළපීමේදී වැදගත් වේ.`));
  return out.join('\n');
};
C['children-family'] = (chart) => areaChapter(chart, { intro: 'දරුවන් හා පුත්‍රසන්තති 5 වැනි භාවය, ගුරු (පුත්‍ර කාරක) හා සප්තාංශ (D7) අනුව බැලේ.', houses: [5], planets: ['Jupiter'] });
C['parents'] = (chart) => areaChapter(chart, { intro: 'මව 4 වැනි භාවය හා චන්ද්‍රයා අනුව ද, පියා 9 වැනි භාවය හා රවි අනුව ද විග්‍රහ වේ.', houses: [4, 9], planets: ['Moon', 'Sun'] });
C['health'] = (chart) => areaChapter(chart, { intro: 'සෞඛ්‍යය ලග්නය, 6 වැනි (රෝග) හා 8 වැනි භාව, චන්ද්‍ර-රවි-කුජ-සෙනසුරු බල අනුව සැකසේ. මෙය වෛද්‍ය උපදෙස් වෙනුවට නොව, පොදු ප්‍රවණතා ලෙස ගත යුතුය.', houses: [1, 6, 8], planets: ['Moon', 'Sun', 'Mars'] });
C['property'] = (chart) => areaChapter(chart, { intro: 'දේපළ, වාහන හා ස්ථාවර සම්පත් 4 වැනි භාවය, කුජ-සිකුරු-සෙනසුරු හා චතුර්ථාංශ (D4) අනුව බැලේ.', houses: [4], planets: ['Mars', 'Venus', 'Saturn'] });
C['education'] = (chart) => areaChapter(chart, { intro: 'අධ්‍යාපනය 4, 5 හා 9 වැනි භාව, බුධ (බුද්ධිය) හා ගුරු (ඉහළ අධ්‍යාපනය) අනුව සැකසේ.', houses: [4, 5, 9], planets: ['Mercury', 'Jupiter'] });
C['travel'] = (chart) => areaChapter(chart, { intro: 'ගමන් — කෙටි ගමන් 3 වැනි භාවය, විදේශ/දිගු ගමන් 9 හා 12 වැනි භාව, රාහු හා චන්ද්‍රයා අනුව බැලේ.', houses: [3, 9, 12], planets: ['Rahu', 'Moon'] });
C['spirituality'] = (chart) => areaChapter(chart, { intro: 'ආධ්‍යාත්මිකත්වය 9 (ධර්ම) හා 12 (මෝක්ෂ) භාව, ගුරු, කේතු හා ආත්මකාරකය අනුව සැකසේ.', houses: [9, 12], planets: ['Jupiter', 'Ketu'] });

C['remedies'] = (chart, facts) => {
  const recs = (facts && facts.remedyRecommendations) || [];
  const out = [p('ප්‍රතිකර්ම යනු දුර්වල හෝ පීඩිත ග්‍රහයන්ගේ ඵල සමනය කරගැනීමට යෝජිත සම්ප්‍රදායික ක්‍රම ය. මේවා බලකිරීමක් නොව, විශ්වාසය හා පහසුව අනුව තෝරාගත හැකි මඟ පෙන්වීම් ය.')];
  if (!recs.length) { out.push(p('මෙම හඳහන සඳහා විශේෂ ප්‍රතිකර්ම යෝජනා ගණනය නොවීය.')); return out.join('\n'); }
  out.push(h3('ආරක්ෂක ග්‍රහයෝ'));
  out.push(p('පහත ග්‍රහයන් — ලග්නාධිපති, ආත්මකාරක, වර්තමාන දශාධිපති හා දුර්වල ග්‍රහයන් — කෙරෙහි අවධානය යොමු කිරීම යෝග්‍ය වේ: ' + recs.map(r => PSI[r.planet] || r.planet).join(', ') + '.'));
  out.push(h3('රත්න'));
  out.push('<ul>' + recs.filter(r => r.gemstone).map(r => `<li><strong>${PSI[r.planet]}:</strong> ${r.gemstone.stone} — ${r.gemstone.metal} ${r.gemstone.finger} ඇඟිල්ලේ, ${r.gemstone.day} දින පැළඳීම යෝග්‍ය.</li>`).join('') + '</ul>');
  out.push(h3('රුද්‍රාක්ෂ'));
  out.push('<ul>' + recs.filter(r => r.rudraksha).map(r => `<li><strong>${PSI[r.planet]}:</strong> ${(r.rudraksha.mukhi || []).join('/')}-මුඛී රුද්‍රාක්ෂ.</li>`).join('') + '</ul>');
  out.push(h3('මන්ත්‍ර හා දාන'));
  out.push(p('එක් එක් ග්‍රහයාට අදාළ බීජ මන්ත්‍ර නිතිපතා ජප කිරීම ද, ග්‍රහයාට අදාළ වර්ණ/දාන/උපවාස දිනවල යෙදීම ද සම්ප්‍රදායානුකූලව යෝජනා වේ. දුර්වල ග්‍රහයන්ට අදාළ දාන විශේෂයෙන් යෝග්‍ය ය.'));
  out.push(p('<strong>අවසන් වදන:</strong> හඳහන ඔබේ ජීවිතය නියම කරන්නක් නොව, ඔබේ ශක්තීන් හා අභියෝග තේරුම් ගෙන, නැණවත් තේරීම් කරගැනීමට මඟ පෙන්වන මෙවලමකි. උත්සාහය, යහපත් ක්‍රියා හා ධර්මිෂ්ඨ ජීවිතය සැම විටම ග්‍රහ ඵලට වඩා බලවත් ය.'));
  return out.join('\n');
};

// ── variant reports: brief / career / marriage / annual / porondam ──────
// Many variant chapters map to an existing composer; the rest get bespoke ones.
const ALIAS = {
  'natal-glance': 'glance', 'lagna-mini': 'lagna', 'yogas-brief': 'yogas',
  'dasha-brief': 'dasha-intro', 'education-brief': 'education', 'occupation-brief': 'career',
  'marriage-brief': 'marriage', 'health-brief': 'health', 'family-brief': 'parents',
  'remedies-brief': 'remedies', 'career-remedies': 'remedies', 'marriage-remedies': 'remedies',
  'annual-remedies': 'remedies', 'shadbala-career': 'strengths', 'dasha-career': 'dasha-walk',
  'transits-career': 'transits', 'transits-marriage': 'transits', 'transits-annual': 'transits',
  'navamsa-deep': 'navamsa', 'mangal-dosha': 'doshas', 'compatibility-factors': 'marriage',
  'annual-dasha-windows': 'current', 'dhana-yogas': 'wealth', 'positions': 'glance',
};

// deep single-house chapter (10th for career, 7th for marriage, …)
function houseDeep(chart, hn, intro, karakas) {
  const hh = chart.houses[hn - 1]; const lord = SIGN_LORD[hh.signIndex]; const lh = houseOf(chart, lord); const lp = byName(chart, lord);
  const out = [p(intro)];
  out.push(p(`<strong>${hn} වැනි භාවය (${HFULL[hn - 1]}):</strong> රාශිය ${si(hh.signIndex)}, අධිපති ${PSI[lord]}` +
    (lh ? ` ${lh} වැනි භාවයේ (${HAREA[lh - 1]})${lp ? ' ' + si(lp.signIndex) + ' රාශියේ' : ''} පිහිටයි — එම ක්ෂේත්‍රයේ කරුණු මෙයට බැඳේ` : '') + '.'));
  out.push(p(hh.planets.length
    ? `මෙම භාවයේ පිහිටා ඇත්තේ ${hh.planets.map(n => PSI[n] || n).join(', ')} — මෙම ග්‍රහයන් සෘජුවම ${HAREA[hn - 1]} ක්ෂේත්‍රය හැඩගස්වයි.`
    : `මෙම භාවයේ ග්‍රහයෙක් නැත; අධිපති ${PSI[lord]}ගේ පිහිටීම මෙහි ඵල තීරණය කරයි.`));
  (karakas || []).forEach(nm => { const pp = byName(chart, nm); if (!pp) return; const ph = houseOf(chart, nm); out.push(p(`කාරක <strong>${PSI[nm]}</strong> (${KARAKA[nm]}) ${si(pp.signIndex)} රාශියේ${ph ? ' ' + ph + ' වැනි භාවයේ' : ''} — ${dignityOf(nm, pp.signIndex).q}.`)); });
  return out.join('\n');
}

const PLANET_FIELDS = {
  Sun: 'රජයේ සේවය, පරිපාලනය, නායකත්ව තනතුරු, වෛද්‍ය', Moon: 'මහජන සේවය, ආහාර/දියර, සත්කාර, මනෝවිද්‍යාව, සංචාරක',
  Mars: 'ඉංජිනේරු, හමුදා/පොලිස්, ක්‍රීඩා, ශල්‍ය, ලෝහ/දේපළ', Mercury: 'ව්‍යාපාර, ගණකාධිකරණ, ලේඛන/මාධ්‍ය, අධ්‍යාපනය, තොරතුරු තාක්ෂණය',
  Jupiter: 'අධ්‍යාපනය, නීතිය, උපදේශන, මූල්‍ය, ආගමික/දාර්ශනික', Venus: 'කලා, විනෝදාස්වාද, රූපලාවණ්‍ය, සැලසුම්, සංගීත/නැටුම්',
  Saturn: 'කම්කරු/කර්මාන්ත, ඉදිකිරීම්, පතල්/තෙල්, දිගුකාලීන සේවය, කෘෂිකර්ම', Rahu: 'තාක්ෂණය, විදේශ රැකියා, ගුවන්/ආගමන, නවෝත්පාදන', Ketu: 'පර්යේෂණ, ආධ්‍යාත්මික, වෛද්‍ය/ඖෂධ, විශේෂඥ',
};

C['personality'] = (chart) => [h3('ලග්නය'), planetLagnaLine(chart), h3('චන්ද්‍ර — මනස'), planetSection(chart, 'Moon'), h3('රවි — ආත්මය'), planetSection(chart, 'Sun')].join('\n');
C['exec-summary-career'] = (chart) => {
  const tl = SIGN_LORD[chart.houses[9].signIndex]; const am = (chart.karakas || []).find(k => k.title === 'Amatyakaraka');
  return [p(`ඔබේ වෘත්තීය මාර්ගය මූලික වශයෙන් දශම භාවය (${si(chart.houses[9].signIndex)}, අධිපති ${PSI[tl]}) හා කර්ම කාරක ග්‍රහයන් මත රඳා පවතී.`),
    am ? p(`ජෛමිනි අමාත්‍යකාරකය <strong>${PSI[am.planet] || am.planet}</strong> — ${KARAKA[am.planet] || ''} — ඔබට ස්වභාවිකවම ගැළපෙන මාර්ගය පෙන්වයි.`) : ''].filter(Boolean).join('\n');
};
C['tenth-house-deep'] = (chart) => houseDeep(chart, 10, 'වෘත්තිය, තනතුර හා සමාජ කීර්තිය දශම භාවය මත රඳා පවතී.', ['Sun', 'Saturn', 'Mercury']);
C['d10-deep'] = (chart, facts) => {
  const d = (facts && facts.d10) || {};
  const dl = d.lagna != null ? si(typeof d.lagna === 'number' ? d.lagna : (SIGN_IDX[d.lagna.sign] ?? -1)) : '—';
  return [p('දශාංශ (D10) යනු වෘත්තිය, තනතුර හා සමාජ කීර්තිය විශේෂයෙන් විග්‍රහ කරන වර්ග කොටුවයි.'),
    p(`D10 ලග්නය ${dl}. D10 දශම භාවය (වෘත්තිය) ${(facts && facts.d10TenthSign) ? si(SIGN_IDX[facts.d10TenthSign] ?? -1) : '—'}, එහි අධිපති ${(facts && PSI[facts.d10TenthLord]) || (facts && facts.d10TenthLord) || '—'} — මෙය ඔබේ වෘත්තීය ස්වභාවය ගැඹුරින් පෙන්වයි.`)].join('\n');
};
C['amatya-and-karakas'] = (chart) => {
  const am = (chart.karakas || []).find(k => k.title === 'Amatyakaraka');
  const out = [p('අමාත්‍යකාරක (AmK) යනු ජෛමිනි ක්‍රමයේ වෘත්තිය හා මාර්ගය පෙන්වන, ආත්මකාරකයාට මඟ පෙන්වන "මැති ඇමති" ග්‍රහයාය.')];
  if (am) out.push(p(`ඔබේ අමාත්‍යකාරකය <strong>${PSI[am.planet] || am.planet}</strong> — ${KARAKA[am.planet] || ''}.`));
  out.push('<ul>' + (chart.karakas || []).map(k => `<li><strong>${KARAKA_SI[k.title] || k.title}:</strong> ${PSI[k.planet] || k.planet}</li>`).join('') + '</ul>');
  return out.join('\n');
};
C['suitable-fields'] = (chart, facts) => {
  const tl = SIGN_LORD[chart.houses[9].signIndex]; const am = (facts && facts.amatyakaraka && facts.amatyakaraka.planet) || ((chart.karakas || []).find(k => k.title === 'Amatyakaraka') || {}).planet; const d10l = facts && facts.d10TenthLord;
  const out = [p('ඔබට ගැළපෙන රැකියා ක්ෂේත්‍ර දශම භාවාධිපතියා, අමාත්‍යකාරකය හා දශාංශ (D10) අනුව යෝජනා වේ.')];
  const seen = new Set();
  [['දශම භාවාධිපති', tl], ['අමාත්‍යකාරක', am], ['D10 දශමාධිපති', d10l]].forEach(([lbl, pn]) => { if (pn && PLANET_FIELDS[pn] && !seen.has(pn)) { seen.add(pn); out.push(p(`<strong>${lbl} ${PSI[pn]}:</strong> ${PLANET_FIELDS[pn]}.`)); } });
  return out.join('\n');
};
C['exec-summary-marriage'] = (chart) => {
  const sl = SIGN_LORD[chart.houses[6].signIndex]; const dk = (chart.karakas || []).find(k => k.title === 'Darakaraka');
  return [p(`විවාහ ජීවිතය මූලික වශයෙන් සප්තම භාවය (${si(chart.houses[6].signIndex)}, අධිපති ${PSI[sl]}), සිකුරු (දාරා කාරක) හා නවාංශකය මත රඳා පවතී.`),
    dk ? p(`ජෛමිනි දාරාකාරකය <strong>${PSI[dk.planet] || dk.planet}</strong> — සහකරුගේ ස්වභාවය පිළිබඳ සියුම් ඉඟි දෙයි.`) : '',
    chart.mangalDosha?.present ? p('කුජ දෝෂයක් ඇති බැවින් ගැළපීමේදී එය සැලකිල්ලට ගත යුතුය.') : ''].filter(Boolean).join('\n');
};
C['seventh-house-deep'] = (chart) => houseDeep(chart, 7, 'විවාහය, සහකරු හා හවුල් සප්තම භාවය මත රඳා පවතී.', ['Venus', 'Jupiter']);
C['venus-jupiter'] = (chart) => [h3('සිකුරු — සහකරු කාරක'), planetSection(chart, 'Venus'), h3('ගුරු — ආශීර්වාද කාරක'), planetSection(chart, 'Jupiter')].join('\n');
C['darakaraka'] = (chart) => {
  const dk = (chart.karakas || []).find(k => k.title === 'Darakaraka');
  const out = [p('දාරාකාරක (DK) යනු ජෛමිනි ක්‍රමයේ සහකරු පෙන්වන, අඩුම අංශක ඇති ග්‍රහයාය — සහකරුගේ ස්වභාවය පිළිබඳ ඉඟි දෙයි.')];
  if (dk) { const dp = byName(chart, dk.planet); out.push(p(`ඔබේ දාරාකාරකය <strong>${PSI[dk.planet] || dk.planet}</strong>${dp ? ' (' + si(dp.signIndex) + ' රාශියේ)' : ''} — ${KARAKA[dk.planet] || ''} යන ගුණ ඔබේ සහකරුගේ ස්වභාවයට සම්බන්ධ විය හැක.`)); }
  else out.push(p('දාරාකාරක තොරතුරු ගණනය නොවීය.'));
  return out.join('\n');
};
C['spouse-portrait'] = (chart) => {
  const sl = SIGN_LORD[chart.houses[6].signIndex]; const slp = byName(chart, sl); const v = byName(chart, 'Venus');
  return [p('පහත විග්‍රහය සප්තමාධිපතියා, සිකුරු හා නවාංශකය අනුව ඔබට ගැළපෙන සහකරුගේ පොදු ස්වභාවය යෝජනා කරයි. මෙය නියමයක් නොව ප්‍රවණතාවකි.'),
    slp ? p(`සප්තමාධිපති ${PSI[sl]} ${si(slp.signIndex)} රාශියේ පිහිටීම අනුව, සහකරු ${SIGN_TRAIT[slp.signIndex]} ඇති අයෙකු විය හැක.`) : '',
    v ? p(`සිකුරු ${si(v.signIndex)} රාශියේ පිහිටීම, සහකරුගේ රුචිකත්වයන් හා ආකර්ෂණය පිළිබඳ ඉඟි දෙයි.`) : ''].filter(Boolean).join('\n');
};
C['marriage-timing'] = (chart) => {
  const now = Date.now(); const md = (chart.dasha || []).find(d => Date.parse(d.start) <= now && Date.parse(d.end) > now);
  const fav = ['Venus', 'Jupiter', 'Rahu', SIGN_LORD[chart.houses[6].signIndex]];
  const out = [p('විවාහයට හිතකර කාල වකවානු සාමාන්‍යයෙන් සිකුරු, ගුරු, සප්තමාධිපති (හා රාහු) යන ග්‍රහයන්ගේ දශා/අන්තර්දශා වේ.')];
  if (md) out.push(p(`වර්තමාන මහා දශාව ${PSI[md.lord]}${fav.includes(md.lord) ? ' — මෙය විවාහයට හිතකර වකවානුවක් විය හැක' : ''}.`));
  const upc = (chart.dasha || []).filter(d => Date.parse(d.start) > now).slice(0, 2);
  if (upc.length) out.push(p('ඉදිරි මහා දශා: ' + upc.map(d => `${PSI[d.lord]} (${d.start})${fav.includes(d.lord) ? ' ✓' : ''}`).join(', ') + '. ✓ ලකුණු කළ ඒවා විවාහයට වඩාත් හිතකරයි.'));
  return out.join('\n');
};
C['exec-summary-annual'] = (chart) => {
  const now = Date.now(); const md = (chart.dasha || []).find(d => Date.parse(d.start) <= now && Date.parse(d.end) > now);
  return [p(`මෙය ඔබේ ඉදිරි වසර සඳහා වන වාර්ෂික දැක්මයි. එය ඔබේ මූලික හඳහන (ලග්නය ${si(chart.lagna.signIndex)}), වර්තමාන දශාව හා මේ වසරේ ග්‍රහ චාරය මත පදනම් වේ.`),
    md ? p(`වර්තමාන මහා දශාව ${PSI[md.lord]} (${DASHA_THEME[md.lord] || ''}) මේ වසරේ පොදු වර්ණය සකසයි.`) : '',
    chart.saturn?.sadeSati?.active ? p('සාඩේ සාති අවධිය සක්‍රිය බැවින්, මේ වසර විනය හා පරිණතභාවය උගන්වයි.') : ''].filter(Boolean).join('\n');
};
C['annual-life-areas'] = (chart) => areaChapter(chart, { intro: 'මේ වසරේ ප්‍රධාන ජීවිත ක්ෂේත්‍ර — රැකියාව (10), ධනය (2,11), විවාහය (7) හා සෞඛ්‍යය (1,6) — දශා-ගෝචර බලපෑම් අනුව සංක්ෂිප්තව බැලේ.', houses: [10, 2, 7, 6], planets: [] });

// ── porondam (couple) composers ─────────────────────────────────────
function kutaLine(k) {
  const band = k.score >= k.max * 0.66 ? 'හොඳ ගැළපීමක්' : k.score >= k.max * 0.33 ? 'මධ්‍යස්ථ ගැළපීමක්' : (k.score === 0 ? 'මෙම අංගයේ ගැළපීම අඩුයි — සම්ප්‍රදායේ සමනය කරුණු ඇත' : 'අඩු ගැළපීමක්');
  return p(`<strong>${k.label || k.key} (${k.score}/${k.max}):</strong> ${k.theme || ''} — ${band}.`);
}
C['por-summary'] = (chart, facts) => {
  const m = facts.match || {}; const ks = facts.kutas || [];
  const strong = ks.filter(k => k.score >= k.max * 0.66).map(k => k.label).slice(0, 3);
  const weak = ks.filter(k => k.score <= k.max * 0.33).map(k => k.label).slice(0, 2);
  const out = [p(`<strong>${facts.personA}</strong> සහ <strong>${facts.personB}</strong> අතර අෂ්ට කූට ගැළපීම <strong>${m.total}/${m.max || 36} (${m.pct}%)</strong> — ${m.verdict || ''}.`)];
  if (strong.length) out.push(p(`වඩාත්ම ශක්තිමත් අංග: ${strong.join(', ')} — මේ ක්ෂේත්‍රවල දෙදෙනා ස්වභාවිකවම ගැළපේ.`));
  if (weak.length) out.push(p(`අවධානය යොමු කළ යුතු අංග: ${weak.join(', ')} — මේවා සවිඥානික උත්සාහයෙන් සමනය කරගත හැක.`));
  const mc = [];
  if (facts.mangalA?.present) mc.push(facts.personA);
  if (facts.mangalB?.present) mc.push(facts.personB);
  out.push(p(mc.length ? `කුජ දෝෂය ${mc.join(' සහ ')} සතුව ඇත — දෙදෙනාම සතුව ඇත්නම් එය බොහෝදුරට සමනය වේ.` : 'දෙදෙනාටම කුජ දෝෂයක් නැත.'));
  return out.join('\n');
};
C['por-charts'] = (chart, facts) => {
  const side = (lbl, d) => d ? [h3(lbl), p(`ලග්නය ${si(SIGN_IDX[d.lagna] ?? -1)} · චන්ද්‍ර ${d.moon ? si(SIGN_IDX[d.moon.sign] ?? -1) : '—'} රාශියේ ${nak(d.moonNakshatra?.name)} නක්ෂත්‍රයේ · රවි ${d.sun ? si(SIGN_IDX[d.sun.sign] ?? -1) : '—'} රාශියේ.`)].join('\n') : '';
  return [p('පොරොන්දම් විග්‍රහයේ හදවත දෙදෙනාගේ චන්ද්‍ර පිහිටීම් ය. පහත දෙදෙනාගේ මූලික පිහිටීම් දැක්වේ (චිත්‍ර ඉහත).'),
    side(facts.personA, facts.a), side(facts.personB, facts.b),
    p('මෙම චන්ද්‍ර රාශි හා නක්ෂත්‍ර මත සමස්ත පොරොන්දම් ලකුණු ගණනය වේ.')].join('\n');
};
C['por-ashtakuta'] = (chart, facts) => {
  const m = facts.match || {};
  const out = [p(`අෂ්ට කූට ක්‍රමයේ අංග අටක් මත ${facts.personA} සහ ${facts.personB} අතර ගැළපීම ලකුණු 36කින් මනිනු ලැබේ.`),
    p(`<strong>මුළු ලකුණු: ${m.total}/${m.max || 36} (${m.pct}%) — ${m.verdict || ''}.</strong>`)];
  (facts.kutas || []).forEach(k => out.push(kutaLine(k)));
  return out.join('\n');
};
C['por-nakshatra-kutas'] = (chart, facts) => [p('නක්ෂත්‍ර පදනම් කූට හතර — යෝනි (ශාරීරික ගැළපීම), ගණ (ස්වභාවය), නාඩි (සෞඛ්‍යය හා දරු සම්පත), තාරා (සෞභාග්‍යය) — දෙදෙනාගේ උපන් නැකත් මත සැකසේ.'),
  kutaLine(facts.yoni || {}), kutaLine(facts.gana || {}), kutaLine(facts.nadi || {}), kutaLine(facts.tara || {}),
  (facts.nadi && facts.nadi.score === 0) ? p('නාඩි ලකුණු 0ක් වුවද, සම්ප්‍රදායානුකූල සමනය කරුණු ඇති අතර, එක් අංගයක් පමණක් විවාහය තීරණය නොකරයි.') : ''].filter(Boolean).join('\n');
C['por-rashi-kutas'] = (chart, facts) => [p('රාශි පදනම් කූට හතර — වර්ණ (මානසික පරිණතභාවය), වශ්‍ය (ආකර්ෂණය), ග්‍රහ මෛත්‍රී (මනෝමය මිත්‍රත්වය), භකූට (චිත්තවේගීය බැඳීම) — දෙදෙනාගේ චන්ද්‍ර රාශිය මත සැකසේ.'),
  kutaLine(facts.varna || {}), kutaLine(facts.vashya || {}), kutaLine(facts.maitri || {}), kutaLine(facts.bhakoot || {}),
  (facts.bhakoot && facts.bhakoot.score === 0) ? p('භකූට ලකුණු 0ක් වුවද, ශක්තිමත් ග්‍රහ මෛත්‍රී වැනි අංග මෙය මෘදු කරයි.') : ''].filter(Boolean).join('\n');
C['por-mangal'] = (chart, facts) => {
  const one = (nm, md) => p(`<strong>${nm}:</strong> ` + (md?.present ? `කුජ දෝෂය ${md.severity === 'manifest' ? 'ප්‍රකටව ' : ''}පවතී.` : 'කුජ දෝෂයක් නැත.'));
  const out = [p('කුජ (මංගල) දෝෂය විවාහ ගැළපීමේදී වැදගත් සාධකයකි.'), one(facts.personA, facts.mangalA), one(facts.personB, facts.mangalB)];
  out.push(p((facts.mangalA?.present && facts.mangalB?.present) ? 'දෙදෙනාම කුජ දෝෂය දරන බැවින් එය බොහෝදුරට අන්‍යෝන්‍යව සමනය වේ.'
    : (facts.mangalA?.present || facts.mangalB?.present) ? 'එක් අයෙකුට පමණක් දෝෂය ඇත — සම්ප්‍රදායේ විවිධ සමනය (cancellation) කරුණු ඇති අතර, මෙය බියවීමට හේතුවක් නොවේ.'
      : 'දෙදෙනාටම කුජ දෝෂයක් නැති බැවින් මේ අතින් සැලකිල්ලක් අවශ්‍ය නැත.'));
  return out.join('\n');
};
C['por-navamsa'] = (chart, facts) => {
  const side = (lbl, d) => d ? p(`<strong>${lbl}:</strong> නවාංශක ලග්නය ${d.navamsaLagna != null ? si(typeof d.navamsaLagna === 'number' ? d.navamsaLagna : (SIGN_IDX[d.navamsaLagna.sign] ?? -1)) : '—'}; සිකුරු ${d.venusInNav ? si(SIGN_IDX[d.venusInNav] ?? -1) : '—'}, ගුරු ${d.jupiterInNav ? si(SIGN_IDX[d.jupiterInNav] ?? -1) : '—'} රාශිවල.`) : '';
  return [p('නවාංශක (D9) යනු විවාහ චක්‍රයයි. දෙදෙනාගේ D9 චක්‍ර එකිනෙකට ගැළපෙන දිශාවකට යොමු වී ඇත්දැයි බැලීම වැදගත් ය.'),
    side(facts.personA, facts.a), side(facts.personB, facts.b)].join('\n');
};
C['por-synthesis'] = (chart, facts) => {
  const out = [p('සමස්ත විග්‍රහය එක්තැන් කරමු.')];
  if ((facts.strongAreas || []).length) out.push(p(`<strong>ස්වභාවික ශක්තීන්:</strong> ${facts.strongAreas.join(', ')} — මේ ක්ෂේත්‍රවල ගැළපීම පහසුවෙන් ලැබේ.`));
  if ((facts.weakAreas || []).length) out.push(p(`<strong>අවධානය යොමු කළ යුතු තැන්:</strong> ${facts.weakAreas.join(', ')} — මේවා සවිඥානික උත්සාහයෙන් හා සන්නිවේදනයෙන් ශක්තිමත් කරගත හැක.`));
  out.push(p('පොරොන්දම් යනු මඟ පෙන්වීමකි; අවසානයේ දෙදෙනාගේ පරිණතභාවය, ඉවසීම හා කැපවීම සැම ලකුණකටම වඩා බලවත් ය.'));
  return out.join('\n');
};
C['por-timing'] = (chart, facts) => {
  const fav = ['Venus', 'Jupiter', 'Rahu'];
  const side = (lbl, d) => { if (!d) return ''; const cur = d.current?.maha?.lord; const sl = d.seventhLord; const f = fav.concat([sl]); return p(`<strong>${lbl}:</strong> වර්තමාන දශාව ${cur ? PSI[cur] || cur : '—'}${cur && f.includes(cur) ? ' — විවාහයට හිතකරයි' : ''}. සප්තමාධිපති ${PSI[sl] || sl || '—'}.`); };
  return [p('විවාහයට හිතකර කාල සාමාන්‍යයෙන් සිකුරු, ගුරු හා සප්තමාධිපතිගේ දශා වේ. දෙදෙනාගේ කාල රේඛා හිතකරව එක්වන විට විවාහයට සුබ ය.'),
    side(facts.personA, facts.a), side(facts.personB, facts.b)].join('\n');
};
C['por-guidance'] = (chart, facts) => {
  const out = [p('යුවළට ප්‍රායෝගික මඟ පෙන්වීම්:'),
    p('ඔබලාට එක්ව ගොඩනැගිය හැකි ශක්තීන් මත අවධානය යොමු කරන්න; අඩුපාඩු ඇති තැන්වල ඉවසීමෙන් හා විවෘත සන්නිවේදනයෙන් කටයුතු කරන්න.')];
  if (facts.nadiDosha || facts.bhakootDosha || facts.mangalEither) out.push(p('නාඩි/භකූට හෝ කුජ දෝෂයක් ඇති අවස්ථාවල, සම්ප්‍රදායානුකූලව සමනය/පරිහාර කරුණු විස්තර ඇත — ඒ පිළිබඳ පළපුරුදු ජ්‍යෝතිර්වේදියෙකුගෙන් විමසීම නුවණට හුරුය. අවසන් තීරණය දෙදෙනා හා පවුල් අතේ ය.'));
  return out.join('\n');
};

// generic fallback — readable facts dump so no chapter renders blank.
function genericChapter(chart, chapter, facts) {
  const note = facts && facts.note;
  const out = [p(`මෙම පරිච්ඡේදය ${chapter.title} පිළිබඳ ය.`)];
  if (note) out.push(p(esc(String(note).split('—')[0]).slice(0, 200)));
  return out.join('\n');
}

// ── public entry — mirrors writeChapter's body output ────────────────
function composeChapter(chart, chapter) {
  const facts = chapter.facts ? chapter.facts(chart) : {};
  const fn = C[chapter.id] || C[ALIAS[chapter.id]];
  try {
    const body = fn ? fn(chart, facts) : genericChapter(chart, chapter, facts);
    return body || genericChapter(chart, chapter, facts);
  } catch (e) {
    return p(`මෙම පරිච්ඡේදය සැකසීමේදී දෝෂයක් සිදුවිය.`) + `<!-- ${esc(e.message)} -->`;
  }
}

module.exports = { composeChapter };
