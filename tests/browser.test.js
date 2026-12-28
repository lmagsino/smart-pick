// Drives the real index.html, opened from disk (file://, no server), in Chromium.
const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, INDEX, readIndex } = require('./helpers/page-source');
const { setProblems } = require('./helpers/rules-oracle');
const { BANNED } = require('./helpers/banned');
const spec = require('./helpers/spec');

const PAGE_URL = pathToFileURL(INDEX).href;
const PHONE = { width: 360, height: 640 };
const DESKTOP = { width: 1280, height: 800 };
const STORAGE_KEY = 'smart-pick';
const MIN_TAP_TARGET_PX = 44;
const MIN_TEXT_PX = 12;
const SPEED_LIMIT_MS = 50;
const RAPID_PRESSES = 50;
const TICKET_LINE = /^\d\d(-\d\d){5}$/;
const CLIPBOARD = ['clipboard-read', 'clipboard-write'];
const TAB_ORDER = ['tab-picker', '6-42', '6-45', '6-49', '6-55', '6-58', 'fewer', 'more', 'generate', 'copy'];
const GAME_COUNT = 5;
const CONTROL_COUNT = GAME_COUNT + 4; // the games, −, +, Generate and Copy numbers
const TAB_COUNT = 2; // Pick numbers, How it works
const MIN_COLUMN_GAP = 8; // px between the text of neighbouring columns in the prize table

const idOf = game => game.label.replace('/', '-');
const gameById = id => spec.games.find(game => idOf(game) === id);
const gameButton = id => `#games button[data-game="${id}"]`;
const grouped = n => Math.round(n).toLocaleString('en-US');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

// Opens the page in a fresh browser profile and fails the test on any page error.
async function withPage({ init, ...contextOptions }, run) {
  const context = await browser.newContext({ viewport: PHONE, ...contextOptions });
  try {
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(PAGE_URL);
    await run({ page, context });
    assert.deepEqual(errors, [], 'page errors');
  } finally {
    await context.close();
  }
}

const readState = page => page.evaluate(() => ({
  game: document.querySelector('#games button[aria-pressed="true"]')?.dataset.game,
  pressed: document.querySelectorAll('#games button[aria-pressed="true"]').length,
  count: Number(document.querySelector('#count').textContent),
  rows: [...document.querySelectorAll('#result .ticket')].map(row => [...row.querySelectorAll('.ball')].map(ball => ball.textContent.trim())),
  live: document.querySelector('#live').textContent,
}));

function assertValidSet(state, id, count) {
  assert.equal(state.game, id, 'selected game');
  assert.equal(state.pressed, 1, 'exactly one game selected');
  assert.equal(state.count, count, 'ticket count shown');
  for (const row of state.rows) for (const ball of row) assert.match(ball, /^\d\d$/, 'two digits per ball');
  const lines = state.rows.map(row => row.map(Number));
  assert.deepEqual(setProblems(lines, gameById(id), count), []);
}

// Playwright won't click a button marked aria-disabled, but a visitor can: at the
// ends of the range − and + stay tappable and do nothing. `force` taps them anyway.
const tap = (page, selector) => page.click(selector, { force: true });

async function setCount(page, count) {
  for (let i = 0; i < 5; i++) await tap(page, '#fewer');
  for (let i = 1; i < count; i++) await tap(page, '#more');
}

// Clicks inside the page and reports what happened before the click's own task ended.
const clickAndWatch = (page, selector) => page.evaluate(sel => {
  const before = document.querySelector('#result .ticket');
  let randomCalls = 0;
  const real = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = buffer => { randomCalls++; return real(buffer); };
  document.querySelector(sel).click();
  delete crypto.getRandomValues;
  const after = document.querySelector('#result .ticket');
  return { randomCalls, replaced: after !== before && !before.isConnected };
}, selector);

const pageText = page => page.evaluate(() => {
  const copy = document.body.cloneNode(true);
  copy.querySelectorAll('script, style').forEach(node => node.remove());
  const attributes = [...document.querySelectorAll('[aria-label], [title], [alt], [placeholder]')]
    .flatMap(el => ['aria-label', 'title', 'alt', 'placeholder'].map(name => el.getAttribute(name) ?? ''));
  return [document.title, copy.textContent, ...attributes].join(' ').replace(/\s+/g, ' ');
});

const blockedStorage = {
  'reading localStorage throws': () => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  },
  'localStorage is missing': () => {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: undefined });
  },
  'saving throws (storage full)': () => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  },
  'reading throws': () => {
    Storage.prototype.getItem = () => { throw new DOMException('blocked', 'SecurityError'); };
  },
};

const blockedClipboard = {
  'the browser refuses': () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) } });
  },
  'there is no clipboard': () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  },
  'writeText throws': () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText() { throw new TypeError('not allowed'); } } });
  },
};

test('first visit opens on 6/42 with 1 ticket already showing', () => withPage({}, async ({ page }) => {
  assertValidSet(await readState(page), '6-42', 1);
  const names = await page.$$eval('#games button .game-label', els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(names, ['Lotto 6/42', 'Mega Lotto 6/45', 'Super Lotto 6/49', 'Grand Lotto 6/55', 'Ultra Lotto 6/58']);
  assert.deepEqual(names, spec.games.map(game => game.name));
  const sideBySide = await page.$$eval('#games button', rows => rows.map(row => {
    const name = row.querySelector('.game-label').getBoundingClientRect();
    const odds = row.querySelector('.game-odds').getBoundingClientRect();
    return odds.left >= name.right && odds.top < name.bottom && odds.bottom > name.top;
  }));
  assert.deepEqual(sideBySide, names.map(() => true), 'each name sits on one line with its odds at 360 px');
}));

test('the chances on screen match the tables in the spec and its changes for every game and ticket count', () => withPage({}, async ({ page }) => {
  for (const game of spec.games) {
    const id = idOf(game);
    const odds = spec.oneTicketOdds[game.label];
    await page.click('#tab-picker');
    await page.click(gameButton(id));
    assert.equal((await page.textContent(`${gameButton(id)} .game-odds`)).trim(), odds.jackpot, `${game.label} button`);

    for (let count = 1; count <= 5; count++) {
      await page.click('#tab-picker');
      await setCount(page, count);
      await page.click('#tab-how'); // where the chances are shown
      const shown = await page.evaluate(() => ({
        inView: ['#jackpot-chance', '#any-chance', '#any-percent', '#prizes'].every(selector => document.querySelector(selector).getClientRects().length > 0),
        jackpot: document.querySelector('#jackpot-chance').textContent.trim(),
        any: document.querySelector('#any-chance').textContent.trim(),
        percent: document.querySelector('#any-percent').textContent.trim(),
        prizes: [...document.querySelectorAll('#prizes tbody tr')].map(row => [
          row.dataset.match, row.querySelector('.prize').textContent.trim(), row.querySelector('.odds').textContent.trim(),
        ]),
      }));
      const where = `${game.label} × ${count}`;
      assert.equal(shown.inView, true, `${where}: the chances are in view`);
      assert.equal(shown.jackpot, `1 in ${grouped(game.combinations / count)}`, `${where} jackpot`);
      assert.equal(shown.percent, spec.anyPrize[game.label][count - 1], `${where} any prize`);
      const exact = await page.evaluate(([gameId, k]) => anyPrizeChance(GAMES.find(g => g.id === gameId), k), [id, count]);
      assert.equal(shown.any, `about 1 in ${grouped(1 / exact)}`, `${where} any prize, 1 in N`);
      // Only the 3-match prize is fixed. The other two are a typical share, so they are shown with "about".
      assert.deepEqual(shown.prizes, [3, 4, 5].map(m => [String(m), m === 3 ? game.prizes[m] : `about ${game.prizes[m]}`, odds[m]]), `${where} prize table`);
    }
  }
}));

test('changing the game shows a new set at once', () => withPage({}, async ({ page }) => {
  await setCount(page, 3);
  for (const id of ['6-49', '6-55', '6-58', '6-42']) {
    const click = await clickAndWatch(page, gameButton(id));
    assert.ok(click.replaced, `${id}: the old tickets were replaced in the same task as the click`);
    assert.ok(click.randomCalls >= 18, `${id}: new numbers were drawn`);
    assertValidSet(await readState(page), id, 3);
  }
}));

test('changing the ticket count shows a new set at once', () => withPage({}, async ({ page }) => {
  for (const [button, count] of [['#more', 2], ['#more', 3], ['#fewer', 2], ['#more', 3], ['#more', 4], ['#more', 5], ['#fewer', 4]]) {
    const click = await clickAndWatch(page, button);
    assert.ok(click.replaced, `${button} → ${count}: replaced in the same task as the click`);
    assert.ok(click.randomCalls >= 6 * count, `${button} → ${count}: new numbers were drawn`);
    assertValidSet(await readState(page), '6-42', count);
  }
}));

test('the ticket count cannot leave the range 1 to 5', async t => {
  await t.test('with the stepper', () => withPage({}, async ({ page }) => {
    for (let i = 0; i < 3; i++) await tap(page, '#fewer');
    const atOne = await readState(page);
    assertValidSet(atOne, '6-42', 1);
    assert.equal(await page.getAttribute('#fewer', 'aria-disabled'), 'true');
    await tap(page, '#fewer');
    assert.deepEqual((await readState(page)).rows, atOne.rows, 'pressing − at 1 changes nothing');

    for (let i = 0; i < 10; i++) await tap(page, '#more');
    const atFive = await readState(page);
    assertValidSet(atFive, '6-42', 5);
    assert.equal(await page.getAttribute('#more', 'aria-disabled'), 'true');
    assert.equal(await page.getAttribute('#fewer', 'aria-disabled'), 'false');
    await tap(page, '#more');
    assert.deepEqual((await readState(page)).rows, atFive.rows, 'pressing + at 5 changes nothing');
  }));

  const saved = [
    ['count 99', { game: '6-55', count: 99 }],
    ['count 0', { game: '6-55', count: 0 }],
    ['count -3', { game: '6-55', count: -3 }],
    ['count 2.5', { game: '6-55', count: 2.5 }],
    ['count "abc"', { game: '6-55', count: 'abc' }],
    ['count missing', { game: '6-55' }],
    ['unknown game', { game: '9-99', count: 2 }],
    ['an array', [1, 2]],
    ['null', null],
  ];
  for (const [name, value] of [...saved, ['not JSON', undefined]]) {
    await t.test(`with a bad saved value: ${name}`, () => {
      const raw = value === undefined ? '}{' : JSON.stringify(value);
      const init = `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(raw)})`;
      return withPage({ init }, async ({ page }) => {
        const state = await readState(page);
        assert.ok(Number.isInteger(state.count) && state.count >= 1 && state.count <= 5, `count shown: ${state.count}`);
        assertValidSet(state, state.game, state.count);
      });
    });
  }
});

test('each press of Generate replaces the result with a new set', () => withPage({}, async ({ page }) => {
  await setCount(page, 2);
  for (let i = 0; i < 5; i++) {
    const click = await clickAndWatch(page, '#generate');
    assert.ok(click.replaced && click.randomCalls >= 12);
    assertValidSet(await readState(page), '6-42', 2);
  }
}));

test('Copy numbers produces one line per ticket in the form 07-18-33-34-46-58', () => withPage({ permissions: CLIPBOARD }, async ({ page }) => {
  await page.click(gameButton('6-58'));
  for (const count of [1, 5]) {
    await setCount(page, count);
    await page.evaluate(() => navigator.clipboard.writeText('not copied yet'));

    const calledInHandler = await page.evaluate(() => {
      let called = false;
      const real = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = text => { called = true; return real(text); };
      document.querySelector('#copy').click();
      delete navigator.clipboard.writeText;
      return called;
    });
    assert.ok(calledInHandler, 'writeText is called inside the click handler');
    await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() === 'Copied');

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const lines = copied.split('\n');
    assert.equal(lines.length, count, 'one line per ticket, no extra line');
    for (const line of lines) assert.match(line, TICKET_LINE);
    assert.deepEqual(lines, (await readState(page)).rows.map(row => row.join('-')), 'the copied text is what is on screen');
  }
}));

test('the page is usable at 360 px wide, and light whether the device is set to light or dark', async t => {
  for (const colorScheme of ['light', 'dark']) {
    await t.test(colorScheme, () => withPage({ colorScheme }, async ({ page }) => {
      const generate = await page.evaluate(() => document.querySelector('#generate').getBoundingClientRect().bottom);
      assert.ok(generate <= PHONE.height, `Generate is on the first screen without scrolling (bottom at ${generate}px)`);

      await page.click(gameButton('6-58'));
      await setCount(page, 5);
      // Each tab is measured while it is showing: the other one is not laid out.
      const measure = () => page.evaluate(() => {
        const box = el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height }; };
        const name = el => el.id || el.dataset.game || el.tagName.toLowerCase();
        const rgb = color => color.match(/[\d.]+/g).slice(0, 3).map(Number);
        const shown = el => el.getClientRects().length > 0;
        const texts = [...document.querySelectorAll('body *')].filter(el => !el.closest('script, style') && shown(el)
          && [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()));
        return {
          viewport: window.innerWidth,
          pageWidth: document.documentElement.scrollWidth,
          tooWide: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 0.5 || el.getBoundingClientRect().left < -0.5).map(name),
          controls: [...document.querySelectorAll('button')].filter(shown).map(el => ({ name: name(el), ...box(el) })),
          rows: [...document.querySelectorAll('#result .ticket')].filter(shown).map(row => [...row.querySelectorAll('.ball')].map(ball => ({ ...box(ball), clipped: ball.scrollWidth > ball.clientWidth }))),
          smallestText: Math.min(...texts.map(el => parseFloat(getComputedStyle(el).fontSize))),
          background: rgb(getComputedStyle(document.body).backgroundColor),
        };
      });
      const tabs = { 'Pick numbers': await measure() };
      await page.click('#tab-how');
      tabs['How it works'] = await measure();

      for (const [tab, layout] of Object.entries(tabs)) {
        assert.equal(layout.viewport, PHONE.width);
        assert.ok(layout.pageWidth <= PHONE.width, `${tab}: no sideways scrolling (page is ${layout.pageWidth}px wide)`);
        assert.deepEqual(layout.tooWide, [], `${tab}: nothing sticks out of the screen`);
        for (const control of layout.controls) {
          assert.ok(control.width >= MIN_TAP_TARGET_PX && control.height >= MIN_TAP_TARGET_PX, `${tab}: ${control.name} is big enough to tap: ${control.width}×${control.height}`);
        }
        assert.ok(layout.smallestText >= MIN_TEXT_PX, `${tab}: smallest text is ${layout.smallestText}px`);
        const brightness = layout.background.reduce((sum, v) => sum + v, 0) / 3;
        assert.ok(brightness > 235, `on a device set to ${colorScheme} the background is ${layout.background}`);
      }
      assert.equal(tabs['Pick numbers'].controls.length, CONTROL_COUNT + TAB_COUNT, 'every control on the first tab was measured');
      assert.equal(tabs['How it works'].controls.length, TAB_COUNT, 'the second tab shows the two tabs and no other control');
      const { rows } = tabs['Pick numbers'];
      assert.equal(rows.length, 5);
      for (const row of rows) {
        assert.equal(row.length, 6);
        assert.equal(new Set(row.map(ball => ball.top)).size, 1, 'six balls on one line');
        assert.ok(row.every(ball => !ball.clipped && ball.width >= 32), 'ball text fits');
      }
    }));
  }
});

test('a larger text size setting is followed and still fits at 360 px', async t => {
  for (const percent of [125, 150]) {
    await t.test(`${percent}%`, () => withPage({}, async ({ page }) => {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}%`; }, percent);
      await page.click(gameButton('6-58'));
      await setCount(page, 5);
      const measure = () => page.evaluate(() => ({
        bodyText: parseFloat(getComputedStyle(document.body).fontSize),
        pageWidth: document.documentElement.scrollWidth,
        tooWide: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 0.5).map(el => el.id || el.className || el.tagName),
        rows: [...document.querySelectorAll('#result .ticket')].map(row => [...row.children].map(ball => ({ top: ball.getBoundingClientRect().top, clipped: ball.scrollWidth > ball.clientWidth }))),
        tableFits: (box => box.scrollWidth <= box.clientWidth)(document.querySelector('#prizes').parentElement),
      }));
      const first = await measure();
      await page.click('#tab-how');
      const second = await measure();
      assert.equal(first.bodyText, (16 * percent) / 100, 'body text grows with the setting');
      assert.equal(second.tableFits, true, 'the prize table shows whole, with no scrolling inside its box');
      for (const [tab, layout] of [['Pick numbers', first], ['How it works', second]]) {
        assert.ok(layout.pageWidth <= PHONE.width, `${tab}: no sideways scrolling (page is ${layout.pageWidth}px wide)`);
        assert.deepEqual(layout.tooWide, [], tab);
      }
      assert.equal(first.rows.length, 5);
      for (const row of first.rows) {
        assert.equal(new Set(row.map(ball => ball.top)).size, 1, 'six balls on one line');
        assert.ok(row.every(ball => !ball.clipped), 'ball text fits');
      }
    }));
  }
});

test('with very large text on a small screen, “How it works” still fits: only the prize table scrolls sideways', async t => {
  for (const [width, percent] of [[360, 175], [360, 200], [320, 200]]) {
    await t.test(`${width} px wide, text at ${percent}%`, () => withPage({ viewport: { width, height: PHONE.height } }, async ({ page }) => {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}%`; }, percent);
      await page.click(gameButton('6-58')); // the longest prize amounts and odds
      await page.click('#tab-how');
      const layout = await page.evaluate(() => {
        const box = document.querySelector('#prizes').parentElement;
        box.scrollLeft = box.scrollWidth;
        return {
          pageWidth: document.documentElement.scrollWidth,
          tooWide: [...document.querySelectorAll('#how *')].filter(el => !el.closest('#prizes') && el.getClientRects().length && el.getBoundingClientRect().right > window.innerWidth + 0.5).map(el => el.id || el.className || el.tagName),
          tableNeedsRoom: box.scrollWidth > box.clientWidth,
          lastColumnReached: [...document.querySelectorAll('#prizes .odds')].every(cell => cell.getBoundingClientRect().right <= box.getBoundingClientRect().right + 0.5),
          // The space between the text of one cell and the text of the next, per row.
          gaps: [...document.querySelectorAll('#prizes tr')].flatMap(row => {
            const spans = [...row.children].map(cell => {
              const range = document.createRange();
              range.selectNodeContents(cell);
              const rects = [...range.getClientRects()];
              return { left: Math.min(...rects.map(rect => rect.left)), right: Math.max(...rects.map(rect => rect.right)) };
            });
            return spans.slice(1).map((span, i) => Math.round(span.left - spans[i].right));
          }),
        };
      });
      assert.equal(layout.pageWidth, width, 'the page does not scroll sideways');
      assert.deepEqual(layout.tooWide, [], 'nothing but the table is wider than the screen');
      assert.equal(layout.tableNeedsRoom, true, 'this is a size at which the table cannot fit');
      assert.equal(layout.lastColumnReached, true, 'scrolling the table brings its last column into view');
      assert.equal(layout.gaps.length, 8, 'two gaps in each of the four rows');
      assert.ok(Math.min(...layout.gaps) >= MIN_COLUMN_GAP, `columns do not run into each other (gaps ${layout.gaps.join(', ')} px)`);
    }));
  }
});

test('the page is comfortable at desktop width', async t => {
  for (const colorScheme of ['light', 'dark']) {
    await t.test(colorScheme, () => withPage({ colorScheme, viewport: DESKTOP }, async ({ page }) => {
      await setCount(page, 5);
      const measure = () => page.evaluate(() => {
        const main = document.querySelector('main').getBoundingClientRect();
        const paragraphs = [...document.querySelectorAll('p, li')].filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize));
        const bottom = selector => document.querySelector(selector).getBoundingClientRect().bottom;
        const columns = [...document.querySelectorAll('[role="tabpanel"]:not([hidden]) > *')].map(column => Math.round(column.getBoundingClientRect().left));
        return {
          pageWidth: document.documentElement.scrollWidth,
          left: main.left,
          right: window.innerWidth - main.right,
          generateBottom: bottom('#generate'),
          resultBottom: bottom('#result'),
          widestLineInEm: Math.max(...paragraphs),
          columns: new Set(columns).size,
        };
      });
      const first = await measure();
      await page.click('#tab-how');
      const second = await measure();
      for (const [tab, layout] of [['Pick numbers', first], ['How it works', second]]) {
        assert.ok(layout.pageWidth <= DESKTOP.width, `${tab}: no sideways scrolling`);
        assert.ok(Math.abs(layout.left - layout.right) <= 1 && layout.left >= 40, `${tab}: content is centred with margins (${layout.left}px, ${layout.right}px)`);
        assert.ok(layout.widestLineInEm <= 45, `${tab}: lines stay readable (widest is ${layout.widestLineInEm.toFixed(0)}em)`);
        assert.equal(layout.columns, 2, `${tab}: two columns side by side`);
      }
      assert.ok(first.generateBottom <= DESKTOP.height && first.resultBottom <= DESKTOP.height, 'Generate and all 5 tickets fit on the first screen');
    }));
  }
});

test('the page makes no network requests after loading', async () => {
  const context = await browser.newContext({ viewport: PHONE, permissions: CLIPBOARD });
  try {
    const page = await context.newPage();
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    await page.goto(PAGE_URL);
    await page.waitForLoadState('networkidle');
    assert.deepEqual(requests.filter(url => !url.startsWith('data:')), [PAGE_URL], 'loading fetches index.html and nothing else');

    requests.length = 0;
    await context.setOffline(true);
    for (const game of spec.games) await page.click(gameButton(idOf(game)));
    for (const button of ['#more', '#more', '#more', '#more', '#fewer', '#generate', '#generate', '#copy', '#tab-how', '#tab-picker']) await tap(page, button);
    await page.waitForTimeout(500);
    assert.deepEqual(requests, [], 'requests after loading');
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').length), 0, 'the browser recorded no loaded resources');
    assertValidSet(await readState(page), '6-58', 4);
  } finally {
    await context.close();
  }
});

test('no banned phrase is shown in any state, and both statements are shown', async t => {
  const check = async (page, state) => {
    const text = await pageText(page);
    for (const { phrase, pattern } of BANNED) assert.doesNotMatch(text, pattern, `banned "${phrase}" (${state})`);
  };

  await t.test('copy works', () => withPage({ permissions: CLIPBOARD }, async ({ page }) => {
    await check(page, 'first screen');
    assert.equal(await page.isVisible('#how'), false, 'How it works is on its own tab, not on the first screen');
    assert.ok((await page.textContent('#how')).replace(/\s+/g, ' ').includes(spec.honestyStatement), 'honesty statement in How it works');
    assert.ok((await page.textContent('footer')).replace(/\s+/g, ' ').includes(spec.footerDisclaimer), 'disclaimer in the footer');
    assert.ok((await pageText(page)).includes('prizes as listed by PCSO, check PCSO for current amounts'), 'prize label');

    await page.click('#tab-how');
    assert.equal(await page.isVisible('.honesty'), true, 'the honesty statement is shown on the How it works tab');
    await check(page, 'How it works');
    await page.click('#tab-picker');
    for (const game of spec.games) {
      await page.click(gameButton(idOf(game)));
      for (let count = 1; count <= 5; count++) {
        await setCount(page, count);
        await check(page, `${game.label} × ${count}`);
      }
    }
    await page.click('#copy');
    await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() !== '');
    await check(page, 'after copying');
  }));

  await t.test('copy fails', () => withPage({ init: blockedClipboard['the browser refuses'] }, async ({ page }) => {
    await page.click('#copy');
    await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() !== '');
    await check(page, 'after a failed copy');
  }));
});

test('the last game and ticket count are remembered on the device', () => withPage({}, async ({ page }) => {
  await page.click(gameButton('6-55'));
  await setCount(page, 3);
  await page.reload();
  assertValidSet(await readState(page), '6-55', 3);
  await page.click(gameButton('6-49'));
  await tap(page, '#fewer');
  await page.reload();
  assertValidSet(await readState(page), '6-49', 2);
}));

test('the page works the same when storage is unavailable', async t => {
  for (const [name, init] of Object.entries(blockedStorage)) {
    await t.test(name, () => withPage({ init }, async ({ page }) => {
      assertValidSet(await readState(page), '6-42', 1);
      await page.click(gameButton('6-58'));
      await setCount(page, 5);
      await page.click('#generate');
      assertValidSet(await readState(page), '6-58', 5);
      await page.reload();
      assertValidSet(await readState(page), '6-42', 1);
    }));
  }
});

test('a blocked clipboard gives a short failure message and nothing else breaks', async t => {
  for (const [name, init] of Object.entries(blockedClipboard)) {
    await t.test(name, () => withPage({ init }, async ({ page }) => {
      await setCount(page, 2);
      await page.click('#copy');
      await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() !== '');
      const status = (await page.textContent('#copy-status')).trim();
      assert.notEqual(status, 'Copied');
      assert.ok(status.length <= 60, `short message: "${status}"`);
      await page.click('#generate');
      assertValidSet(await readState(page), '6-42', 2);
      assert.equal((await page.textContent('#copy-status')).trim(), '', 'the message clears when the numbers change');
    }));
  }
});

test('everything works with the keyboard alone, with a visible focus ring', () => withPage({ permissions: CLIPBOARD }, async ({ page }) => {
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    const style = getComputedStyle(el);
    return { name: el.id || el.dataset.game || el.tagName.toLowerCase(), ring: el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
  });
  const press = async (key, expectFocus) => {
    await page.keyboard.press(key);
    const now = await focused();
    assert.equal(now.name, expectFocus, `focus after ${key}`);
    assert.ok(now.ring, `${expectFocus} shows a focus ring`);
  };
  const showing = () => page.$$eval('[role="tabpanel"]', panels => panels.filter(panel => panel.getClientRects().length).map(panel => panel.id));

  for (const name of TAB_ORDER) await press('Tab', name);
  await page.reload();

  for (const name of ['tab-picker', '6-42', '6-45', '6-49', '6-55']) await press('Tab', name);
  await press('Enter', '6-55');
  assertValidSet(await readState(page), '6-55', 1);

  for (const name of ['6-58', 'fewer', 'more']) await press('Tab', name);
  await press('Space', 'more');
  await press('Enter', 'more');
  assertValidSet(await readState(page), '6-55', 3);

  await press('Tab', 'generate');
  const before = (await readState(page)).rows;
  await press('Enter', 'generate');
  await press('Space', 'generate');
  const after = await readState(page);
  assertValidSet(after, '6-55', 3);
  assert.notDeepEqual(after.rows, before);

  await press('Tab', 'copy');
  await press('Enter', 'copy');
  await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() === 'Copied');

  for (const name of ['generate', 'more', 'fewer']) await press('Shift+Tab', name);
  for (let i = 0; i < 4; i++) await press('Enter', 'fewer');
  assertValidSet(await readState(page), '6-55', 1);

  // The two tabs are one Tab stop. The arrow keys, Home and End move between them and show each one.
  for (const name of ['6-58', '6-55', '6-49', '6-45', '6-42', 'tab-picker']) await press('Shift+Tab', name);
  await press('ArrowRight', 'tab-how');
  assert.deepEqual(await showing(), ['how']);
  await press('Tab', 'how'); // this tab holds no buttons, so the panel itself takes focus, for reading and scrolling
  await press('Shift+Tab', 'tab-how');
  await press('ArrowRight', 'tab-picker');
  assert.deepEqual(await showing(), ['picker']);
  await press('ArrowLeft', 'tab-how');
  await press('Home', 'tab-picker');
  await press('End', 'tab-how');
  await press('Home', 'tab-picker');
  // With a modifier held these keys are the browser's, such as Alt+Left for Back.
  for (const key of ['Alt+ArrowRight', 'Control+ArrowRight', 'Meta+ArrowRight', 'Shift+ArrowRight', 'Alt+End']) {
    await press(key, 'tab-picker');
    assert.deepEqual(await showing(), ['picker'], `${key} leaves the tab alone`);
  }
  await press('Tab', '6-42');
  assertValidSet(await readState(page), '6-55', 1);
}));

test(`tapping Generate ${RAPID_PRESSES} times quickly leaves one valid set`, async t => {
  await t.test('touch taps on a phone', () => withPage({ hasTouch: true, permissions: CLIPBOARD }, async ({ page }) => {
    await setCount(page, 5);
    const box = await page.locator('#generate').boundingBox();
    for (let i = 0; i < RAPID_PRESSES; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    const state = await readState(page);
    assertValidSet(state, '6-42', 5);
    for (const row of state.rows) assert.ok(state.live.includes(row.join(' ')), 'the announcement matches the final set');
    await page.click('#copy');
    await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() === 'Copied');
    assert.deepEqual((await page.evaluate(() => navigator.clipboard.readText())).split('\n'), state.rows.map(row => row.join('-')));
  }));

  await t.test('clicks in the same instant', () => withPage({}, async ({ page }) => {
    await setCount(page, 5);
    const presses = await page.evaluate(n => {
      let handled = 0;
      new MutationObserver(() => handled++).observe(document.querySelector('#result'), { childList: true });
      for (let i = 0; i < n; i++) document.querySelector('#generate').click();
      return new Promise(resolve => setTimeout(() => resolve(handled), 0));
    }, RAPID_PRESSES);
    assert.ok(presses >= 1);
    assertValidSet(await readState(page), '6-42', 5);
  }));
});

test('switching games while on 5 tickets always shows 5 valid tickets', () => withPage({}, async ({ page }) => {
  await setCount(page, 5);
  for (let round = 0; round < 5; round++) {
    for (const game of spec.games) {
      const id = idOf(game);
      await page.click(gameButton(id));
      assertValidSet(await readState(page), id, 5);
      assert.equal((await page.textContent('#jackpot-chance')).trim(), `1 in ${grouped(game.combinations / 5)}`);
      assert.equal((await page.textContent('#any-percent')).trim(), spec.anyPrize[game.label][4]);
    }
  }
}));

test(`a new set appears within ${SPEED_LIMIT_MS} ms of pressing Generate`, async t => {
  // 5 tickets needs the most draws for one set. 1 and 4 tickets are where the model compares the most sets and the largest sets.
  for (const [id, count] of [['6-42', 5], ['6-58', 5], ['6-42', 4], ['6-42', 1]]) {
    await t.test(`${id} × ${count}, 300 presses`, () => withPage({}, async ({ page }) => {
      await page.click(gameButton(id));
      await setCount(page, count);
      const timing = await page.evaluate(async () => {
        const button = document.querySelector('#generate');
        let handler = 0;
        for (let i = 0; i < 300; i++) {
          const start = performance.now();
          button.click();
          document.body.getBoundingClientRect(); // forces style and layout, so the cost is counted
          handler = Math.max(handler, performance.now() - start);
        }
        let painted = 0;
        for (let i = 0; i < 30; i++) {
          painted = Math.max(painted, await new Promise(resolve => {
            const start = performance.now();
            button.click();
            // a task queued from requestAnimationFrame runs right after that frame is painted
            requestAnimationFrame(() => {
              const channel = new MessageChannel();
              channel.port1.onmessage = () => resolve(performance.now() - start);
              channel.port2.postMessage(0);
            });
          }));
        }
        return { handler, painted };
      });
      console.log(`  ${id} × ${count}: slowest press to updated page ${timing.handler.toFixed(1)} ms, slowest press to painted frame ${timing.painted.toFixed(1)} ms`);
      assert.ok(timing.handler < SPEED_LIMIT_MS, `handler ${timing.handler} ms`);
      assert.ok(timing.painted < SPEED_LIMIT_MS, `painted ${timing.painted} ms`);
    }));
  }
});

test('text meets AA colour contrast on devices set to light and to dark', async t => {
  for (const colorScheme of ['light', 'dark']) {
    await t.test(colorScheme, () => withPage({ colorScheme, init: blockedClipboard['the browser refuses'] }, async ({ page }) => {
      await setCount(page, 2);
      await page.click('#copy');
      await page.waitForFunction(() => document.querySelector('#copy-status').textContent.trim() !== '');
      await page.waitForTimeout(400); // let the entry animation finish: it fades opacity
      const audit = () => page.evaluate(() => {
        const parse = color => {
          const parts = color.match(/^rgba?\(([^)]+)\)$/)?.[1].split(/[\s,/]+/).map(Number);
          if (!parts) throw new Error(`Unreadable colour: ${color}`);
          return { rgb: parts.slice(0, 3), alpha: parts[3] ?? 1 };
        };
        const luminance = rgb => {
          const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const backgroundOf = el => {
          for (let node = el; node; node = node.parentElement) {
            const style = getComputedStyle(node);
            if (style.backgroundImage !== 'none') throw new Error(`Background image on ${node.tagName}: contrast can't be computed`);
            if (parseFloat(style.opacity) < 1) throw new Error(`Opacity on ${node.tagName}.${node.className}`);
            const { rgb, alpha } = parse(style.backgroundColor);
            if (alpha === 1) return rgb;
            if (alpha > 0) throw new Error(`See-through background on ${node.tagName}.${node.className}`);
          }
          throw new Error('No solid background found');
        };
        const withText = [...document.querySelectorAll('body *')].filter(el => !el.closest('script, style, [aria-disabled="true"]')
          && el.getClientRects().length
          && [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()));
        const failures = [];
        let lowest = Infinity;
        for (const el of withText) {
          const style = getComputedStyle(el);
          const text = parse(style.color);
          if (text.alpha < 1) throw new Error(`See-through text on ${el.tagName}.${el.className}`);
          const [a, b] = [luminance(text.rgb), luminance(backgroundOf(el))].sort((x, y) => y - x);
          const ratio = (a + 0.05) / (b + 0.05);
          const size = parseFloat(style.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
          lowest = Math.min(lowest, ratio);
          if (ratio < (large ? 3 : 4.5)) failures.push(`${el.tagName.toLowerCase()}.${el.className || el.id} "${el.textContent.trim().slice(0, 30)}": ${ratio.toFixed(2)}`);
        }
        return { checked: withText.length, lowest, failures };
      });
      // Text on a tab that is not showing has no box, so each tab is checked while it shows.
      const first = await audit();
      await page.click('#tab-how');
      const second = await audit();
      const lowest = Math.min(first.lowest, second.lowest);
      console.log(`  ${colorScheme}: ${first.checked + second.checked} text elements checked on the two tabs, lowest contrast ${lowest.toFixed(2)}:1`);
      assert.ok(first.checked >= 20 && second.checked >= 20, `only ${first.checked} and ${second.checked} elements checked`);
      assert.deepEqual([...first.failures, ...second.failures], []);
    }));
  }
});

test('control outlines meet 3:1 contrast against what is behind them, on devices set to light and to dark', async t => {
  for (const colorScheme of ['light', 'dark']) {
    await t.test(colorScheme, () => withPage({ colorScheme }, async ({ page }) => {
      await tap(page, '#more');
      const edges = await page.evaluate(() => {
        const rgb = color => color.match(/[\d.]+/g).map(Number);
        const luminance = color => {
          const [r, g, b] = rgb(color).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const solid = color => (rgb(color)[3] ?? 1) === 1;
        const surround = start => {
          for (let node = start; node; node = node.parentElement) {
            const color = getComputedStyle(node).backgroundColor;
            if (solid(color)) return color;
          }
        };
        const ratio = (one, other) => {
          const [a, b] = [luminance(one), luminance(other)].sort((x, y) => y - x);
          return (a + 0.05) / (b + 0.05);
        };
        const controls = [...document.querySelectorAll('#games button, #fewer, #more, #generate, #copy')];
        const edges = controls.filter(el => el.getAttribute('aria-disabled') !== 'true').map(el => {
          // A game row has no box around it: its outline is the radio ring, which sits on the row.
          const isGame = el.matches('#games button');
          const style = getComputedStyle(el, isGame ? '::before' : null);
          const edge = parseFloat(style.borderTopWidth) > 0 ? style.borderTopColor : style.backgroundColor;
          return { name: el.id || el.dataset.game, ratio: ratio(edge, surround(isGame ? el : el.parentElement)) };
        });
        // A tab is plain text. Besides its colour, what marks the selected one is the bar under it.
        const tab = document.querySelector('[role="tab"][aria-selected="true"]');
        const bar = getComputedStyle(tab, '::after');
        edges.push({ name: 'the bar under the selected tab', ratio: parseFloat(bar.height) >= 2 ? ratio(bar.backgroundColor, surround(tab)) : 0 });
        return edges;
      });
      assert.equal(edges.length, CONTROL_COUNT + 1);
      for (const edge of edges) assert.ok(edge.ratio >= 3, `${edge.name}: ${edge.ratio.toFixed(2)}:1`);
    }));
  }
});

test('the reduced-motion setting is respected', async t => {
  const motion = page => page.evaluate(() => {
    document.querySelector('#generate').click();
    const ticket = getComputedStyle(document.querySelector('#result .ticket'));
    const button = getComputedStyle(document.querySelector('#generate'));
    return { animation: ticket.animationName, transition: button.transitionDuration };
  });
  await t.test('reduce', () => withPage({ reducedMotion: 'reduce' }, async ({ page }) => {
    assert.deepEqual(await motion(page), { animation: 'none', transition: '0s' });
  }));
  await t.test('no preference: the only motion is a short fade', () => withPage({ reducedMotion: 'no-preference' }, async ({ page }) => {
    const { animation } = await motion(page);
    assert.notEqual(animation, 'none');
    const animations = await page.evaluate(() => document.getAnimations().map(a => ({ ms: a.effect.getComputedTiming().duration, repeats: a.effect.getComputedTiming().iterations })));
    for (const a of animations) assert.ok(a.ms <= 250 && a.repeats === 1, `short and plays once: ${JSON.stringify(a)}`);
  }));
});

test('a broken random source shows a short message instead of stale or missing numbers', async t => {
  const broken = {
    'it only returns zeros, so no ticket passes the rules': () => { crypto.getRandomValues = buffer => buffer.fill(0); },
    'it throws': () => { crypto.getRandomValues = () => { throw new Error('no random numbers'); }; },
  };
  for (const [name, init] of Object.entries(broken)) {
    await t.test(name, () => withPage({ init }, async ({ page }) => {
      const message = 'Couldn’t make a set. Press Generate again.';
      assert.equal((await page.textContent('#result')).trim(), message);
      assert.equal((await page.textContent('#live')).trim(), message);
      assert.equal(await page.locator('#result .ball').count(), 0);
      assert.equal(await page.isVisible('#pick-note'), false, 'no model line for numbers that are not there');
      await page.click('#copy');
      await page.click(gameButton('6-58'));
      assert.equal((await page.textContent('#jackpot-chance')).trim(), '1 in 40,475,358', 'the chances still show');

      await page.evaluate(() => { delete crypto.getRandomValues; });
      await page.click('#generate');
      assertValidSet(await readState(page), '6-58', 1);
    }));
  }
});

// The spec: "another 6-number game such as 6/45 needs only one more entry".
// 6/45 is now a real entry, so this adds a game that does not exist. Its prize amounts are made up.
test('one more entry in GAMES is enough to add a game', async () => {
  const entry = '  { id: "6-50", label: "6/50", name: "Test Lotto 6/50", max: 50, minHigh: 2, prizes: { 3: 11, 4: 222, 5: 33333 } },\n';
  const html = readIndex().replace('const GAMES = [\n', `const GAMES = [\n${entry}`);
  assert.ok(html.includes(entry));
  const context = await browser.newContext({ viewport: PHONE });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.setContent(html);
    assert.equal(await page.locator('#games button').count(), GAME_COUNT + 1);
    await page.click(gameButton('6-50'));
    for (let i = 0; i < 4; i++) await tap(page, '#more');
    const state = await readState(page);
    assert.equal(state.game, '6-50');
    assert.deepEqual(setProblems(state.rows.map(row => row.map(Number)), { max: 50, minHigh: 2 }, 5), []);
    assert.equal((await page.textContent(`${gameButton('6-50')} .game-label`)).trim(), 'Test Lotto 6/50');
    assert.equal((await page.textContent(`${gameButton('6-50')} .game-odds`)).trim(), '1 in 15,890,700');
    assert.equal((await page.textContent('#jackpot-chance')).trim(), '1 in 3,178,140');
    assert.deepEqual(await page.$$eval('#prizes tbody .prize', cells => cells.map(cell => cell.textContent)), ['₱11', 'about ₱222', 'about ₱33,333']);
    assert.ok((await page.textContent('#how')).includes('On 6/50, at least 2 of the six numbers are 32 or higher.'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test('accessibility basics: real buttons, a live region, one heading', () => withPage({}, async ({ page }) => {
  const dom = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    h1: document.querySelectorAll('h1').length,
    main: document.querySelectorAll('main').length,
    controls: [...document.querySelectorAll('#games [data-game], #fewer, #more, #generate, #copy')].map(el => `${el.tagName}:${el.type}`),
    fakeButtons: document.querySelectorAll('[role="button"], a[onclick], div[onclick], span[onclick]').length,
    unnamed: [...document.querySelectorAll('button')].filter(el => !(el.getAttribute('aria-label') || el.textContent).trim()).length,
    live: document.querySelector('#live').getAttribute('aria-live'),
    liveShown: document.querySelector('#live').getClientRects().length > 0,
    countLabel: document.querySelector(`#${document.querySelector('#count').closest('[aria-labelledby]').getAttribute('aria-labelledby')}`).textContent.trim(),
    copyStatusRole: document.querySelector('#copy-status').getAttribute('role'),
  }));
  assert.equal(dom.lang, 'en');
  assert.equal(dom.h1, 1);
  assert.equal(dom.main, 1);
  assert.deepEqual(dom.controls, new Array(CONTROL_COUNT).fill('BUTTON:button'));
  assert.equal(dom.fakeButtons, 0);
  assert.equal(dom.unnamed, 0);
  assert.equal(dom.live, 'polite');
  assert.ok(dom.liveShown, 'the live region is in the accessibility tree (not display: none)');
  assert.equal(dom.countLabel, 'Tickets');
  assert.equal(dom.copyStatusRole, 'status');

  await page.click(gameButton('6-49'));
  await tap(page, '#more');
  const state = await readState(page);
  assert.ok(state.live.includes('6/49'), 'the announcement names the game');
  for (const row of state.rows) assert.ok(state.live.includes(row.join(' ')), 'the announcement holds every ticket');
}));

const SITE_NAME = 'AI Smart Pick';
const SAME_CHANCE = 'Every combination has the same chance of being drawn.';
const { weights: WEIGHTS, draws: DRAWS, check: CHECK } = JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'weights.json'), 'utf8'));
const text = async (page, selector) => (await page.textContent(selector)).replace(/\s+/g, ' ').trim();
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// Worked out here from model/weights.json, not by calling the page's own functions.
function expectedFigure(game, rows) {
  const average = mean(WEIGHTS.slice(0, game.max).map(Math.exp));
  const rate = mean(rows.flat().map(ball => Math.exp(WEIGHTS[Number(ball) - 1]) / average));
  const percent = Math.round((rate - 1) * 100);
  if (percent === 0) return 'Played about as much as average';
  return `Played about ${Math.abs(percent)}% ${percent < 0 ? 'less' : 'more'} than average`;
}

test(`the site is named ${SITE_NAME} and its model line is on the first screen`, () => withPage({}, async ({ page }) => {
  const [first, last] = [spec.games[0], spec.games.at(-1)];
  const title = await page.title();
  assert.equal(title, `${SITE_NAME}: number picker for lotto ${first.label} to ${last.label}`);
  assert.equal(await text(page, 'h1'), SITE_NAME);
  const help = await text(page, '.intro p');
  assert.match(help, /lotto numbers/, 'the help line says what the page is for');
  const description = await page.getAttribute('meta[name="description"]', 'content');
  assert.match(description, /unofficial/);
  for (const game of spec.games) assert.ok(description.includes(game.name), `the description names ${game.name}`);
  assert.doesNotMatch(`${title} ${help} ${description}`, /PCSO|Philippine/i, 'the games are named, the agency and the country are not');
  assert.equal(await page.isVisible('#pick-note'), true, 'shown without opening anything');
  assert.ok((await text(page, '#pick-note')).includes(`The AI model compared ${spec.candidates[1]} random tickets and kept the one fewer people play.`), 'the model line says how many tickets it compared');
}));

test('the line under the tickets describes the set that is on screen', async t => {
  for (const game of spec.games) {
    for (const count of [1, 2, 5]) {
      await t.test(`${game.label} × ${count}`, () => withPage({}, async ({ page }) => {
        const id = idOf(game);
        if (id !== '6-42') await page.click(gameButton(id));
        await setCount(page, count);
        const compared = count === 1 ? 'tickets' : `sets of ${count} tickets`;
        for (let press = 0; press < 5; press++) {
          await page.click('#generate');
          const { rows, live } = await readState(page);
          const figure = expectedFigure(game, rows);
          assert.equal(await text(page, '#pick-figure'), figure);
          const how = spec.candidates[count] > 1
            ? `The AI model compared ${spec.candidates[count]} random ${compared} and kept the one fewer people play.`
            : `With ${count} tickets there is too little left to choose from, so the AI model did not choose this set.`;
          assert.equal(await text(page, '#pick-how'), `${how} ${SAME_CHANCE}`);
          assert.ok(live.endsWith(`${figure}.`), 'the announcement carries the same figure');
        }
      }));
    }
  }
});

// generateLines is wrapped, not replaced: the page still makes real sets, and the test sees each one.
test('the set on screen is the least played of the random sets the page made', async t => {
  const total = lines => lines.flat().reduce((sum, n) => sum + WEIGHTS[n - 1], 0);
  for (const [id, count] of [['6-42', 1], ['6-45', 2], ['6-49', 3], ['6-55', 4], ['6-58', 5]]) {
    await t.test(`${id} × ${count}`, () => withPage({}, async ({ page }) => {
      await page.click(gameButton(id));
      await setCount(page, count);
      for (let press = 0; press < 20; press++) {
        const made = await page.evaluate(() => {
          const real = window.generateLines;
          const sets = [];
          window.generateLines = (...args) => { const lines = real(...args); sets.push(lines); return lines; };
          document.querySelector('#generate').click();
          window.generateLines = real;
          return sets;
        });
        assert.equal(made.length, spec.candidates[count], 'sets made for one press');
        const least = [...made].sort((a, b) => total(a) - total(b))[0];
        const { rows } = await readState(page);
        assert.deepEqual(rows.map(row => row.map(Number)), least);
      }
    }));
  }
});

test('“How it works” explains the model with the trained model’s own figures', () => withPage({}, async ({ page }) => {
  await page.click('#tab-how');
  const how = await text(page, '#how');
  const more = Math.round((CHECK.leastPlayedThird - 1) * 100);
  const less = Math.round((1 - CHECK.mostPlayedThird) * 100);
  assert.ok(how.includes(`A small machine-learning model went through ${DRAWS} draws from 2026 and learned how much each number is played.`), 'what it learned from');
  assert.ok(how.includes(`It was then tested on ${CHECK.testedOn} later draws it had never seen. When the numbers it rated least played came up, a 4-match prize was about ${more}% bigger than usual. When its most played came up, it was about ${less}% smaller.`), 'how it was checked');
  assert.ok(how.includes('The model cannot tell which numbers will be drawn. No model can.'), 'what it cannot do');
  assert.ok(how.includes('AI also wrote the code for this tool.'));
}));

test('“How it works” gives the largest number of sets the page compares', () => withPage({}, async ({ page }) => {
  await page.click('#tab-how');
  const most = Math.max(...Object.values(spec.candidates));
  assert.ok((await text(page, '#how')).includes(`Each time you press Generate, your device makes up to ${most} random sets and the model keeps the one fewer people play.`));
}));

test('the chart in “How it works” is the model’s own figures, with the numbers on screen marked', async t => {
  for (const [id, count] of [['6-42', 1], ['6-45', 3], ['6-58', 5]]) {
    await t.test(`${id} × ${count}`, () => withPage({}, async ({ page }) => {
      const game = gameById(id);
      if (id !== '6-42') await page.click(gameButton(id));
      await setCount(page, count);
      const average = mean(WEIGHTS.slice(0, game.max).map(Math.exp));
      const rates = WEIGHTS.slice(0, game.max).map(weight => Math.exp(weight) / average);
      const top = Math.max(...rates);
      const ranked = rates.map((rate, i) => ({ rate, number: String(i + 1).padStart(2, '0') })).sort((a, b) => b.rate - a.rate).map(entry => entry.number);
      const summary = `Most played: ${ranked.slice(0, 3).join(', ')}. Least played: ${ranked.slice(-3).reverse().join(', ')}.`;

      for (let press = 0; press < 3; press++) {
        await page.click('#tab-picker');
        await page.click('#generate');
        const { rows } = await readState(page);
        await page.click('#tab-how');
        const chart = await page.evaluate(() => {
          const bars = document.querySelector('#bars');
          const plot = bars.getBoundingClientRect();
          return {
            title: document.querySelector('#chart-title').textContent,
            summary: document.querySelector('#chart-summary').textContent,
            label: bars.getAttribute('aria-label'),
            role: bars.getAttribute('role'),
            averageLine: parseFloat(getComputedStyle(bars, '::after').bottom) / plot.height,
            columns: [...bars.children].map((column, i) => ({
              number: String(i + 1),
              yours: column.classList.contains('yours'),
              height: parseFloat(getComputedStyle(column, '::before').height) / plot.height,
              dot: getComputedStyle(column, '::after').content !== 'none',
              title: column.title,
              width: column.getBoundingClientRect().width,
            })),
            ticks: [...document.querySelectorAll('#ticks b')].map(tick => tick.textContent),
          };
        });
        assert.equal(chart.title, `How much each ${game.label} number is played`);
        assert.equal(chart.summary, `${summary} This is about what people play, not about what gets drawn.`);
        assert.equal(chart.role, 'img');
        assert.ok(chart.label.includes(summary), 'the same facts are given as text for screen readers');
        assert.equal(chart.columns.length, game.max, 'one column per number');
        assert.deepEqual(chart.columns.filter(column => column.yours).map(column => column.number.padStart(2, '0')), rows.flat().sort(), 'your numbers, and only yours, are marked');
        assert.ok(Math.abs(chart.averageLine - 1 / top) < 0.02, `the average line sits at the average (${chart.averageLine})`);
        chart.columns.forEach((column, i) => {
          assert.ok(Math.abs(column.height - rates[i] / top) < 0.02, `number ${i + 1}: column height ${column.height} against ${rates[i] / top}`);
          assert.equal(column.dot, column.yours, `number ${i + 1}: a dot marks your numbers, so colour is not the only cue`);
          assert.ok(column.width >= 2, `number ${i + 1}: column is ${column.width}px wide`);
          const percent = Math.round((rates[i] - 1) * 100);
          const versus = percent === 0 ? 'about as much as average' : `about ${Math.abs(percent)}% ${percent < 0 ? 'less' : 'more'} than average`;
          assert.equal(column.title, `${String(i + 1).padStart(2, '0')}: played ${versus}`);
        });
        assert.deepEqual(chart.ticks, ['1', '10', '20', '30', '40', '50'].filter(tick => Number(tick) <= game.max));
      }
    }));
  }
});

test('the page opens on “Pick numbers”, and “How it works” is a tab of its own', () => withPage({}, async ({ page }) => {
  const tabs = () => page.$$eval('[role="tablist"] [role="tab"]', els => els.map(el => {
    const panel = document.getElementById(el.getAttribute('aria-controls'));
    return {
      tag: `${el.tagName}:${el.type}`,
      name: el.textContent.trim(),
      selected: el.getAttribute('aria-selected'),
      panel: panel?.id,
      panelRole: panel?.getAttribute('role'),
      panelNamedByTab: panel?.getAttribute('aria-labelledby') === el.id,
      panelShown: panel?.getClientRects().length > 0,
    };
  }));
  const tab = (name, selected, panel) => ({ tag: 'BUTTON:button', name, selected: String(selected), panel, panelRole: 'tabpanel', panelNamedByTab: true, panelShown: selected });

  assert.deepEqual(await tabs(), [tab('Pick numbers', true, 'picker'), tab('How it works', false, 'how')]);
  assert.equal(await page.isVisible('#generate'), true);
  assert.equal(await page.isVisible('.honesty'), false, 'nothing from How it works is on the first tab');
  const before = (await readState(page)).rows;

  await page.click('#tab-how');
  assert.deepEqual(await tabs(), [tab('Pick numbers', false, 'picker'), tab('How it works', true, 'how')]);
  assert.equal(await page.isVisible('#generate'), false);
  assert.equal(await page.isVisible('.honesty'), true);
  assert.equal(await text(page, '.honesty'), spec.honestyStatement);
  assert.deepEqual(await page.$$eval('#how h2', headings => headings.filter(h => h.getClientRects().length).map(h => h.textContent.trim())), ['Your chances', 'The AI model', 'The four rules', 'Good to know']);
  assert.equal(await page.isVisible('footer'), true, 'the disclaimer stays under both tabs');

  await page.click('#tab-picker');
  assert.deepEqual(await tabs(), [tab('Pick numbers', true, 'picker'), tab('How it works', false, 'how')]);
  assert.deepEqual((await readState(page)).rows, before, 'changing tabs does not make a new set');
}));

test('the first tab holds the settings and the numbers, and nothing else', () => withPage({}, async ({ page }) => {
  assert.deepEqual(await page.$$eval('#picker h2', headings => headings.map(h => h.textContent.trim())), ['Game', 'Your numbers']);
  assert.equal(await page.locator('#picker .card').count(), 2);
  assert.equal(await page.locator('details').count(), 0, 'nothing is folded away');
  assert.equal(await page.isVisible('#jackpot-chance'), false, 'the chances are on the other tab');
  assert.equal(await page.locator('#games .game-odds').count(), GAME_COUNT, 'the jackpot odds beside each game stay');
}));

test('“Your chances” is on the “How it works” tab, for the game and the tickets picked', () => withPage({}, async ({ page }) => {
  const game = gameById('6-58');
  await page.click(gameButton('6-58'));
  await setCount(page, 5);
  await page.click('#tab-how');
  for (const selector of ['#jackpot-chance', '#any-chance', '#share-note', '#prizes']) assert.equal(await page.isVisible(selector), true, `${selector} is shown`);
  assert.equal(await text(page, '#chances-for'), `5 tickets on ${game.name}`);
  assert.equal(await text(page, '#jackpot-chance'), `1 in ${grouped(game.combinations / 5)}`);
  assert.equal(await text(page, '#any-percent'), spec.anyPrize[game.label][4]);
  assert.equal(await page.locator('#prizes tbody tr').count(), 3, 'the prize table is shown at once, as the spec has it');
  const card = await text(page, '#chances');
  assert.ok(card.includes(`Nearly all prizes are the ${game.prizes[3]} one.`), 'what “any prize” mostly means');
  assert.ok(card.includes('prizes as listed by PCSO, check PCSO for current amounts'), 'the amounts carry the spec’s label');

  await page.click('#tab-picker');
  await setCount(page, 1);
  await page.click('#tab-how');
  assert.equal(await text(page, '#chances-for'), `1 ticket on ${game.name}`);
  assert.equal(await page.isVisible('#share-note'), false, 'one ticket has no other ticket to share numbers with');
}));

test('without JavaScript, “How it works” can still be read', async () => {
  const context = await browser.newContext({ viewport: PHONE, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(PAGE_URL);
    assert.equal(await page.isVisible('.honesty'), true, 'the honesty statement is shown');
    assert.equal(await page.isVisible('#how ol'), true, 'the four rules are shown');
    assert.equal(await page.isVisible('[role="tablist"]'), false, 'tabs that cannot work are not shown');
    assert.equal(await page.locator('#how #chances').count(), 1);
    assert.equal(await page.isVisible('#chances'), false, 'the chances need JavaScript, so their card is not shown as blanks');
    // Playwright's text selector does not look inside <noscript>, so this one is found by its place.
    assert.equal(await text(page, '#picker noscript p'), 'AI Smart Pick needs JavaScript to pick numbers.');
    assert.equal(await page.isVisible('#picker noscript p'), true, 'the page says it needs JavaScript');
  } finally {
    await context.close();
  }
});

test('nothing on the page waits or pretends to think before showing numbers', () => withPage({}, async ({ page }) => {
  await setCount(page, 5);
  for (const selector of ['#pick-note', '#result .ticket']) {
    const delay = await page.$eval(selector, el => getComputedStyle(el).animationDelay + ' ' + getComputedStyle(el).transitionDelay);
    assert.match(delay, /^0s 0s$/, `${selector} starts at once`);
  }
  const source = readIndex();
  assert.doesNotMatch(source, /setTimeout|setInterval|requestAnimationFrame/, 'no timers: the result is written in the click itself');
}));
