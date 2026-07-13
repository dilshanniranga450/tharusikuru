#!/usr/bin/env bash
# bundle-app.sh — assemble the desktop payload from the live astro-saas tree.
#
# Produces (all consumed by electron-builder extraResources, see package.json):
#   app/      the astro-saas server app, single-tenant, DELICENSED for the
#             open-source build (via strip-licensing.js), NO secrets
#   backend/  the engine modules app/ requires via ../../backend/* — the real
#             vedic/porondam engine AND the full AI report pipeline
#             (backend/report/*), plus its npm deps (pdf-lib, puppeteer) and a
#             Chromium downloaded into backend/chromium. See docs/REPORTS.md.
#             (Reports run locally now; the old license report-proxy is gone.)
#   sweph/app.py  the .com sweph sidecar fork (python runtime added by
#             build-sweph.sh into sweph/python/)
#
# Secrets that must NEVER be in the output: reports.env (DeepSeek/Replicate/
# Payhip keys), data/license-keypair (token-signing private key), tenant data.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SRC=/var/www/saas/astro-saas
BACKEND_SRC=/var/www/saas/backend
APP="$HERE/server-app"
BK="$HERE/backend"

echo "── app/ (rsync, secrets + tenant data excluded)"
mkdir -p "$APP"
rsync -a --delete \
  --exclude node_modules \
  --exclude data \
  --exclude reports.env \
  --exclude sweph-sidecar \
  --exclude test \
  --exclude docs \
  --exclude scripts \
  --exclude client-src \
  --exclude '*.bak*' \
  --exclude '*.docx' \
  --exclude '*.pdf' \
  --exclude pdfs.zip \
  --exclude featureslist.txt \
  "$SRC/" "$APP/"

echo "── read-only content the app loads relative to itself"
mkdir -p "$APP/data/report-samples"
rsync -a --delete --delete-excluded --exclude progress.jsonl "$SRC/data/learn/" "$APP/data/learn/"
rsync -a --delete "$SRC/data/i18n/"  "$APP/data/i18n/"

echo "── strip desktop licensing from the server-app COPY (open-source build)"
# Removes the license gate / credit system / /license + /admin/licenses routes
# from the copied server-app only — your live astro-saas source is untouched.
# Also lazy-loads the heavy report modules so the app boots without puppeteer.
# Aborts the build (set -e) if any licensing marker survives the strip.
node "$HERE/strip-licensing.js" "$APP"

echo "── production node_modules (ejs + express only)"
(cd "$APP" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)

echo "── vendored backend engine (real modules)"
mkdir -p "$BK/report"
for f in vedic.js transits.js porondam.js yogas.js nakshatra-meta.js panchang.js; do
  cp "$BACKEND_SRC/$f" "$BK/$f"
done

echo "── real AI report pipeline (backend/report/*, GPL)"
# Copy every report module + its assets, but NOT the server worker (the desktop
# has its own in server-app/lib/reports/jobs.js), the tests, or the dev helper.
rsync -a --delete \
  --exclude '__tests__' \
  --exclude jobs.js \
  --exclude chapter-extract.js \
  --exclude make-preview-overlays.js \
  "$BACKEND_SRC/report/" "$BK/report/"

echo "── report engine package.json + puppeteer cache config"
cat > "$BK/package.json" <<'JSON'
{
  "name": "tharusikuru-report-engine",
  "version": "1.0.0",
  "private": true,
  "description": "Vedic chart + AI report generation engine, bundled into the Tharusikuru desktop app (resources/backend).",
  "license": "GPL-3.0-or-later",
  "main": "report/writer.js",
  "dependencies": {
    "pdf-lib": "^1.17.1",
    "puppeteer": "^24.43.1"
  }
}
JSON
cat > "$BK/.puppeteerrc.cjs" <<'CJS'
const { join } = require('node:path');
module.exports = { cacheDirectory: join(__dirname, 'chromium') };
CJS

echo "── install report engine deps (downloads Chromium into backend/chromium)"
(cd "$BK" && npm install --omit=dev --no-audit --no-fund --loglevel=error)

echo "── sweph sidecar source"
mkdir -p "$HERE/sweph"
cp "$SRC/sweph-sidecar/app.py" "$HERE/sweph/app.py"

echo "── guard: no secrets in the payload"
if [ -e "$APP/reports.env" ] || [ -e "$APP/data/license-keypair" ] \
   || find "$APP/data" -name '*.jsonl' | grep -q .; then
  echo "FATAL: secret/tenant material found in app/ — aborting" >&2; exit 1
fi
grep -RIl "PAYHIP_PRODUCT_SECRET_KEY=\|DEEPSEEK_API_KEY=\|REPLICATE_API_TOKEN=" "$APP" "$BK" "$HERE/sweph" 2>/dev/null \
  && { echo "FATAL: secret value leaked into payload" >&2; exit 1; }

echo "OK: server-app/ backend/ sweph/app.py ready"
du -sh "$APP" "$BK"
