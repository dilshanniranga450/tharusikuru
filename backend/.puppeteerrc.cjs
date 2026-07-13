// Install & resolve Chromium inside this package (backend/chromium) instead of
// the global ~/.cache/puppeteer, so `npm install` here drops the browser where
// electron-builder can bundle it (extraResources copies all of backend/ →
// resources/backend/). main.js then points PUPPETEER_EXECUTABLE_PATH at it.
const { join } = require('node:path');

module.exports = {
  cacheDirectory: join(__dirname, 'chromium'),
};
