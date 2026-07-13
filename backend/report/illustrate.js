// Per-chapter illustration: DeepSeek writes a visual brief from the
// chapter's visual hint + chart context, then Flux Schnell renders it.
//
// One image per illustrated chapter. Saved as PNG to <jobDir>/img/<id>.png
// (referenced by relative path from the report HTML).

'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { chat } = require('./deepseek.js');
const { generateIllustration } = require('./replicate.js');

const BRIEF_SYSTEM = [
  'You write tight visual briefs for an illustration generator (Flux Schnell).',
  '',
  'Output: ONE single English sentence (max 50 words) describing the SCENE only.',
  'No style notes, no medium notes, no color notes, no "in the style of" — those',
  'are added downstream. Just describe what the picture shows.',
  '',
  'Constraints:',
  '  - One coherent composition. One main figure or two figures interacting — no collages.',
  '  - Period-correct: traditional South Asian / Sri Lankan, pre-modern. NO modern',
  '    objects (cars, phones, modern clothing).',
  '  - Concrete and visual ("seated cross-legged reading a palm leaf"), not abstract',
  '    ("contemplating the cosmos").',
  '  - Restrained, dignified mood. The report is a serious astrological reading,',
  '    not a folk tale or a children\'s book.',
  '  - Reflect the chart context only loosely — no labels, no zodiac symbols visible.',
  '',
  'Output format: plain text. NO quotes, NO commentary, NO markdown.',
].join('\n');

function briefUserMessage(chapter, briefSeed) {
  return [
    `CHAPTER: ${chapter.title}`,
    `SEED HINT: ${chapter.visualHint || '(no seed)'}`,
    '',
    `CHART CONTEXT (for tone / mood inspiration only — don't depict the chart itself):`,
    JSON.stringify(briefSeed, null, 2),
    '',
    'Write the visual brief.',
  ].join('\n');
}

// Tiny seed payload — just enough chart info to nudge mood/setting choices.
function briefSeed(chart) {
  const moon = chart.planets.find(p => p.name === 'Moon');
  return {
    lagna: chart.lagna.sign,
    moonNakshatra: chart.moonNakshatra?.name,
    moonSign: moon?.sign,
  };
}

async function writeBrief({ chart, chapter }) {
  if (!chapter.illustrate) return null;
  const seed = briefSeed(chart);
  const brief = await chat({
    system: BRIEF_SYSTEM,
    user: briefUserMessage(chapter, seed),
    temperature: 0.7,
    maxTokens: 200,
    timeoutMs: 60000,
  });
  // Strip stray quotes the model occasionally adds.
  return brief.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
}

// Generate the image and write it to disk. Returns { brief, relPath, source }
// or null if illustration is disabled / failed silently.
//
// Tries the pre-generated image library first (round-robin pick → no Flux
// cost). Falls back to a live DeepSeek brief + Flux render if the chapter's
// pool is empty. `source` is 'library' or 'flux' so the caller can decide
// whether to add Flux cost to the job's ledger.
async function illustrateChapter({
  chart, chapter, jobDir, onProgress = null, libraryOnly = false,
}) {
  if (!chapter.illustrate) return null;

  // Library first: lazy require to avoid a circular import (image-library.js
  // pulls writeBrief from this file).
  const { pickFromLibrary } = require('./image-library.js');

  const imgDir = path.join(jobDir, 'img');
  await fs.mkdir(imgDir, { recursive: true });
  const outFilename = `${chapter.id}.png`;
  const outPath = path.join(imgDir, outFilename);

  if (onProgress) onProgress({ stage: 'library' });
  // Brief-report chapters can borrow images from the full-report pool by
  // setting `imageId` on the section spec — keeps the brief workflow at
  // ~$0 Flux cost without forcing duplicate image directories.
  const libraryKey = chapter.imageId || chapter.id;
  const lib = await pickFromLibrary(libraryKey).catch(() => null);
  if (lib) {
    await fs.writeFile(outPath, lib.pngBuffer);
    return {
      brief: lib.brief || '(library)',
      relPath: `img/${outFilename}`,
      bytes: lib.pngBuffer.length,
      source: 'library',
      libraryFile: lib.filename,
    };
  }

  // Deterministic / free mode: never fall back to the paid Flux pipeline. If the
  // library pool for this chapter is empty, the chapter simply renders without
  // a decorative image (its chart diagrams remain).
  if (libraryOnly) return null;

  if (onProgress) onProgress({ stage: 'brief' });
  const brief = await writeBrief({ chart, chapter });
  if (!brief) return null;

  if (onProgress) onProgress({ stage: 'render', brief });
  const png = await generateIllustration({ visualBrief: brief });
  if (!png || png.length === 0) return null;

  await fs.writeFile(outPath, png);
  return {
    brief,
    relPath: `img/${outFilename}`,
    bytes: png.length,
    source: 'flux',
  };
}

module.exports = { writeBrief, illustrateChapter };
