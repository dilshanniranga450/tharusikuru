# AI reports (bring-your-own-key)

Charts, panchanga, porondam, dashas and every other tool work fully offline with
no configuration. **AI-generated PDF reports** are different: the pipeline is
bundled (`backend/report/`), but it needs **your own API keys** and some **native
tooling** (a Chromium via puppeteer + a Poppler `pdftotext`). There is no server
proxy and no usage metering in this edition — generation runs on the user's
machine with the user's keys.

## What the pipeline needs

**npm packages** (declared in `backend/package.json`, installed into
`backend/node_modules`):

- `puppeteer` — headless Chromium that renders the report HTML to PDF.
- `pdf-lib` — stamps page numbers / running headers onto the PDF.

**Native binaries:**

| Binary | Used by | Required? |
| --- | --- | --- |
| Chromium | `render.js` (via puppeteer) | **Yes** |
| `pdftotext` (Poppler) | `render.js` — reads pagination back for the TOC | **Yes** |
| `pdftoppm` (Poppler) | `preview.js` — rasterises the blurred "locked preview" | Optional* |
| `magick` (ImageMagick) | `preview.js` — blurs the locked preview | Optional* |

\* The worker wraps preview building in `try/catch`, so if `pdftoppm`/`magick`
are absent the **full report PDF still generates** — only the decorative blurred
preview is skipped. The OSS build has no report paywall, so these are optional.

**API keys** (see below): `DEEPSEEK_API_KEY` (narration) and, for AI
illustrations, `REPLICATE_API_TOKEN` (Flux). Report generation is therefore
**online** — which also means the template's web fonts (Noto Sinhala, Cinzel)
load at render time and get embedded into the saved PDF; no font bundling needed.

**Optional illustration pool:** `resources/data/report-images/<chapterId>/*.png`
(from the server's `data/report-images/`). If present, illustrations are reused
at ~zero cost; if absent, the pipeline falls back to a live Replicate/Flux render
(needs `REPLICATE_API_TOKEN`), or renders chapters without decorative images.

## Providing API keys (config.json)

`main.js` reads an optional JSON file from the app's per-user data directory on
startup and exposes the values as environment variables for the report worker.
Nothing is committed to the repo and no keys ship in the build.

Create `config.json` in the Electron **userData** folder (on Windows this is
typically `%APPDATA%\<app name>\` — the same folder that holds `sweph.log`):

```json
{
  "deepseekApiKey": "sk-...",
  "replicateApiToken": "r8_..."
}
```

| config.json key | environment variable | used for |
| --- | --- | --- |
| `deepseekApiKey` | `DEEPSEEK_API_KEY` | chapter narration (required for reports) |
| `replicateApiToken` | `REPLICATE_API_TOKEN` | Flux illustrations (optional) |
| `openaiApiKey` | `OPENAI_API_KEY` | reserved / future |

Only keys you set are exported, and an existing env var is never overwritten.
Extend the `map` in `loadDesktopConfig()` in `main.js` to add more.

## Building a release with reports enabled

1. **Install the engine deps + Chromium.** In `backend/`:
   ```bash
   cd backend && npm install
   ```
   `backend/.puppeteerrc.cjs` pins puppeteer's cache to `backend/chromium/`, so
   Chromium lands inside the folder that gets bundled. (On the server build,
   `bundle-app.sh` does this step for you.)

2. **Add Poppler.** Put a Windows Poppler build's `bin/` into `poppler/bin/`
   (must contain `pdftotext.exe` + its DLLs; `pdftoppm.exe` too if you want the
   preview). See `poppler/README.md`.

3. *(Optional)* Add `imagemagick/magick.exe` and copy `data/report-images/` in,
   plus matching `extraResources` entries, if you want the blurred preview and
   the pre-generated illustration pool.

4. Build normally (`npm run dist`). `extraResources` copies `backend/` (incl.
   `node_modules` + `chromium/`) and `poppler/` into `resources/`. At runtime
   `main.js` → `configureReportBinaries()` sets `PUPPETEER_EXECUTABLE_PATH`,
   `PDFTOTEXT_PATH`, `PDFTOPPM_PATH`, and `MAGICK_PATH` to the bundled binaries.

## Runtime wiring (how it resolves)

- `configureReportBinaries()` in `main.js` finds `chrome.exe` under
  `resources/backend/chromium` and points puppeteer at it; sets the Poppler /
  ImageMagick paths from `resources/poppler/bin` and `resources/imagemagick`.
- In a **dev run** (`npm start`, unpackaged) none of these are set: puppeteer
  uses the Chromium it downloaded into `backend/chromium`, and `pdftotext` etc.
  resolve from your `PATH`. So `cd backend && npm install` + a system Poppler is
  enough to generate reports in dev.

## If keys/binaries are missing

The app still runs — charts and all tools work. A report job simply fails at the
step whose dependency is missing (missing key → the narration/illustration call
throws; missing `pdftotext`/Chromium → the render step throws), and the job is
marked failed in the Readings screen.
