# තරු සිකුරු — Tharusikuru Desktop

Open-source Windows desktop edition of **Tharusikuru**, a Sinhala/English Vedic
astrology app. It is an Electron shell that runs a local Express server and a
bundled Swiss-Ephemeris engine, so charts and the astrology tools work **fully
offline** — no account, no activation, no internet required.

## Features

- **Vedic charts** computed locally with a bundled Swiss-Ephemeris sidecar
  (Moshier fallback — no large ephemeris data files needed).
- Panchanga, porondam (compatibility), dashas, transits/gochara, muhurta,
  remedies, and other traditional tools.
- A learning **School** with many lesson modules.
- Sinhala-first UI with an English toggle, plus a **Singlish → Sinhala** typing
  helper.
- Runs single-tenant on the desktop (`DESKTOP_MODE`) — opens straight to the
  workdesk.

## Status

This is the **open-source** edition. The previous releases were single-machine
licensed; that licensing has been removed and the app now runs freely.

**AI-generated PDF reports** are bundled but need setup — your own DeepSeek /
Replicate API keys plus a Chromium (via `npm install` in `backend/`) and a
Poppler `pdftotext`. Everything else works with no setup. See
[docs/REPORTS.md](docs/REPORTS.md).

## Build & run

See [BUILD.md](BUILD.md). In short:

```bash
npm install
npm start        # dev run
npm run dist     # build the Windows installer
```

> Note: the `server-app/` (the astro-saas web app) and `sweph/` (the sidecar +
> embeddable Python) directories are populated at build time and are not tracked
> in git — a fresh clone has the Electron shell but not those two. See BUILD.md.

## License

Licensed under the **GNU General Public License v3.0 or later** (GPL-3.0-or-later).
See the `LICENSE` file for the full text.

Bundled third-party components keep their own licenses — notably the Swiss
Ephemeris, which is dual-licensed (AGPL / commercial) by Astrodienst AG;
review its terms for your distribution.
