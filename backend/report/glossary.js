// Sinhala canonical glossary for the report writer. Every English / Sanskrit
// astrology term used in the prompts gets a fixed Sinhala rendering here so
// DeepSeek doesn't reinvent translations chapter-by-chapter.
//
// Tone: classical/Sanskrit-leaning planet names ("රවි", "චන්ද්‍ර") so the
// report reads consistent with traditional astrology text; we keep an extra
// gloss in parentheses only where the bare term would be ambiguous to a
// reader who's seen other astrology material.

'use strict';

const PLANETS = {
  Sun:     'රවි',
  Moon:    'චන්ද්‍ර',
  Mars:    'කුජ (අඟහරු)',
  Mercury: 'බුධ',
  Jupiter: 'ගුරු (බ්‍රහස්පති)',
  Venus:   'සිකුරු',
  Saturn:  'සෙනසුරු (ශනි)',
  Rahu:    'රාහු',
  Ketu:    'කේතු',
};

const SIGNS = {
  Mesha:     'මේෂ',
  Vrishabha: 'වෘෂභ',
  Mithuna:   'මිථුන',
  Karka:     'කටක',
  Simha:     'සිංහ',
  Kanya:     'කන්‍යා',
  Tula:      'තුලා',
  Vrischika: 'වෘශ්චික',
  Dhanu:     'ධනු',
  Makara:    'මකර',
  Kumbha:    'කුම්භ',
  Meena:     'මීන',
};

const NAKSHATRAS = {
  'Ashwini':         'අශ්වයුජ',
  'Bharani':         'භරණි',
  'Krittika':        'කෘත්තිකා',
  'Rohini':          'රෝහිණී',
  'Mrigashira':      'මෘගශීර්ෂ',
  'Ardra':           'ආර්ද්‍රා',
  'Punarvasu':       'පුනර්වසු',
  'Pushya':          'පුෂ්‍ය',
  'Ashlesha':        'ආශ්ලේෂා',
  'Magha':           'මඝා',
  'Purva Phalguni':  'පූර්ව ඵල්ගුණී',
  'Uttara Phalguni': 'උත්තර ඵල්ගුණී',
  'Hasta':           'හස්ත',
  'Chitra':          'චිත්‍රා',
  'Swati':           'ස්වාති',
  'Vishakha':        'විශාඛා',
  'Anuradha':        'අනුරාධා',
  'Jyeshtha':        'ජ්‍යේෂ්ඨා',
  'Mula':            'මූල',
  'Purva Ashadha':   'පූර්වාෂාඪා',
  'Uttara Ashadha':  'උත්තරාෂාඪා',
  'Shravana':        'ශ්‍රවණ',
  'Dhanishta':       'ධනිෂ්ඨා',
  'Shatabhisha':     'ශතභිෂා',
  'Purva Bhadrapada':'පූර්ව භාද්‍රපදා',
  'Uttara Bhadrapada':'උත්තර භාද්‍රපදා',
  'Revati':          'රේවතී',
};

// House significations (bhava karakas) — short Sinhala phrases the writer
// can reach for when describing houses 1–12.
const HOUSES = [
  { num: 1,  sk: 'Tanu',     si: 'තනු (ශරීරය / ස්වරූපය)',          area: 'ඔබේ ශරීරය, පෙනුම, මූලික ස්වභාවය' },
  { num: 2,  sk: 'Dhana',    si: 'ධන (වස්තු / කථනය)',              area: 'ධනය, පවුල, ආහාර, කථනය' },
  { num: 3,  sk: 'Sahaja',   si: 'සහජ (සහෝදරයින්)',                area: 'සහෝදර සහෝදරියන්, කෙටි ගමන්, ධෛර්යය' },
  { num: 4,  sk: 'Sukha',    si: 'සුඛ (නිවස / මව)',                area: 'මව, නිවස, වාහනය, මනෝ සුවය' },
  { num: 5,  sk: 'Putra',    si: 'පුත්‍ර (දරුවන් / ඉගෙනීම)',         area: 'දරුවන්, බුද්ධිය, ආගමික ඥානය, පෙර කර්ම' },
  { num: 6,  sk: 'Ripu',     si: 'රිපු (සතුරන් / රෝග)',              area: 'සතුරන්, ණය, රෝග, සේවකයින්' },
  { num: 7,  sk: 'Kalatra',  si: 'කලත්‍ර (විවාහය)',                  area: 'විවාහය, සහකරු, ව්‍යාපාර හවුල්' },
  { num: 8,  sk: 'Ayu',      si: 'ආයු (ආයුෂ / රහස්)',                area: 'ආයුෂ, හදිසි සිදුවීම්, උරුමය, රහස්' },
  { num: 9,  sk: 'Dharma',   si: 'ධර්ම (වාසනාව / පියා)',             area: 'වාසනාව, පියා, ආගම, විදේශ' },
  { num: 10, sk: 'Karma',    si: 'කර්ම (රැකියාව)',                    area: 'රැකියාව, කීර්තිය, සමාජ තත්ත්වය' },
  { num: 11, sk: 'Labha',    si: 'ලාභ (ආදායම)',                      area: 'ආදායම, මිතුරන්, ලොකු සහෝදරයින්' },
  { num: 12, sk: 'Vyaya',    si: 'ව්‍යය (වියදම් / මෝක්ෂ)',           area: 'වියදම්, විදේශ ගමන්, නිවාඩුව, මෝක්ෂය' },
];

// Vimshottari mahadasha lord characters — single-line summaries the writer
// can elaborate on per chart context.
const DASHA_LORD_THEMES = {
  Ketu:    'මෝක්ෂය, විකාශය, හදිසි වෙනස්කම් — අතහැරීමේ දැල්වීමක්',
  Venus:   'ප්‍රේමය, විනෝදය, පවුල් ජීවිතය, කලාත්මක සංවර්ධනය',
  Sun:     'ආත්ම ශක්තිය, ආඥාපතිත්වය, පිතෘ බන්ධනය, කීර්තිය',
  Moon:    'චිත්ත සුවය, මව, ස්ත්‍රී පක්ෂ බන්ධුතා, අභ්‍යන්තර සමතුලිතතාව',
  Mars:    'ක්‍රියාකාරීත්වය, ධෛර්යය, ණය, ශරීර ශක්තිය',
  Rahu:    'බාහිර ජයග්‍රහණ, විදේශ අවස්ථා, අසම්මත මාර්ග',
  Jupiter: 'ඥානය, දරු සම්පත, ආගමික වර්ධනය, සම්ප්‍රදායේ ආශීර්වාදය',
  Saturn:  'වැඩ, විනය, ප්‍රමාද, දිගුකාලීන ශිල්පය — සෙමින් ලැබෙන වැරදි ආපසු කෙළින් කරගැනීම',
  Mercury: 'සන්නිවේදනය, ව්‍යාපාර, ඉගෙනීම, බුද්ධිමය වෘත්තිය',
};

// Format a glossary block to inject into a prompt. Keep it compact —
// the writer prompt is already heavy with chart facts.
function glossaryBlock() {
  const lines = [];
  lines.push('PLANETS:');
  for (const [k, v] of Object.entries(PLANETS)) lines.push(`  ${k} → ${v}`);
  lines.push('SIGNS:');
  for (const [k, v] of Object.entries(SIGNS)) lines.push(`  ${k} → ${v}`);
  return lines.join('\n');
}

// Sinhala explanations of the recurring concept terms the report uses.
// Kept here so the back-matter glossary page reads as one canonical source.
const CONCEPTS = [
  { sk: 'Lagna',         si: 'ලග්නය — ඉපදුණු මොහොතේ නැගෙනහිර ක්ෂිතිජයේ පැවති රාශිය' },
  { sk: 'Rashi',         si: 'රාශිය — චන්ද්‍රයා පිහිටි රාශිය (Moon sign)' },
  { sk: 'Nakshatra',     si: 'නක්ෂත්‍රය — චන්ද්‍රයා පිහිටි අශ්වයුජාදී 27 අතුරෙන් එක' },
  { sk: 'Pada',          si: 'පාදය — එක් නක්ෂත්‍රයක කාල කොටස් හතරෙන් එක' },
  { sk: 'Tithi',         si: 'තිථිය — සූර්ය-චන්ද්‍ර අතර කෝණය මත පදනම් වූ ලුණි දින' },
  { sk: 'Vara',          si: 'වාරය — සතියේ දිනය (ඉරිදා=රවි, සඳුදා=චන්ද්‍ර...)' },
  { sk: 'Yoga (panchang)', si: 'යෝග — සූර්ය-චන්ද්‍ර කෝණ එකතුව මත 27ක් අතුරෙන් එක' },
  { sk: 'Karana',        si: 'කරණය — තිථියක අර්ධයක්' },
  { sk: 'Mahadasha',     si: 'මහා දශාව — එක් ග්‍රහයෙකුට අයත් ප්‍රධාන කාල පරාසය' },
  { sk: 'Antardasha',    si: 'අන්තර්දශාව — මහා දශාවක් තුළ ඇති දෙවැනි කාල කොටස' },
  { sk: 'Pratyantar',    si: 'ප්‍රත්‍යන්තර — අන්තර්දශාවක් තුළ ඇති තෙවැනි කාල කොටස' },
  { sk: 'Yoga (combination)', si: 'යෝග — ග්‍රහ සංයෝග මඟින් සැකසෙන විශේෂ සංයෝග (රාජ, ධන, ගජකේසරී ආදිය)' },
  { sk: 'Atmakaraka',    si: 'ආත්මකාරක — ස්වකීය රාශියේ වැඩිම අංශක ඇති ග්‍රහයා; ආත්ම මාර්ගය පෙන්වයි' },
  { sk: 'Karaka',        si: 'කාරක — යම් ජීවිත අංශයක් සංකේතවත් කරන ග්‍රහයා' },
  { sk: 'Varga',         si: 'වර්ග — මූල රාශිය උප කොටස් කිරීමෙන් සැකසෙන සහාය චක්‍ර (D2, D9, D10...)' },
  { sk: 'Navamsa (D9)',  si: 'නවාංශක — රාශියක් 9න් බෙදා සැකසෙන වර්ග චක්‍රය; විවාහය/සාරය විවරණයට' },
  { sk: 'Mangal Dosha',  si: 'කුජ දෝෂය — කුජ ග්‍රහයා නිශ්චිත භාවවල පිහිටීම නිසා සැකසෙන විවාහ අර්බුද ඇඟවුමක්' },
  { sk: 'Kala Sarpa',    si: 'කාල සර්ප — සියලුම ග්‍රහයන් රාහු-කේතු අක්ෂයේ එක් පැත්තකට හසු වූ පිහිටුමක්' },
  { sk: 'Sade Sati',     si: 'සඳ-සති — ස්වකීය චන්ද්‍රයාට 12, 1, 2 රාශිවලට ගෝචර සෙනසුරු ගමන් කරන කාල පරාසය (≈7.5 වසරක්)' },
  { sk: 'Combustion',    si: 'අස්ත / දහනය — රවියට ඉතා ලඟින් පිහිටීම නිසා ග්‍රහයකගේ බලය අඩු වීම' },
  { sk: 'Retrograde',    si: 'වක්‍ර — ග්‍රහයකු දකින්නාට පසුපසට යන සේ පෙනෙන කාලය' },
  { sk: 'Ayanamsa',      si: 'අයනාංශය — ඝන රාශි-චක්‍රය හා නක්ෂත්‍ර-චක්‍රය අතර කෝණ වෙනස; මෙහි ලාහිරි අයනාංශය යොදා ඇත' },
  { sk: 'Shadbala',      si: 'ෂඩ්බල — ග්‍රහයෙකුගේ ස්ථාන, දිග්, කාල, චේෂ්ට, නෛසර්ගික සහ දෘෂ්ටි බල යන සය ම එකතු කිරීම' },
  { sk: 'Ashtakavarga',  si: 'අෂ්ටකවර්ග — සෑම රාශියකට යම් ග්‍රහයකින් ලැබෙන "බින්දු" ගණන මත පදනම් ශක්ති ක්‍රමය' },
  { sk: 'Varshaphal',    si: 'වර්ෂඵල — යම් වසරක සූර්ය නැවත ස්ථානගත වන මොහොතේ සකස් කරන වාර්ෂික හඳහන' },
];

const DISCLAIMER_SI = `
මෙම වාර්තාව සාම්ප්‍රදායික පරාශර හඳහන පදනම් කරගෙන, ලාහිරි අයනාංශය යටතේ සකස් කර ඇත. මෙය උපදේශාත්මක මාර්ගදර්ශනයකි — අන්තිම පෙරකියීමක් නොවේ. ග්‍රහයන්ගේ ගමන් මාර්ග ඔබට වඩාත් ඉඩ ඇති සිදුවීම් සහ අත්දැකීම් ඇඟවුම් කරයි. ඔබේ ජීවිතයේ අවසන් තීරණ ඔබේ අතේමයි.

මෙහි පෙන්වා ඇති දේපල, විවාහ, සෞඛ්‍ය, ජීවන කාලය යනාදිය පිළිබඳ විවරණ, වෛද්‍ය, නෛතික හෝ වෘත්තීය උපදෙස් ලෙස නොසලකන්න. අවශ්‍ය විට අදාළ වෘත්තිකයන් සමඟ සාකච්ඡා කරන්න.

ග්‍රහ දශා, විදේශ ගමන්, විවාහ දිනය වැනි දේවල් කාල කාලයන්හි වෙනස්වීමට, විකල්පවලට හසු වේ. මෙම වාර්තාව ඔබට ඔබේ දිශාව තේරුම් ගැනීමට, අවාසනා කාල සමයන්හි සිහි කල්පනාවෙන් කටයුතු කිරීමට, සහ සතුට පෙනෙන දශා සමයන්හි අවස්ථා හඳුනා ගැනීමට මඟ පාදන්නේය.

තරු ඔබට යහපතක් ම පතන්නේය.
`.trim();

// Render the full glossary as an HTML block for the back-matter chapter.
function glossaryHtml() {
  const esc = s => String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const row = (en, si) => `<tr><th>${esc(en)}</th><td>${esc(si)}</td></tr>`;
  const sectionTable = (heading, rows) => `
<h3>${esc(heading)}</h3>
<table class="report-table"><tbody>
${rows.join('\n')}
</tbody></table>`;

  const planetRows  = Object.entries(PLANETS).map(([k, v]) => row(k, v));
  const signRows    = Object.entries(SIGNS).map(([k, v]) => row(k, v));
  const nakRows     = Object.entries(NAKSHATRAS).map(([k, v]) => row(k, v));
  const conceptRows = CONCEPTS.map(c => row(c.sk, c.si));

  return [
    '<p>මෙම වාර්තාවේ භාවිතා කරන සංස්කෘත හා ජෛමිනි පදවල සිංහල තේරුම් මෙහි එක තැනකින් ලබා ගත හැක.</p>',
    sectionTable('ග්‍රහයෝ', planetRows),
    sectionTable('රාශි', signRows),
    sectionTable('නක්ෂත්‍ර', nakRows),
    sectionTable('මූලික සංකල්ප', conceptRows),
  ].join('\n');
}

function disclaimerHtml() {
  const esc = s => String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return DISCLAIMER_SI.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('\n');
}

module.exports = {
  PLANETS,
  SIGNS,
  NAKSHATRAS,
  HOUSES,
  DASHA_LORD_THEMES,
  CONCEPTS,
  glossaryBlock,
  glossaryHtml,
  disclaimerHtml,
};
