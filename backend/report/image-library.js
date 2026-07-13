// Pre-generated illustration pool for the paid report.
//
// Each illustrated chapter has its own directory of PNGs. At report time
// `pickFromLibrary` returns the next image in round-robin order; only when
// the chapter pool is empty does the pipeline fall back to a live Flux call.
// The cost win: ~$0.06 of Flux per report → ~$0 once chapters are stocked.
//
// Layout under data/report-images/:
//   <chapter_id>/
//     1.png, 2.png, …            sequentially numbered, never reused
//     cursor.txt                  next index to serve (round-robin)
//     meta.json                   { "1.png": { brief, generatedAt }, … }

'use strict';

const fs  = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const { writeBrief } = require('./illustrate.js');
const { generateIllustration } = require('./replicate.js');
const { SECTIONS } = require('./sections.js');

const LIBRARY_ROOT = path.resolve(__dirname, '..', '..', 'data', 'report-images');

// Flatten nested SECTIONS so we can find any chapter by id.
function flattenSections(arr) {
  const out = [];
  for (const c of arr || []) {
    out.push(c);
    if (Array.isArray(c.children)) out.push(...flattenSections(c.children));
  }
  return out;
}
const ALL_CHAPTERS = flattenSections(SECTIONS);
const ILLUSTRATED  = ALL_CHAPTERS.filter(c => c.illustrate);
const ILLUSTRATED_IDS = ILLUSTRATED.map(c => c.id);
const CHAPTER_BY_ID = Object.fromEntries(ILLUSTRATED.map(c => [c.id, c]));

function chapterDir(id) { return path.join(LIBRARY_ROOT, id); }
function isImage(name)  { return /^\d+\.png$/.test(name); }
function imageIndex(name) { return parseInt(name, 10); }

async function ensureDir(p) { await fsp.mkdir(p, { recursive: true }); }

async function listChapter(chapterId) {
  try {
    const files = (await fsp.readdir(chapterDir(chapterId)))
      .filter(isImage)
      .sort((a, b) => imageIndex(a) - imageIndex(b));
    return files;
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

async function readMeta(chapterId) {
  const p = path.join(chapterDir(chapterId), 'meta.json');
  try { return JSON.parse(await fsp.readFile(p, 'utf-8')); }
  catch (e) { return {}; }
}

async function writeMeta(chapterId, meta) {
  await ensureDir(chapterDir(chapterId));
  await fsp.writeFile(path.join(chapterDir(chapterId), 'meta.json'), JSON.stringify(meta, null, 2));
}

async function readCursor(chapterId) {
  const p = path.join(chapterDir(chapterId), 'cursor.txt');
  try { return parseInt((await fsp.readFile(p, 'utf-8')).trim(), 10) || 0; }
  catch (e) { return 0; }
}

async function writeCursor(chapterId, n) {
  await ensureDir(chapterDir(chapterId));
  await fsp.writeFile(path.join(chapterDir(chapterId), 'cursor.txt'), String(n));
}

// Round-robin pick. Returns { pngBuffer, filename, brief } or null when empty.
// Increments the cursor so successive calls walk the pool.
async function pickFromLibrary(chapterId) {
  const files = await listChapter(chapterId);
  if (files.length === 0) return null;
  const cursor = await readCursor(chapterId);
  const idx = ((cursor % files.length) + files.length) % files.length;
  const filename = files[idx];
  const buf = await fsp.readFile(path.join(chapterDir(chapterId), filename));
  await writeCursor(chapterId, cursor + 1);
  const meta = await readMeta(chapterId);
  return { pngBuffer: buf, filename, brief: meta[filename]?.brief || null };
}

// Generate `count` new images for a chapter and append them to the pool.
// Each one gets its own DeepSeek brief (varied seeds → visual variety) then
// a Flux render. Returns { added: [filenames], briefs: [...], errors: [...] }.
async function addToLibrary(chapterId, count, opts = {}) {
  const chapter = CHAPTER_BY_ID[chapterId];
  if (!chapter) throw new Error(`Unknown or non-illustrated chapter: ${chapterId}`);
  if (!Number.isFinite(count) || count <= 0) throw new Error('count must be a positive integer');
  const cap = Math.min(count, opts.maxBatch || 10);

  await ensureDir(chapterDir(chapterId));
  const existing = await listChapter(chapterId);
  let nextIdx = existing.length === 0 ? 1 : (Math.max(...existing.map(imageIndex)) + 1);

  const meta = await readMeta(chapterId);
  const added = [];
  const briefs = [];
  const errors = [];

  for (let i = 0; i < cap; i++) {
    try {
      // Vary the seed across calls so the briefs aren't identical.
      const seed = librarySeed(i, existing.length + i);
      const brief = await writeBrief({ chart: seed.chart, chapter });
      if (!brief) { errors.push({ i, error: 'empty brief' }); continue; }
      const png = await generateIllustration({ visualBrief: brief });
      if (!png || png.length === 0) { errors.push({ i, error: 'empty png' }); continue; }

      const filename = `${nextIdx}.png`;
      await fsp.writeFile(path.join(chapterDir(chapterId), filename), png);
      meta[filename] = { brief, generatedAt: new Date().toISOString(), bytes: png.length };
      added.push(filename);
      briefs.push(brief);
      nextIdx++;
    } catch (e) {
      errors.push({ i, error: e.message || String(e) });
    }
  }

  if (added.length > 0) await writeMeta(chapterId, meta);
  return { added, briefs, errors };
}

// Vary the chart seed so each library brief is different. We rotate through
// fixed lagna/moon-sign combinations so the model nudges scenes in different
// directions, but never depicts a real chart.
const LAGNA_ROTATION = ['Mesha','Vrishabha','Mithuna','Karka','Simha','Kanya','Tula','Vrischika','Dhanu','Makara','Kumbha','Meena'];
function librarySeed(callIdx, totalIdx) {
  const lagna = LAGNA_ROTATION[(totalIdx) % 12];
  const moonSign = LAGNA_ROTATION[(totalIdx * 5 + 3) % 12];
  // Fake a tiny chart shape — writeBrief only reads .lagna.sign, .moonNakshatra, planets[Moon].sign.
  return {
    chart: {
      lagna: { sign: lagna },
      moonNakshatra: { name: 'Bharani' },
      planets: [{ name: 'Moon', sign: moonSign }],
    },
  };
}

async function deleteImage(chapterId, filename) {
  if (!isImage(filename)) throw new Error('invalid filename');
  await fsp.unlink(path.join(chapterDir(chapterId), filename));
  const meta = await readMeta(chapterId);
  delete meta[filename];
  await writeMeta(chapterId, meta);
  return true;
}

async function clearChapter(chapterId) {
  const dir = chapterDir(chapterId);
  let n = 0;
  try {
    for (const f of await fsp.readdir(dir)) {
      if (isImage(f)) { await fsp.unlink(path.join(dir, f)); n++; }
    }
    // Reset metadata + cursor.
    await fsp.writeFile(path.join(dir, 'meta.json'), '{}');
    await fsp.writeFile(path.join(dir, 'cursor.txt'), '0');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  return n;
}

// Inventory of every illustrated chapter, in the order they appear in the
// report. Used by the admin UI to render the library overview.
async function inventory() {
  const out = [];
  for (const ch of ILLUSTRATED) {
    const files = await listChapter(ch.id);
    out.push({
      id: ch.id,
      title: ch.title || ch.id,
      visualHint: ch.visualHint || '',
      count: files.length,
      cursor: await readCursor(ch.id),
    });
  }
  return out;
}

async function chapterDetail(chapterId) {
  const ch = CHAPTER_BY_ID[chapterId];
  if (!ch) throw new Error('Unknown chapter');
  const files = await listChapter(chapterId);
  const meta = await readMeta(chapterId);
  const cursor = await readCursor(chapterId);
  const items = files.map(f => ({
    filename: f,
    brief: meta[f]?.brief || null,
    generatedAt: meta[f]?.generatedAt || null,
    bytes: meta[f]?.bytes || null,
    isNext: files[(cursor % files.length + files.length) % files.length] === f,
  }));
  return { id: chapterId, title: ch.title, items, cursor };
}

async function readImage(chapterId, filename) {
  if (!isImage(filename)) throw new Error('invalid filename');
  return fsp.readFile(path.join(chapterDir(chapterId), filename));
}

module.exports = {
  ILLUSTRATED_IDS,
  pickFromLibrary,
  addToLibrary,
  inventory,
  chapterDetail,
  readImage,
  deleteImage,
  clearChapter,
  listChapter,
};
