const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, readIndex } = require('./helpers/page-source');
const spec = require('./helpers/spec');
const { BANNED } = require('./helpers/banned');

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// What a visitor can read: tags, styles and scripts removed, whitespace collapsed.
const visibleText = html => html
  .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

test('no banned phrase appears anywhere in index.html, code and comments included', () => {
  const source = readIndex();
  for (const { phrase, pattern } of BANNED) assert.doesNotMatch(source, pattern, `banned: ${phrase}`);
});

test('no banned phrase appears in the README', () => {
  const readme = path.join(ROOT, 'README.md');
  if (!fs.existsSync(readme)) return;
  const source = fs.readFileSync(readme, 'utf8');
  for (const { phrase, pattern } of BANNED) assert.doesNotMatch(source, pattern, `banned: ${phrase}`);
});

test('the honesty statement and the footer disclaimer are in the page, word for word', () => {
  const text = visibleText(readIndex());
  assert.ok(text.includes(spec.honestyStatement), 'honesty statement');
  assert.ok(text.includes(spec.footerDisclaimer), 'footer disclaimer');
});

test('the page carries the spec\'s fixed labels', () => {
  const text = visibleText(readIndex());
  for (const label of ['Tickets', 'Generate', 'Copy numbers', 'Your chances', 'How it works', 'prizes as listed by PCSO, check PCSO for current amounts']) {
    assert.ok(text.includes(label), label);
  }
});

test('index.html is self-contained: nothing to load, nothing to call', () => {
  const source = readIndex();
  const urls = (source.match(/https?:\/\/[^\s"'<>)]+/g) ?? []).filter(url => url !== SVG_NAMESPACE);
  assert.deepEqual(urls, [], 'external URLs');
  assert.doesNotMatch(source, /<script[^>]+\bsrc=/, 'external script');
  assert.doesNotMatch(source, /<link[^>]+rel="stylesheet"/, 'external stylesheet');
  assert.doesNotMatch(source, /@import|<iframe|<img\b/, 'other embedded resources');
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\s*\(/, 'network calls');
  assert.doesNotMatch(source, /document\.cookie|sessionStorage|indexedDB/, 'cookies or other storage');
});

test('the site is one file: no other HTML, CSS or JS outside tests', () => {
  const siteFiles = fs.readdirSync(ROOT).filter(name => /\.(html|css|js|mjs)$/.test(name));
  assert.deepEqual(siteFiles, ['index.html']);
});

test('a deploy publishes index.html and nothing else', () => {
  const rules = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8')
    .split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  assert.deepEqual(rules, ['/*', '!index.html']);
});

// The model is real but small: it rates how much each number is played. The page and the
// README must never dress it up, show it at work, or hint that it can tell what will be drawn.
const AI_OVERCLAIMS = [
  /\b(thinking|analy[sz]ing|crunching|calculating|computing)\b/i,
  /\b(neural|deep learning|superintelligen\w*|powered by AI)\b/i,
  /\b(AI|model|algorithm)\s+(knows|foresees|forecasts|expects|beats)\b/i,
  /\b(smart(er)?|best|better|optimal|strong(er)?) (numbers|tickets|combinations?)\b/i,
  /\bmore likely to (win|be drawn|come up|hit)\b/i,
];
// The one sentence that may use "more likely to win": it says that nothing is.
const NOTHING_IS = /No (combination|number|ticket) is more likely to (win|be drawn) than any other/g;

test('the page says what the model does and what it cannot do, and nothing bigger', () => {
  const page = visibleText(readIndex());
  for (const claim of AI_OVERCLAIMS) assert.doesNotMatch(page.replace(NOTHING_IS, ''), claim);
  assert.match(page, /A small machine-learning model went through ?\S* draws from 2026 and learned how much each number is played\./);
  assert.match(page, /The model cannot tell which numbers will be drawn\. No model can\./);
});

test('the README says what the model does and what it cannot do, and nothing bigger', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  for (const claim of AI_OVERCLAIMS) assert.doesNotMatch(readme.replace(NOTHING_IS, ''), claim);
  assert.match(readme, NOTHING_IS);
});

test('the README gives the largest number of sets the page compares', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const most = Math.max(...Object.values(spec.candidates));
  assert.ok(readme.includes(`Your device makes up to ${most} random sets of tickets.`), `the README should say up to ${most}`);
});
