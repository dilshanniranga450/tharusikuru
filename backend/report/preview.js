// Build a "locked preview" PDF from a finished report.
//
// The first N pages are kept crisp (with a faint watermark); every page after
// that is rasterised, blurred, and stamped with the "locked — pay to unlock"
// card so the content is visible-but-unreadable. The page count and layout
// match the real report, so the customer sees exactly how much they'd get.
//
//   readable pages:  full report → first 20
//                    every other type → first 1/4 of the pages
//
// Rasterisation uses pdftoppm (poppler); the blur runs on the already-raster
// images with ImageMagick, so ImageMagick's PDF read-policy is never touched.
// Assembly is pdf-lib (same as chapter-extract.js). The original report.pdf is
// never modified — the preview is a separate derived file.

'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { PDFDocument } = require('pdf-lib');

const execFileP = promisify(execFile);

// Preview rasterisation shells out to pdftoppm (Poppler) and magick (ImageMagick).
// These are OPTIONAL: the worker wraps buildPreview in try/catch, so a missing
// binary just skips the blurred "locked" preview — the full report PDF is
// unaffected. Point PDFTOPPM_PATH / MAGICK_PATH at bundled binaries to enable it.
const PDFTOPPM = process.env.PDFTOPPM_PATH || 'pdftoppm';
const MAGICK   = process.env.MAGICK_PATH   || 'magick';

const ASSETS = path.join(__dirname, 'assets');
const DPI    = 90;     // pdftoppm render density for locked pages
const RESIZE = '50%';  // downscale → fewer pixels (less readable) + tiny files
const BLUR   = '0x5';  // gaussian blur sigma; smears body text into mush

// How many leading pages stay readable in a preview of `total` pages.
function readablePagesFor(type, total) {
  if (!Number.isFinite(total) || total < 1) return 0;
  if (type === 'full') return Math.min(20, total);
  return Math.max(1, Math.ceil(total / 4));
}

// buildPreview({ srcPdf, outPdf, type, tmpDir? })
//   → { path, bytes, readablePages, totalPages }
async function buildPreview({ srcPdf, outPdf, type = 'full', tmpDir }) {
  const src = await PDFDocument.load(await fs.readFile(srcPdf));
  const total = src.getPageCount();
  const readable = Math.min(readablePagesFor(type, total), total);

  const out = await PDFDocument.create();
  const markPng = await out.embedPng(await fs.readFile(path.join(ASSETS, 'preview-mark.png')));
  const lockPng = await out.embedPng(await fs.readFile(path.join(ASSETS, 'preview-lock.png')));

  // 1) Readable prefix — copy crisp, stamp the faint "sample" watermark.
  if (readable > 0) {
    const idxs = Array.from({ length: readable }, (_, i) => i);
    const copied = await out.copyPages(src, idxs);
    for (const p of copied) {
      out.addPage(p);
      const { width, height } = p.getSize();
      p.drawImage(markPng, { x: 0, y: 0, width, height });
    }
  }

  // 2) Locked pages — rasterise → blur → full-bleed image + lock card.
  if (readable < total) {
    const work = tmpDir || await fs.mkdtemp(path.join(os.tmpdir(), 'tspv-'));
    const ownTmp = !tmpDir;
    try {
      const firstLocked = readable + 1; // 1-indexed
      const prefix = path.join(work, 'pg');
      await execFileP(PDFTOPPM,
        ['-jpeg', '-r', String(DPI), '-f', String(firstLocked), '-l', String(total), srcPdf, prefix],
        { maxBuffer: 16 * 1024 * 1024 });

      const files = (await fs.readdir(work)).filter(f => /^pg.*\.jpg$/.test(f));
      if (files.length) {
        await execFileP(MAGICK,
          ['mogrify', '-resize', RESIZE, '-blur', BLUR, '-quality', '55',
            ...files.map(f => path.join(work, f))],
          { maxBuffer: 16 * 1024 * 1024 });
      }
      // Map each rastered file back to its 1-indexed page number.
      const byPage = new Map();
      for (const f of files) {
        const m = f.match(/(\d+)\.jpg$/);
        if (m) byPage.set(parseInt(m[1], 10), path.join(work, f));
      }

      for (let pageNo = firstLocked; pageNo <= total; pageNo++) {
        const { width, height } = src.getPage(pageNo - 1).getSize();
        const page = out.addPage([width, height]);
        const imgPath = byPage.get(pageNo);
        if (imgPath) {
          const jpg = await out.embedJpg(await fs.readFile(imgPath));
          page.drawImage(jpg, { x: 0, y: 0, width, height });
        }
        page.drawImage(lockPng, { x: 0, y: 0, width, height });
      }
    } finally {
      if (ownTmp) await fs.rm(work, { recursive: true, force: true }).catch(() => {});
    }
  }

  const bytes = await out.save();
  await fs.writeFile(outPdf, bytes);
  return { path: outPdf, bytes: bytes.length, readablePages: readable, totalPages: total };
}

module.exports = { buildPreview, readablePagesFor };
