// afterPack hook — stamp the app icon onto the packed Tharusikuru.exe with
// rcedit. We keep electron-builder's `signAndEditExecutable: false` (enabling it
// pulls in winCodeSign, which fails to extract without Windows Developer Mode),
// so the exe icon is set here instead. Runs after packing, before NSIS bundles
// the exe into the installer, so the installed app + taskbar show the logo.
'use strict';
const path = require('node:path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const _mod = require('rcedit');
  // v4 exports a function; v5 is ESM exposing a named `rcedit` export.
  const rcedit = typeof _mod === 'function' ? _mod : (_mod.rcedit || _mod.default);
  const name = context.packager.appInfo.productFilename; // "Tharusikuru"
  const exe = path.join(context.appOutDir, `${name}.exe`);
  const icon = path.join(__dirname, 'build', 'icon.ico');
  await rcedit(exe, { icon });
  console.log(`  • afterPack: set icon on ${name}.exe`);
};
