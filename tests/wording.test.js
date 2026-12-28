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
