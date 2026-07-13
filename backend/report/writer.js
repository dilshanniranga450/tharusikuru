// Per-section writer: takes a chart + chapter spec, returns Sinhala HTML.
//
// Strategy: one shared prompt template + a per-chapter facts payload. The
// template enforces the conversational modern Sinhala register, the page
// target, and the structural HTML output (chapter title, body paragraphs,
// occasional sub-headings, no markdown). Each chapter only sees the chart
// data it actually needs (declared by its `facts` extractor in sections.js).
//
// Output format: HTML fragment — `<h2>title</h2><p>...</p><h3>...</h3><p>...</p>`
// — assembled later by the renderer into the full document.

'use strict';

const { chat } = require('./deepseek.js');
const { glossaryBlock } = require('./glossary.js');
const { diagramsFor } = require('./diagrams.js');
const { composeChapter } = require('./writer-deterministic.js');

// Brief-mode LENGTH rules. Replaces the "Better to slightly exceed than to
// undershoot" guidance with a strict cap so brief chapters stay tight.
const BRIEF_LENGTH_BLOCK = [
  'LENGTH (BRIEF REPORT — STRICT):',
  '  - This is the BRIEF 15-20 page report. Be tight. Better to undershoot than to exceed.',
  '  - Each chapter is one page or less unless its page_target is higher.',
  '  - 2-4 short paragraphs per chapter. 2-3 sentences each.',
  '  - Use sub-headings (<h3>) only when explicitly requested in the chapter facts note. Otherwise plain <p> only.',
  '  - No lists unless the facts note asks for them.',
  '  - Do not pad. Skip generic platitudes. Every sentence must say something specific to THIS chart.',
].join('\n');

// Couple-framing block, appended for porondam (two-chart) reports. The base
// preamble pushes a single-reader second person ("ඔබ"); a porondam report is
// about a PAIR, so this relaxes that and tells the writer to name both people.
const PORONDAM_FRAMING_BLOCK = [
  'COUPLE REPORT (PORONDAM) — FRAMING (overrides the single-reader guidance above):',
  '  - This is a porondam (Ashta Kuta) COMPATIBILITY report about TWO people, not one reader.',
  '  - Refer to the two people by the names given in CHART_FACTS (personA, personB). If a name is a neutral label like "පළමු අය" / "දෙවැනි අය", use that label.',
  '  - Write in the THIRD PERSON about the pair ("මේ දෙදෙනා", "[personA] සහ [personB]"). Do NOT address a single "ඔබ" — that second-person rule is relaxed here. Addressing the couple/family together is fine where natural.',
  '  - Be honest but never alarming about low scores or doshas — this is guidance for a marriage decision, and the final choice rests with the two people and their families.',
].join('\n');

const SYSTEM_PREAMBLE = [
  'You are writing one chapter of a 100-page Vedic astrology report in modern conversational Sinhala for a Sri Lankan reader.',
  '',
  'TONE — non-negotiable:',
  '  - Conversational modern Sinhala, like a thoughtful friend explaining things over tea.',
  '  - Short sentences. Active voice. Second person ("ඔබට", "ඔබේ", or "ඔයාට" where natural).',
  '  - Everyday words. AVOID Sanskrit-heavy compound nouns where a plain Sinhala word works.',
  '  - Avoid pompous literary phrases like "වූ කලී", "ගත හැකි ය", "පවතින්නේ ය". Use "තියෙනවා", "පුළුවන්", "කරන්න".',
  '  - Same register as a TV astrology show host or a popular newspaper column — NOT formal palm-leaf manuscript prose.',
  '  - Do NOT predict specific events. Speak in terms of tendencies, themes, periods of likely emphasis.',
  '',
  'STRUCTURE:',
  '  - Output ONLY HTML — no markdown, no code fences, no commentary.',
  '  - Open with <h2>{chapter_title}</h2> exactly as given.',
  '  - Use <h3> for sub-sections (2–5 per chapter is normal).',
  '  - Use <p> for prose paragraphs. Each paragraph 2–5 sentences.',
  '  - Use <ul><li>...</li></ul> for lists where it improves readability.',
  '  - Use <table class="report-table"> for structured tabular data when the chart facts include several rows of similar shape (e.g. dasha lists, planet positions).',
  '  - No inline CSS. No <style>. No <script>. No <img>.',
  '',
  'FACT FIDELITY:',
  '  - Use ONLY the facts in CHART_FACTS. Do not invent house numbers, signs, dates.',
  '  - When you mention a planet, use the canonical Sinhala from GLOSSARY (so the same planet reads the same across all chapters).',
  '  - When you reference a date or period from CHART_FACTS, repeat it accurately.',
  '',
  'LENGTH:',
  '  - Aim for the page target listed in the chapter brief.',
  '  - Each printed A4 page holds roughly 380–450 Sinhala words at the report\'s default type size, so a 4-page chapter ≈ 1,500–1,800 words.',
  '  - Better to slightly exceed than to undershoot.',
].join('\n');

// Build the per-chapter user message.
function userMessage(chapter, facts) {
  return [
    `CHAPTER:`,
    `  id: ${chapter.id}`,
    `  title: ${chapter.title}`,
    `  page_target: ${chapter.pageTarget}`,
    '',
    `GLOSSARY (use these renderings):`,
    glossaryBlock(),
    '',
    `CHART_FACTS (JSON — the only chart data you may reference for this chapter):`,
    JSON.stringify(facts, null, 2),
    '',
    `Now write the chapter in Sinhala HTML, following the rules in the system message.`,
  ].join('\n');
}

// Strip the obvious wrappers DeepSeek sometimes adds (markdown fences,
// stray pre-text). Returns the HTML fragment ready to embed.
function cleanHtml(raw) {
  let t = (raw || '').trim();
  if (t.startsWith('```')) {
    const nl = t.indexOf('\n');
    if (nl >= 0) t = t.slice(nl + 1);
    if (t.endsWith('```')) t = t.slice(0, -3).trim();
  }
  // Drop a stray "html" prefix from ``html``-fenced output.
  if (t.toLowerCase().startsWith('html\n')) t = t.slice(5).trim();
  return t;
}

// Insert the deterministic charts/tables block right after the chapter's
// <h2>, so the diagram sits at the top of the chapter the way the sample
// report lays it out. Falls back to appending if there's no <h2>.
function injectDiagrams(html, diagramsHtml) {
  if (!diagramsHtml) return html;
  const close = html.indexOf('</h2>');
  if (close === -1) return diagramsHtml + html;
  return html.slice(0, close + 5) + '\n' + diagramsHtml + html.slice(close + 5);
}

// Write one chapter. Returns { id, title, html, usage }.
//
// chartsOnly=true is a test/preview mode: skips the DeepSeek prose pass and
// emits just the chapter heading plus the deterministic charts + tables.
// Lets us verify the diagram pipeline in seconds for ~free before paying
// for a full narrative run.
async function writeChapter({ chart, chapter, chartsOnly = false, deterministic = false }) {
  // Static-HTML chapters (glossary, disclaimer) skip the LLM entirely. The
  // `static` field is rendered straight as the chapter body. Diagrams aren't
  // injected because these chapters carry their own layout.
  if (typeof chapter.static === 'string') {
    return {
      id: chapter.id,
      title: chapter.title,
      pageTarget: chapter.pageTarget,
      illustrate: false,
      visualHint: null,
      facts: {},
      html: `<h2>${chapter.title}</h2>\n${chapter.static}`,
      usage: null,
      truncated: false,
    };
  }

  const facts = chapter.facts ? chapter.facts(chart) : {};
  const diagramsHtml = diagramsFor(chapter.id, chart);

  if (chartsOnly) {
    return {
      id: chapter.id,
      title: chapter.title,
      pageTarget: chapter.pageTarget,
      illustrate: false,
      visualHint: null,
      facts,
      html: `<h2>${chapter.title}</h2>\n${diagramsHtml}`,
      usage: null,
      truncated: false,
    };
  }

  // Deterministic (no-LLM) mode: compose the chapter from the built-in Sinhala
  // knowledge base instead of DeepSeek. Charts/tables are still injected, so the
  // output matches the narrative path's structure at zero API cost.
  if (deterministic) {
    const body = composeChapter(chart, chapter);
    let html = injectDiagrams(`<h2>${chapter.title}</h2>\n${body}`, diagramsHtml);
    return {
      id: chapter.id,
      title: chapter.title,
      pageTarget: chapter.pageTarget,
      illustrate: !!chapter.illustrate,
      visualHint: chapter.visualHint || null,
      facts,
      html,
      usage: null,
      truncated: false,
    };
  }

  // Brief-mode chapters get a stricter LENGTH block appended after the base
  // preamble. Last-write-wins inside DeepSeek's system message, so the brief
  // rules override the default "slightly exceed" guidance.
  let system = chapter.brief
    ? SYSTEM_PREAMBLE + '\n\n' + BRIEF_LENGTH_BLOCK
    : SYSTEM_PREAMBLE;
  // Porondam composite charts carry both partners + the match result; flip
  // the writer into couple-framing mode for them.
  if (chart && chart.isPorondam) system += '\n\n' + PORONDAM_FRAMING_BLOCK;

  const meta = {};
  const raw = await chat({
    system,
    user: userMessage(chapter, facts),
    temperature: 0.55,
    maxTokens: 8192,
    timeoutMs: 240000,
    meta,
  });
  let html = cleanHtml(raw);
  html = injectDiagrams(html, diagramsHtml);

  return {
    id: chapter.id,
    title: chapter.title,
    pageTarget: chapter.pageTarget,
    illustrate: !!chapter.illustrate,
    visualHint: chapter.visualHint || null,
    facts,
    html,
    usage: meta.usage || null,
    truncated: !!meta.truncated,
  };
}

module.exports = { writeChapter };
