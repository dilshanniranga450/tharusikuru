// HTML → A4 PDF via Puppeteer, with a post-processing pass for running
// headers, footer page numbers, and a hyperlinked table of contents.
//
// Chrome's print engine can't do per-chapter running headers (its
// header/footer templates are global) and it can't fill TOC page numbers
// it doesn't know yet. So the pipeline is:
//
//   pass 1  — render the body once; read it back with pdftotext to learn
//             which printed page each chapter, the TOC, and the closing
//             land on (via invisible [[toc]] / [[ch:N]] / [[closing]]
//             markers baked into the template).
//   pass 2  — re-render with real page numbers in the TOC. The TOC entries
//             are <a href="#ch-N"> links, which Chrome turns into working
//             clickable PDF links on its own.
//   stamp   — with pdf-lib, draw a footer page number and a running header
//             on every page. The header text is Sinhala, which pdf-lib /
//             fontkit can't shape reliably, so each unique header label is
//             rendered to a transparent PNG by Chrome (perfect shaping) and
//             stamped as an image. Page numbers are plain digits, drawn
//             with a pdf-lib standard font.

'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const puppeteer = require('puppeteer');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { buildReportHtml } = require('./template.js');

const execFileP = promisify(execFile);

// pdftotext (Poppler) reads the rendered PDF back to learn each chapter's page
// number. In the packaged desktop app main.js sets PDFTOTEXT_PATH to the bundled
// binary; otherwise it must be on PATH. Required for report generation.
const PDFTOTEXT = process.env.PDFTOTEXT_PATH || 'pdftotext';

const MM = 2.834645669; // mm → PDF points

const LAUNCH_OPTS = {
  headless: 'new',
  args: [
    '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--disable-gpu', '--disable-crash-reporter', '--disable-breakpad',
    '--no-crash-upload', '--crash-dumps-dir=/tmp',
  ],
};

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// ----------------------------------------------------------- rendering ----

async function renderHtmlToPdf(browser, html, htmlPath, pdfPath) {
  await fs.writeFile(htmlPath, html, 'utf-8');
  const page = await browser.newPage();
  try {
    await page.goto('file://' + htmlPath, { waitUntil: 'networkidle0', timeout: 120000 });
    // Let web fonts finish painting before capture.
    await new Promise(r => setTimeout(r, 800));
    await page.pdf({
      path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true,
    });
  } finally {
    await page.close();
  }
}

// Per-page plain text, form-feed separated.
async function pdfPageTexts(pdfPath) {
  const { stdout } = await execFileP(PDFTOTEXT, [pdfPath, '-'], {
    maxBuffer: 96 * 1024 * 1024,
  });
  return stdout.split('\f');
}

// Find the printed page of each [[...]] marker. pdftotext can space the
// token's characters out, so we match against whitespace-stripped text.
function detectSections(pageTexts, chapterCount) {
  // Lower-cased so a stray text-transform on the marker's container can't
  // hide it from the lower-case [[ch:N]] / [[toc]] / [[closing]] needles.
  const stripped = pageTexts.map(t => t.replace(/\s+/g, '').toLowerCase());
  const findPage = needle => {
    const i = stripped.findIndex(t => t.includes(needle));
    return i === -1 ? null : i + 1; // 1-indexed
  };
  const chapterStart = {};
  for (let n = 1; n <= chapterCount; n++) chapterStart[n] = findPage(`[[ch:${n}]]`);
  return {
    tocPage: findPage('[[toc]]'),
    closingPage: findPage('[[closing]]'),
    chapterStart,
    total: pageTexts.length,
  };
}

// Map every printed page to its running-header text (or null for the cover).
function computePageLabels(sections, tocItems) {
  const { tocPage, closingPage, chapterStart, total } = sections;
  const out = new Array(total + 1).fill(null);
  const firstChapter = chapterStart[1] || closingPage || (total + 1);
  for (let p = 2; p <= total; p++) {
    if (closingPage && p >= closingPage) { out[p] = 'අවසන් වදන්'; continue; }
    if (p < firstChapter) { out[p] = 'පටුන'; continue; }
    let ch = null;
    for (let n = tocItems.length; n >= 1; n--) {
      if (chapterStart[n] && p >= chapterStart[n]) { ch = n; break; }
    }
    out[p] = ch ? tocItems[ch - 1].title : 'පටුන';
  }
  return out;
}

// Render each unique header label to a tight, transparent PNG with Chrome —
// the only thing on this box that shapes Sinhala correctly.
async function renderLabelImages(browser, labels) {
  const unique = [...new Set(labels.filter(Boolean))];
  if (!unique.length) return {};
  const rows = unique.map((txt, i) =>
    `<div class="row"><span class="lbl" id="lbl-${i}">${escHtml(txt)}</span></div>`).join('\n');
  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Sinhala:wght@500&display=swap');
  html,body { margin:0; padding:0; background:transparent; }
  .row { display:block; }
  .lbl {
    display:inline-block;
    font-family:'Noto Sans Sinhala',sans-serif;
    font-weight:500;
    font-size:30px;
    letter-spacing:1.2px;
    color:#8a5052;
    padding:6px 14px;
    white-space:nowrap;
  }
</style></head><body>${rows}</body></html>`;

  const page = await browser.newPage();
  const out = {};
  try {
    await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 400));
    for (let i = 0; i < unique.length; i++) {
      const el = await page.$('#lbl-' + i);
      out[unique[i]] = await el.screenshot({ omitBackground: true, type: 'png' });
    }
  } finally {
    await page.close();
  }
  return out;
}

// Stamp running headers (images) + footer page numbers (digits) onto the
// rendered body PDF. Page 1 (the cover) is left clean.
async function stampHeadersFooters(basePdfPath, outPdf, { pageLabels, labelImages }) {
  const pdf = await PDFDocument.load(await fs.readFile(basePdfPath));
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  const embedded = {};
  for (const [txt, buf] of Object.entries(labelImages)) {
    embedded[txt] = await pdf.embedPng(buf);
  }

  const pages = pdf.getPages();
  for (let i = 0; i < pages.length; i++) {
    const pageNo = i + 1;
    if (pageNo === 1) continue; // clean cover
    const p = pages[i];
    const { width, height } = p.getSize();

    // footer — page number, centred
    const numStr = String(pageNo);
    const size = 9;
    p.drawText(numStr, {
      x: (width - font.widthOfTextAtSize(numStr, size)) / 2,
      y: 12 * MM,
      size, font, color: rgb(0.42, 0.22, 0.23),
    });

    // header — chapter / section name as an image, centred in the top margin
    const label = pageLabels[pageNo];
    const img = label && embedded[label];
    if (img) {
      const targetH = 3.4 * MM;
      const drawW = (img.width / img.height) * targetH;
      p.drawImage(img, {
        x: (width - drawW) / 2,
        y: height - 16 * MM,
        width: drawW,
        height: targetH,
      });
    }
  }
  const bytes = await pdf.save();
  await fs.writeFile(outPdf, bytes);
  return bytes.length;
}

// ----------------------------------------------------------- entry point --

// renderPdf({ meta, chapters, jobDir, outPdf }) → { path, bytes }
async function renderPdf({ meta, chapters, jobDir, outPdf }) {
  const tocItems = chapters.filter(c => c.id !== 'cover');
  const chapterCount = tocItems.length;

  const profileDir = path.join(jobDir, '.chrome-profile');
  await fs.mkdir(profileDir, { recursive: true });
  const browser = await puppeteer.launch({ ...LAUNCH_OPTS, userDataDir: profileDir });

  const pass1Pdf = path.join(jobDir, '_pass1.pdf');
  const pass1Html = path.join(jobDir, '_pass1.html');
  const basePdf = path.join(jobDir, '_base.pdf');
  try {
    // pass 1 — learn the pagination
    await renderHtmlToPdf(browser, buildReportHtml({ meta, chapters }), pass1Html, pass1Pdf);
    const sections1 = detectSections(await pdfPageTexts(pass1Pdf), chapterCount);

    const tocPageNumbers = {};
    for (let n = 1; n <= chapterCount; n++) {
      if (sections1.chapterStart[n]) tocPageNumbers['ch-' + n] = sections1.chapterStart[n];
    }
    const missing = [];
    for (let n = 1; n <= chapterCount; n++) {
      if (!sections1.chapterStart[n]) missing.push(n);
    }
    if (missing.length) {
      console.warn(`[render] could not locate chapter markers: ${missing.join(', ')}`);
    }

    // pass 2 — final body with TOC page numbers + clickable links
    await renderHtmlToPdf(
      browser,
      buildReportHtml({ meta, chapters, tocPageNumbers }),
      path.join(jobDir, 'report.html'),
      basePdf,
    );

    // re-detect on pass 2 for accurate header stamping
    const sections2 = detectSections(await pdfPageTexts(basePdf), chapterCount);
    const pageLabels = computePageLabels(sections2, tocItems);
    const labelImages = await renderLabelImages(browser, pageLabels);

    const bytes = await stampHeadersFooters(basePdf, outPdf, { pageLabels, labelImages });
    // Per-chapter page ranges, derived from the same marker detection used
    // above. Persisted on the job so the admin's per-chapter download can
    // slice the PDF without re-running pdftotext.
    const chapterRanges = (() => {
      const closing = sections2.closingPage;
      const total = sections2.total;
      const starts = [];
      for (let n = 1; n <= chapterCount; n++) starts.push(sections2.chapterStart[n] || null);
      return tocItems.map((c, i) => {
        const n = i + 1;
        const startPage = starts[i] || null;
        let endPage = null;
        if (startPage) {
          for (let m = i + 1; m < tocItems.length; m++) {
            if (starts[m]) { endPage = starts[m] - 1; break; }
          }
          if (endPage == null && closing) endPage = closing - 1;
          if (endPage == null) endPage = total;
          if (endPage < startPage) endPage = startPage;
        }
        return { n, id: c.id, title: c.title, startPage, endPage };
      });
    })();
    return { path: outPdf, bytes, chapterRanges };
  } finally {
    await browser.close();
    // drop scratch artefacts; keep report.html for debugging
    await Promise.all([
      fs.rm(pass1Pdf, { force: true }),
      fs.rm(pass1Html, { force: true }),
      fs.rm(basePdf, { force: true }),
      fs.rm(profileDir, { recursive: true, force: true }),
    ].map(p => p.catch(() => {})));
  }
}

module.exports = { renderPdf };
