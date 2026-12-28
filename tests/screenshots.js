// Saves screenshots of the real page to docs/screenshots/: phone (360 px) and
// desktop, light and dark. Run with: npm run screenshots
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { INDEX, ROOT } = require('./helpers/page-source');

const OUT = path.join(ROOT, 'docs', 'screenshots');
const SIZES = {
  phone: { width: 360, height: 740 },
  desktop: { width: 1280, height: 800 },
};

const tap = (page, selector) => page.click(selector, { force: true });

// Each shot: a name and the taps that lead to it from a first visit.
const SHOTS = {
  'first-visit': async () => {},
  'five-tickets': async page => {
    await page.click('#games button[data-game="6-58"]');
    for (let i = 0; i < 4; i++) await tap(page, '#more');
    await page.click('#copy');
    await page.click('#how summary');
  },
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [device, viewport] of Object.entries(SIZES)) {
    for (const colorScheme of ['light', 'dark']) {
      for (const [shot, steps] of Object.entries(SHOTS)) {
        const context = await browser.newContext({ viewport, colorScheme, deviceScaleFactor: 2, permissions: ['clipboard-write'] });
        const page = await context.newPage();
        await page.goto(pathToFileURL(INDEX).href);
        await steps(page);
        await page.waitForTimeout(300);
        const file = `${device}-${colorScheme}-${shot}.png`;
        await page.screenshot({ path: path.join(OUT, file), fullPage: true });
        console.log(`docs/screenshots/${file}`);
        await context.close();
      }
    }
  }

  // The chart on its own, for the README.
  const context = await browser.newContext({ viewport: { width: 760, height: 900 }, colorScheme: 'light', deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(pathToFileURL(INDEX).href);
  await page.click('#games button[data-game="6-58"]');
  await page.click('#how summary');
  await page.waitForTimeout(300);
  await page.locator('.chart').screenshot({ path: path.join(OUT, 'model-chart.png') });
  console.log('docs/screenshots/model-chart.png');
  await context.close();

  await browser.close();
})();
