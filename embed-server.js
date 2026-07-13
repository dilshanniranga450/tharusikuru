// embed-server.js — boot the existing astro-saas Express app INSIDE Electron,
// on a random localhost port, in single-tenant desktop mode.
//
// The whole server app (the /astro Router from astro-saas/app.js) is bundled as
// extraResources under resources/app (see package.json build.extraResources and
// BUILD.md). We require it and mount it exactly like astro-saas/server.js does,
// but bind to port 0 (the OS picks a free port) and only on loopback.
//
// Env contract (set by main.js before requiring the app):
//   ASTRO_DATA_DIR    → per-user JSONL store (app.getPath('userData')/data)
//   ASTRO_REPORTS_DIR → per-user report job store
//   DESKTOP_MODE=1    → app runs single-tenant (auto-login, no registration/admin)
//   SWEPH_SIDECAR_URL / COM_SWEPH_SIDECAR_URL → the bundled, locally-spawned chart engine

'use strict';

const path = require('node:path');
const express = require('express');

// In the packaged app this resolves to resources/app/app.js (the bundled
// astro-saas Router). In dev, point APP_DIR at ../astro-saas. The local
// payload dir is named server-app/ because electron-builder treats a project
// dir literally named app/ as the two-package-structure application root.
function appDir() {
  if (process.env.APP_DIR) return process.env.APP_DIR;
  // process.resourcesPath is set by Electron in a packaged build.
  if (process.resourcesPath) return path.join(process.resourcesPath, 'app');
  return path.join(__dirname, 'server-app');
}

// The place-picker typeahead hits a ROOT-level /api/places, which lives on the
// hosted server (outside the bundled /astro router) — absent in the desktop
// build, so the dropdowns used to 404. We answer SL places from a bundled
// GeoNames dataset (places-lk.json — offline, fast, and cleaner than the global
// API which mixes in same-named foreign cities), and fall back to the live API
// only when there's no Sri-Lankan match (e.g. a client born abroad).
const PLACES_UPSTREAM = process.env.THARU_PLACES_API || 'https://tharusikuru.lk/api/places';

let _placesData = null;
function placesData() {
  if (!_placesData) {
    try { _placesData = require('./places-lk.json'); }
    catch (e) { console.error('[places] bundled dataset missing', e); _placesData = { provinces: [], places: [] }; }
  }
  return _placesData;
}
// Search the bundled SL dataset: prefix matches first (the array is population-
// sorted, so towns outrank hamlets), then substring matches. Same JSON shape as
// the live API.
function searchLocal(q) {
  const data = placesData();
  const s = q.toLowerCase();
  const pre = [], sub = [];
  for (const p of data.places) {
    if (!p || typeof p[0] !== 'string') continue;
    const n = p[0].toLowerCase();
    if (n.startsWith(s)) pre.push(p);
    else if (pre.length < 12 && n.indexOf(s) !== -1) sub.push(p);
  }
  return pre.concat(sub).slice(0, 12).map((p) => ({
    label: p[0], country: 'Sri Lanka', region: data.provinces[p[1]] || '',
    lat: p[2], lon: p[3], timezone: 'Asia/Colombo',
  }));
}
async function placesLive(req, res) {
  try {
    const u = new URL(PLACES_UPSTREAM);
    for (const [k, v] of Object.entries(req.query || {})) {
      if (typeof v === 'string') u.searchParams.set(k, v.slice(0, 200));
    }
    const r = await fetch(u, { headers: { Accept: 'application/json' } });
    const body = Buffer.from(await r.arrayBuffer());
    res.status(r.status).type(r.headers.get('content-type') || 'application/json').send(body);
  } catch (e) {
    res.status(502).json({ results: [] });
  }
}
function placesHandler(req, res) {
  const q = String((req.query && req.query.q) || '').trim();
  if (q.length < 2) return res.json({ results: [] });
  const local = searchLocal(q);
  if (local.length) return res.json({ results: local });
  return placesLive(req, res); // no SL match → global fallback (needs internet)
}

function start() {
  const astroRouter = require(path.join(appDir(), 'app.js'));
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  app.get('/', (req, res) => res.redirect('/astro/'));
  app.get('/api/places', placesHandler);
  // The bundled web app references /tharu_sikuru_logo.jpg as its favicon; that
  // file lives on the hosted server's public root (not the /astro router), so
  // serve our bundled logo for it.
  app.get('/tharu_sikuru_logo.jpg', (req, res) => {
    try { res.type('image/jpeg').send(require('node:fs').readFileSync(path.join(__dirname, 'logo.jpg'))); }
    catch (e) { res.status(404).end(); }
  });
  app.use('/astro', astroRouter);
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port, base: `http://127.0.0.1:${port}` });
    });
  });
}

module.exports = { start, appDir };
