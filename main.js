// main.js — Electron main process for the Tharusikuru desktop edition.
//
// Flow on launch:
//   1. Point the embedded app's data store at the per-user folder.
//   2. Boot the bundled astro-saas app on a random localhost port and open it
//      in the main window.
//
// This is the open-source edition: there is no license gate — the app runs
// freely. Charts are computed locally by the bundled Swiss-Ephemeris sidecar.
// AI report generation needs your own LLM / image API keys (see docs/REPORTS.md);
// provide them via <userData>/config.json and they are exposed to the bundled
// report worker as env vars.

'use strict';

const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { spawn } = require('node:child_process');

const embed = require('./embed-server');

let mainWindow = null;
let serverInfo = null;
let swephChild = null;

// ── bundled Swiss-Ephemeris sidecar (charts run fully locally) ──────
// resources/sweph holds the .com fork of sweph-sidecar/app.py plus a Windows
// embeddable Python with flask + pyswisseph preinstalled (see build-sweph.sh).
// We spawn it on a free port and point BOTH engine env vars at it (the fork's
// /positions is a byte-compatible superset of the shared sidecar's).
function swephDir() {
  if (process.env.SWEPH_DIR) return process.env.SWEPH_DIR;
  if (process.resourcesPath) return path.join(process.resourcesPath, 'sweph');
  return path.join(__dirname, 'sweph');
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
    srv.on('error', reject);
  });
}

async function startSweph() {
  const dir = swephDir();
  const winPy = path.join(dir, 'python', 'python.exe');
  // python.exe in the packaged build; system python3 for dev runs elsewhere.
  const cmd = fs.existsSync(winPy) ? winPy : (process.platform === 'win32' ? null : 'python3');
  if (!cmd) { console.error('[sweph] bundled python missing:', winPy); return null; }
  const port = await freePort();
  // Sidecar stdout/stderr go to userData/sweph.log — the only place a Python
  // traceback is visible when the packaged app fails to start the engine.
  //
  // IMPORTANT: never give the child 'ignore' (NUL) for stdout. On Windows NUL is
  // a character device, so the embeddable Python sees isatty()==True and click
  // (via Flask's startup banner) tries `import colorama`, which isn't bundled —
  // the sidecar then dies before binding its port and every chart shows
  // "fetch failed". A real file fd (or a pipe) is not a tty, so it boots fine.
  const logPath = path.join(app.getPath('userData'), 'sweph.log');
  let stdout = 'pipe'; // safe default: a pipe is not a tty (and we drain it below)
  try {
    const logFd = fs.openSync(logPath, 'a');
    fs.writeSync(logFd, `\n── sweph start ${new Date().toISOString()} cmd=${cmd} port=${port}\n`);
    stdout = logFd;
  } catch (e) { console.error('[sweph] cannot open log, falling back to piped stdio', e); }
  swephChild = spawn(cmd, [path.join(dir, 'app.py')], {
    cwd: dir,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', stdout, stdout],
    windowsHide: true,
  });
  // If we fell back to a pipe, drain it so the child never blocks on a full buffer.
  if (stdout === 'pipe') {
    swephChild.stdout?.on('data', () => {});
    swephChild.stderr?.on('data', () => {});
  }
  swephChild.on('error', (e) => console.error('[sweph] spawn failed', e));
  swephChild.on('exit', (code) => { if (code) console.error('[sweph] exited', code); });
  const base = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 60; i++) { // wait ≤12s for /health; charts error until it's up
    try { const r = await fetch(base + '/health'); if (r.ok) { up = true; break; } } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!up && typeof stdout === 'number') fs.writeSync(stdout, `── /health never came up on ${base}\n`);
  process.env.SWEPH_SIDECAR_URL = base;     // backend/vedic.js + lib/transits.js
  process.env.COM_SWEPH_SIDECAR_URL = base; // lib/engine/vedic.js, gochara, transit_finder
  return base;
}

// ── optional user configuration ─────────────────────────────────────
// Report generation (AI narration + illustration) needs your own API keys; this
// open-source build ships no keys. Read <userData>/config.json and expose any
// keys as the env vars the bundled report worker reads. Absent/partial config is
// fine — the app runs; report generation stays disabled until keys are present.
// See docs/REPORTS.md for the config.json shape and how to plug in the pipeline.
function loadDesktopConfig() {
  try {
    const p = path.join(app.getPath('userData'), 'config.json');
    if (!fs.existsSync(p)) return;
    const cfg = JSON.parse(fs.readFileSync(p, 'utf8')) || {};
    const map = {
      DEEPSEEK_API_KEY: cfg.deepseekApiKey,
      REPLICATE_API_TOKEN: cfg.replicateApiToken,
      OPENAI_API_KEY: cfg.openaiApiKey,
    };
    for (const [k, v] of Object.entries(map)) {
      if (v && !process.env[k]) process.env[k] = String(v);
    }
  } catch (e) { console.error('[config] failed to load desktop config', e); }
}

// Point the report pipeline at the native binaries bundled into the packaged
// app so AI-report PDF generation works:
//   • Chromium — installed by puppeteer into resources/backend/chromium at build
//     time (via backend/.puppeteerrc.cjs cacheDirectory); the chrome.exe is
//     located here and exported as PUPPETEER_EXECUTABLE_PATH.
//   • pdftotext / pdftoppm (Poppler) — resources/poppler/bin/*.exe; render.js
//     reads PDFTOTEXT_PATH (required), preview.js reads PDFTOPPM_PATH (optional).
//   • magick (ImageMagick) — resources/imagemagick/magick.exe if present
//     (optional; only the blurred locked-preview needs it).
// In a dev run (unpackaged) these stay unset: puppeteer uses its own downloaded
// Chromium and the binaries resolve from PATH. See docs/REPORTS.md.
function configureReportBinaries() {
  if (!process.resourcesPath) return; // dev run — use system/CLI tooling
  const res = process.resourcesPath;
  const setIfExists = (envVar, file) => {
    try { if (fs.existsSync(file) && !process.env[envVar]) process.env[envVar] = file; }
    catch (e) { console.error(`[reports] ${envVar} lookup failed`, e); }
  };
  try {
    const cacheDir = path.join(res, 'backend', 'chromium');
    if (fs.existsSync(cacheDir)) {
      process.env.PUPPETEER_CACHE_DIR = cacheDir;
      const chrome = findFileUnder(cacheDir, /chrome\.exe$/i, 6);
      if (chrome && !process.env.PUPPETEER_EXECUTABLE_PATH) process.env.PUPPETEER_EXECUTABLE_PATH = chrome;
    }
  } catch (e) { console.error('[reports] chromium lookup failed', e); }
  const popplerBin = path.join(res, 'poppler', 'bin');
  setIfExists('PDFTOTEXT_PATH', path.join(popplerBin, 'pdftotext.exe'));
  setIfExists('PDFTOPPM_PATH', path.join(popplerBin, 'pdftoppm.exe'));
  setIfExists('MAGICK_PATH', path.join(res, 'imagemagick', 'magick.exe'));
}

// Bounded depth-first search for the first file matching `re` under `dir`.
function findFileUnder(dir, re, maxDepth) {
  const stack = [[dir, 0]];
  while (stack.length) {
    const [d, depth] = stack.pop();
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isFile() && re.test(e.name)) return full;
      if (e.isDirectory() && depth < maxDepth) stack.push([full, depth + 1]);
    }
  }
  return null;
}

// ── online updates ──────────────────────────────────────────────────
// Checks the `publish` feed in package.json (latest.yml + the NSIS .exe +
// .blockmap). The user OPTS IN — we never download or install silently. Only
// runs in a packaged build (or when THARU_UPDATE_FEED is set, for staging
// tests). Progress/errors go to <userData>/update.log; a failed check (offline,
// 404) is silent to the user.
function setupAutoUpdate() {
  if (!app.isPackaged && !process.env.THARU_UPDATE_FEED) return;
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); }
  catch (e) { console.error('[update] electron-updater unavailable', e); return; }

  const log = (m) => {
    try { fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), `${new Date().toISOString()} ${m}\n`); }
    catch { /* best effort */ }
  };

  autoUpdater.autoDownload = false;          // ask first
  autoUpdater.autoInstallOnAppQuit = true;   // if downloaded, finish on next quit
  if (process.env.THARU_UPDATE_FEED) {
    autoUpdater.forceDevUpdateConfig = true;
    autoUpdater.setFeedURL({ provider: 'generic', url: process.env.THARU_UPDATE_FEED });
  }

  autoUpdater.on('error', (err) => log('error ' + (err && err.message)));
  autoUpdater.on('update-not-available', () => log('up to date'));

  autoUpdater.on('update-available', async (info) => {
    log('available ' + info.version);
    const { response } = await dialog.showMessageBox(mainWindow || null, {
      type: 'info',
      title: 'තරු සිකුරු — යාවත්කාලීනය',
      message: `අලුත් අනුවාදයක් (${info.version}) ලබා ගත හැක.`,
      detail: 'දැන් බාගත කර ස්ථාපනය කරන්නද? (අන්තර්ජාල සම්බන්ධතාවයක් අවශ්‍යයි.)',
      buttons: ['බාගත කරන්න', 'පසුව'],
      defaultId: 0, cancelId: 1, noLink: true,
    });
    if (response === 0) { log('download accepted'); autoUpdater.downloadUpdate().catch((e) => log('download error ' + (e && e.message))); }
    else { log('deferred by user'); }
  });

  autoUpdater.on('update-downloaded', async (info) => {
    log('downloaded ' + info.version);
    const { response } = await dialog.showMessageBox(mainWindow || null, {
      type: 'info',
      title: 'තරු සිකුරු — යාවත්කාලීනය',
      message: 'යාවත්කාලීනය බාගත විය.',
      detail: 'ස්ථාපනය සම්පූර්ණ කිරීමට යෙදුම නැවත ආරම්භ කරමු.',
      buttons: ['නැවත ආරම්භ කර ස්ථාපනය කරන්න', 'පසුව'],
      defaultId: 0, cancelId: 1, noLink: true,
    });
    if (response === 0) setImmediate(() => autoUpdater.quitAndInstall());
  });

  log('checking from=' + (process.env.THARU_UPDATE_FEED || 'release feed') + ' current=' + app.getVersion());
  autoUpdater.checkForUpdates().catch((e) => log('check error ' + (e && e.message)));
}

function createMainWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1280, height: 840, minWidth: 980, minHeight: 640,
    title: 'තරු සිකුරු',
    icon: path.join(__dirname, 'logo.jpg'),
    backgroundColor: '#f4e2af',
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  if (mainWindow.removeMenu) mainWindow.removeMenu();
  // Open external links (WhatsApp, etc.) in the system browser, not the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url) && !(serverInfo && url.startsWith(serverInfo.base))) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow' };
  });
  // Singlish→Sinhala typing helper: injected into every page load (runs in the
  // page's own world, so no server-app change / CSP issue). Read once.
  let singlishCode = '';
  try { singlishCode = fs.readFileSync(path.join(__dirname, 'singlish-inject.js'), 'utf8'); }
  catch (e) { console.error('[singlish] inject script missing', e); }
  if (singlishCode) {
    mainWindow.webContents.on('did-finish-load', () => {
      mainWindow.webContents.executeJavaScript(singlishCode, true).catch(() => {});
    });
  }
  mainWindow.loadURL(url);
}

async function boot() {
  process.env.ASTRO_DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.ASTRO_REPORTS_DIR = path.join(app.getPath('userData'), 'reports');
  process.env.DESKTOP_MODE = '1';
  loadDesktopConfig();
  configureReportBinaries();

  await startSweph(); // must precede embed.start(): engines read the env at require time
  serverInfo = await embed.start();
  createMainWindow(serverInfo.base + '/astro/');
  // Check for an online update a few seconds after the app is usable.
  setTimeout(setupAutoUpdate, 4000);
}

app.whenReady().then(boot).catch((e) => {
  console.error('boot failed', e);
  app.quit();
});

app.on('activate', () => { if (!mainWindow && serverInfo) createMainWindow(serverInfo.base + '/astro/'); });
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { try { if (swephChild) swephChild.kill(); } catch { /* already gone */ } });
