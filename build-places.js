// build-places.js — turn the GeoNames Sri Lanka dump into a compact bundled
// dataset for the offline place picker. Run:
//   node build-places.js <dir-with-LK.txt-and-admin1.txt>
// Produces places-lk.json (used by embed-server.js /api/places).
//
// GeoNames data is CC BY 4.0 — attribution is in places-lk.json ("_attribution")
// and surfaced in the app's about/credits. Regenerate when refreshing the data.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const dir = process.argv[2];
if (!dir) { console.error('usage: node build-places.js <dir>'); process.exit(1); }

const PROV = {
  '29': 'Central Province', '30': 'North Central Province', '32': 'North Western Province',
  '33': 'Sabaragamuwa Province', '34': 'Southern Province', '35': 'Uva Province',
  '36': 'Western Province', '37': 'Eastern Province', '38': 'Northern Province',
};
const provinces = [...new Set(Object.values(PROV))];
const provIdx = (code) => { const n = PROV[code]; return n ? provinces.indexOf(n) : -1; };

const rows = fs.readFileSync(path.join(dir, 'LK.txt'), 'utf8').split('\n');
const seen = new Set();
const places = [];
for (const line of rows) {
  if (!line) continue;
  const c = line.split('\t');
  if (c[6] !== 'P') continue;                 // populated places only
  const name = (c[1] || '').trim();
  if (!name) continue;
  const lat = Number(c[4]), lon = Number(c[5]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const pi = provIdx(c[10]);
  const pop = Number(c[14]) || 0;
  const key = name.toLowerCase() + '|' + pi;   // dedup same name+province (keep highest pop, seen first after sort)
  places.push({ name, pi, lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, pop, key });
}
// Sort by population desc so the picker ranks real towns above tiny hamlets;
// then dedup name+province keeping the most-populated.
places.sort((a, b) => b.pop - a.pop);
const out = [];
for (const p of places) {
  if (seen.has(p.key)) continue;
  seen.add(p.key);
  out.push([p.name, p.pi, p.lat, p.lon]);      // tuple: [name, provinceIndex, lat, lon]
}

const data = {
  _attribution: 'Place data © GeoNames (CC BY 4.0), https://www.geonames.org/',
  _generated: 'geonames LK dump',
  provinces,
  places: out,
};
const outPath = path.join(__dirname, 'places-lk.json');
fs.writeFileSync(outPath, JSON.stringify(data));
console.log('wrote', out.length, 'places ->', outPath,
  '(' + Math.round(fs.statSync(outPath).size / 1024) + ' KB)');
