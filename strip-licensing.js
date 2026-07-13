#!/usr/bin/env node
// strip-licensing.js — remove the desktop-edition licensing / monetization code
// from a freshly-bundled server-app (a copy of the licensed astro-saas), so the
// open-source desktop build ships no license gate, credit system, /license
// endpoints, or /admin/licenses UI. Also lazy-loads the heavy report modules so
// the server boots without puppeteer/pdf-lib installed.
//
// Your LIVE SaaS source is untouched — this edits only the build copy. It is
// called by bundle-app.sh after the astro-saas → server-app rsync.
//
//   Usage: node strip-licensing.js <server-app-dir>
//
// Design: best-effort anchored edits (a missing anchor just warns, so re-running
// on already-stripped code is a no-op), then a HARD verification pass — if any
// licensing marker survives, exit non-zero so the build FAILS rather than
// silently shipping licensing code.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const APP = process.argv[2];
if (!APP || !fs.existsSync(APP)) {
  console.error('usage: node strip-licensing.js <server-app-dir>');
  process.exit(2);
}

let warnings = 0;
const warn = (m) => { warnings++; console.warn('  [skip] ' + m); };
const read = (rel) => fs.readFileSync(path.join(APP, rel), 'utf8');
const write = (rel, s) => fs.writeFileSync(path.join(APP, rel), s);
const exists = (rel) => fs.existsSync(path.join(APP, rel));

// Start of the line containing index i.
function lineStart(s, i) { const n = s.lastIndexOf('\n', i - 1); return n === -1 ? 0 : n + 1; }

function del(rel) {
  const p = path.join(APP, rel);
  if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); console.log('  [del]  ' + rel); }
  else warn('already absent: ' + rel);
}

// Remove whole lines from the `start` anchor's line up to (exclusive) the
// `end` anchor's line.
function cutBetween(s, start, end, label) {
  const i = s.indexOf(start);
  if (i === -1) { warn(label + ' (start anchor absent)'); return s; }
  const j = s.indexOf(end, i);
  if (j === -1) { warn(label + ' (end anchor absent)'); return s; }
  console.log('  [cut]  ' + label);
  return s.slice(0, lineStart(s, i)) + s.slice(lineStart(s, j));
}

// Remove whole lines from the `start` anchor's line through the line that
// contains `endLine` (inclusive).
function cutInclusive(s, start, endLine, label) {
  const i = s.indexOf(start);
  if (i === -1) { warn(label + ' (start anchor absent)'); return s; }
  const k = s.indexOf(endLine, i);
  if (k === -1) { warn(label + ' (end anchor absent)'); return s; }
  let e = s.indexOf('\n', k + endLine.length);
  e = e === -1 ? s.length : e + 1;
  console.log('  [cut]  ' + label);
  return s.slice(0, lineStart(s, i)) + s.slice(e);
}

function removeLineContaining(s, substr, label) {
  const i = s.indexOf(substr);
  if (i === -1) { warn(label + ' (absent)'); return s; }
  const ls = lineStart(s, i);
  let le = s.indexOf('\n', i); le = le === -1 ? s.length : le + 1;
  console.log('  [del-line] ' + label);
  return s.slice(0, ls) + s.slice(le);
}

function replaceOnce(s, from, to, label) {
  const i = s.indexOf(from);
  if (i === -1) { warn(label + ' (absent)'); return s; }
  console.log('  [edit] ' + label);
  return s.slice(0, i) + to + s.slice(i + from.length);
}

console.log('strip-licensing: ' + APP);

// 1) delete licensing-only files
del('lib/licensing.js');
del('lib/payhip.js');
del('views/admin/licenses.ejs');

// 2) app.js — requires + route sections
if (exists('app.js')) {
  let a = read('app.js');
  a = removeLineContaining(a, "const licensing = require('./lib/licensing');", 'app.js: licensing require');
  a = removeLineContaining(a, "const payhip = require('./lib/payhip');", 'app.js: payhip require');
  a = cutBetween(a, '// ── Desktop-edition licensing API (public)', '// ── Free public access', 'app.js: license API section');
  a = cutInclusive(a, '// Desktop edition: report generation needs server-only API keys, so route the',
    'desktopMode.mountReportProxy(app, { render });', 'app.js: report-proxy mount');
  a = cutBetween(a, '// ── Desktop licenses (admin)', '// ── invoices', 'app.js: admin licenses routes');
  write('app.js', a);
} else warn('app.js absent');

// 3) lib/db.js — licenses collection entry
if (exists('lib/db.js')) {
  let d = read('lib/db.js');
  d = cutInclusive(d, '// Desktop-edition licensing: one row per issued license key',
    "licenses:     'licenses.jsonl',", 'db.js: licenses collection');
  write('lib/db.js', d);
}

// 4) lib/desktop-mode.js — drop the report proxy + fix exports
if (exists('lib/desktop-mode.js')) {
  let m = read('lib/desktop-mode.js');
  m = cutBetween(m, '// ── report proxy', 'module.exports', 'desktop-mode.js: report proxy');
  m = replaceOnce(m,
    'module.exports = { autoLogin, mountReportProxy, ensureLocalAstrologer, LOCAL_EMAIL };',
    'module.exports = { autoLogin, ensureLocalAstrologer, LOCAL_EMAIL };', 'desktop-mode.js: exports');
  write('lib/desktop-mode.js', m);
}

// 5) views/layout.ejs — remove the Licenses admin nav link
if (exists('views/layout.ejs')) {
  let l = read('views/layout.ejs');
  l = removeLineContaining(l, 'href="/astro/admin/licenses"', 'layout.ejs: licenses nav link');
  write('views/layout.ejs', l);
}

// 6) views/reports/index.ejs — remove the report-credit counter block
if (exists('views/reports/index.ejs')) {
  let r = read('views/reports/index.ejs');
  r = cutInclusive(r, '<%# Report-credit counter for the licensed desktop edition', '</script>', 'reports/index.ejs: credit counter');
  write('views/reports/index.ejs', r);
}

// 7) lib/reports/jobs.js — lazy-load the heavy report modules so the server
//    boots (and charts work) even without puppeteer/pdf-lib installed.
if (exists('lib/reports/jobs.js')) {
  let j = read('lib/reports/jobs.js');
  const eager =
    "const { renderPdf } = require('../../../backend/report/render.js');\n" +
    "const { buildPreview, readablePagesFor } = require('../../../backend/report/preview.js');";
  const lazy =
    '// render.js (puppeteer + pdf-lib) and preview.js (pdf-lib) load lazily so the\n' +
    '// embedded server boots — and charts + every other tool keep working — even\n' +
    "// without the report engine's deps or a bundled Chromium. A report job then\n" +
    '// fails at generation time, not at startup.\n' +
    "const renderPdf = (...a) => require('../../../backend/report/render.js').renderPdf(...a);\n" +
    "const buildPreview = (...a) => require('../../../backend/report/preview.js').buildPreview(...a);\n" +
    "const readablePagesFor = (...a) => require('../../../backend/report/preview.js').readablePagesFor(...a);";
  j = replaceOnce(j, eager, lazy, 'jobs.js: lazy report requires');
  write('lib/reports/jobs.js', j);
}

// 8) HARD verification — fail loudly if any licensing marker survives.
const RESIDUAL = [
  { rel: 'app.js', pats: ["require('./lib/licensing')", "require('./lib/payhip')", '/license/activate', "'/admin/licenses'", 'licenseReportCredits', 'mountReportProxy'] },
  { rel: 'lib/desktop-mode.js', pats: ['mountReportProxy'] },
  { rel: 'lib/db.js', pats: ["'licenses.jsonl'"] },
];
let residual = 0;
for (const { rel, pats } of RESIDUAL) {
  if (!exists(rel)) continue;
  const s = read(rel);
  for (const p of pats) if (s.includes(p)) { console.error('  [FAIL] residual ' + JSON.stringify(p) + ' in ' + rel); residual++; }
}
for (const f of ['lib/licensing.js', 'lib/payhip.js', 'views/admin/licenses.ejs']) {
  if (exists(f)) { console.error('  [FAIL] not deleted: ' + f); residual++; }
}

if (residual) { console.error('strip-licensing: ' + residual + ' residual marker(s) — FAILED'); process.exit(1); }
console.log('strip-licensing: OK (' + warnings + ' anchor(s) already absent)');
