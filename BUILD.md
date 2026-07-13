# Tharusikuru Desktop — build guide

Windows desktop edition: an Electron shell that runs the **astro-saas** server
locally (single-tenant, `DESKTOP_MODE=1`), computes charts with a bundled
Swiss-Ephemeris sidecar, and serves the astrology tools + School fully offline.
This is the open-source (GPLv3) edition — there is **no license gate**; the app
runs freely.

## Layout

```
main.js            Electron main process (window, sweph sidecar, embedded server)
embed-server.js    boots the bundled astro-saas Express app on a random localhost port
singlish-inject.js Singlish→Sinhala typing helper injected into every page
server-app/        the astro-saas Express app, shipped as resources/app  (build-populated)
backend/           engine modules (vedic/porondam/yogas/nakshatra-meta/panchang)
sweph/             Swiss-Ephemeris sidecar (app.py) + embeddable Python  (build-populated)
```

> **Note on `server-app/` and `sweph/`:** these are populated at build time from
> the upstream astro-saas source and the sidecar/Python bundle, and are **not
> tracked in git** (see `.gitignore`). A fresh clone contains the Electron shell
> but not these two directories — you must provide/generate them before building
> (see the bundle scripts below). If you are packaging the full app for release,
> keep your own copy of the astro-saas source and the sweph bundle.

## Prerequisites

- Node.js + npm
- For the Windows installer: `electron-builder` (installed via `npm install`)
- To (re)generate the sidecar: a way to fetch the Windows embeddable CPython +
  pyswisseph + Flask (see `build-sweph.sh`)

## Populate the bundle

```bash
./bundle-app.sh      # astro-saas → server-app/ + backend/ + sweph/app.py
./build-sweph.sh     # Windows embeddable Python + flask + pyswisseph → sweph/python/
```

`bundle-app.sh` copies your (licensed) astro-saas source, then runs
`strip-licensing.js` on the **copy** to remove the license gate, credit system,
and `/license` + `/admin/licenses` routes — your live SaaS source is untouched.
The strip is idempotent and **aborts the build** if any licensing marker
survives, so a delicensed desktop build is reproducible.

The sweph sidecar ships **no ephemeris data files**, so it uses the Moshier
fallback — identical numbers to the hosted sidecars, no large data blobs.

## Dev run

Full Electron app:

```bash
npm install
npm start
```

Or run just the embedded server (no Electron), pointing the engine env at a
locally running sidecar:

```bash
APP_DIR=$PWD/server-app DESKTOP_MODE=1 \
ASTRO_DATA_DIR=/tmp/dt/data ASTRO_REPORTS_DIR=/tmp/dt/reports \
SWEPH_SIDECAR_URL=http://127.0.0.1:5545 COM_SWEPH_SIDECAR_URL=http://127.0.0.1:5545 \
node -e "require('./embed-server').start().then(s => console.log(s.base))"
```

## Package the Windows installer

```bash
npm run dist     # electron-builder --win nsis  →  dist/Tharusikuru-Setup-<version>.exe
npm run pack     # electron-builder --dir       →  unpacked build, for quick testing
```

Building the NSIS installer on Linux needs wine; the electron-builder docker
image works well:

```bash
podman run --rm -v "$PWD":/project:Z \
  -v tharu-electron-cache:/root/.cache docker.io/electronuserland/builder:wine \
  bash -c "cd /project && node_modules/.bin/electron-builder --win nsis"
```

Notes:
- `server-app/` is shipped as `resources/app` (it is **not** named `app/`
  because electron-builder treats a top-level `app/` dir as a two-package
  project root).
- The app icon is stamped onto the exe in `afterPack.js` via rcedit
  (`win.signAndEditExecutable=false` avoids the winCodeSign dependency).
- Unsigned builds trigger SmartScreen ("unknown publisher"); users click
  *More info → Run anyway*. To sign, set `CSC_LINK` / `CSC_KEY_PASSWORD`.

## Reports

The AI report pipeline (narration + illustration + PDF) **is** bundled
(`backend/report/`), but it needs your own API keys plus some native tooling:

- `cd backend && npm install` — installs `puppeteer` (+ a Chromium into
  `backend/chromium/`) and `pdf-lib`.
- Put a Windows Poppler `bin/` (with `pdftotext.exe`) into `poppler/bin/` — see
  `poppler/README.md`.
- Provide `DEEPSEEK_API_KEY` (+ optional `REPLICATE_API_TOKEN`) via a
  `config.json` in the app's userData folder.

Full details, including the optional blurred-preview binaries and illustration
pool, are in [docs/REPORTS.md](docs/REPORTS.md). Charts and every other tool work
without any of this.

## Online updates

`main.js` checks the `publish` feed in `package.json` (electron-updater), opt-in
only — nothing downloads or installs silently. Point it elsewhere by editing the
`build.publish` URL, or disable it by removing the `setupAutoUpdate` call.

## Release checklist

1. Bump `version` in `package.json`.
2. Populate `server-app/` and `sweph/` (bundle scripts above).
3. Build the installer (electron-builder command above).
4. `sha256sum dist/Tharusikuru-Setup-*.exe` and publish the `.exe` +
   `latest.yml` + `.blockmap` to your update feed.
