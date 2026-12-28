// The model is data plus arithmetic, so it is tested like any other code: retrained from
// the draw table, compared with what is committed, and checked on draws it never saw.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers/page-source');
const { loadDraws, build, report } = require('../model/train');

const NUMBERS = 58;
const BIRTHDAY_MAX = 31;
const POOL_TOLERANCE = 0.002;
const GAME_MAX = { '6/42': 42, '6/45': 45, '6/49': 49, '6/55': 55, '6/58': 58 };

const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'weights.json'), 'utf8'));
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

const table = () => {
  const [header, ...lines] = fs.readFileSync(path.join(ROOT, 'model', 'draws.csv'), 'utf8').trim().split('\n');
  const names = header.split(',');
  return lines.map(line => Object.fromEntries(line.split(',').map((cell, i) => [names[i], cell])));
};

test('model/weights.json is exactly what model/train.js learns from model/draws.csv', () => {
  assert.deepEqual(build(), saved);
});

test('every row of the draw table is a real-looking draw', () => {
  const rows = table();
  assert.ok(rows.length >= 600, `${rows.length} rows`);
  const seen = new Set();
  for (const row of rows) {
    const where = `${row.game} ${row.date}`;
    assert.ok(GAME_MAX[row.game], where);
    assert.match(row.date, /^2026-\d\d-\d\d$/, where);
    assert.ok(!seen.has(where), `${where} listed twice`);
    seen.add(where);
    const numbers = row.numbers.split('-').map(Number);
    assert.equal(numbers.length, 6, where);
    assert.deepEqual(numbers, [...new Set(numbers)].sort((a, b) => a - b), `${where}: six different numbers, low to high`);
    assert.ok(numbers[0] >= 1 && numbers[5] <= GAME_MAX[row.game], `${where}: in range`);
  }
});

// A shared prize is a fixed pool, so winners times amount must give the same total in every draw of a game.
test('in every draw, winners times the amount each got equals that game\'s pool', () => {
  const pools = {};
  for (const row of table()) {
    for (const level of [4, 5]) {
      const winners = Number(row[`winners_${level}`]);
      if (!winners) continue;
      (pools[`${row.game} ${level}-match`] ??= []).push(winners * Number(row[`each_${level}`]));
    }
  }
  for (const [name, totals] of Object.entries(pools)) {
    const pool = Math.round(Math.max(...totals) / 100_000) * 100_000;
    for (const total of totals) assert.ok(Math.abs(total / pool - 1) < POOL_TOLERANCE, `${name}: ${total} against a pool of ${pool}`);
  }
});

test(`the model is one weight per number, ${NUMBERS} in all, centred on zero`, () => {
  assert.equal(saved.weights.length, NUMBERS);
  for (const weight of saved.weights) assert.ok(Number.isFinite(weight) && Math.abs(weight) < 1, String(weight));
  assert.ok(Math.abs(mean(saved.weights)) < 0.001, `mean ${mean(saved.weights)}`);
});

test('nobody told the model about birthdays: it learned that 1 to 31 are played more', () => {
  const low = mean(saved.weights.slice(0, BIRTHDAY_MAX));
  const high = mean(saved.weights.slice(BIRTHDAY_MAX));
  console.log(`  mean weight for 1 to ${BIRTHDAY_MAX}: ${low.toFixed(3)}, for ${BIRTHDAY_MAX + 1} to ${NUMBERS}: ${high.toFixed(3)}`);
  assert.ok(low - high > 0.3, `${low} against ${high}`);
});

test('on draws the model never saw, numbers it rates as less played paid each winner more', () => {
  const { check } = saved;
  console.log(`  trained on ${check.trainedOn} draws, tested on the ${check.testedOn} after ${check.trainedTo}:`,
    `correlation ${check.correlation}, least played third ×${check.leastPlayedThird}, most played third ×${check.mostPlayedThird}`);
  assert.ok(check.trainedOn + check.testedOn === saved.draws);
  assert.ok(check.correlation < -0.4, `correlation ${check.correlation}`);
  assert.ok(check.leastPlayedThird > 1.2, `least played third ${check.leastPlayedThird}`);
  assert.ok(check.mostPlayedThird < 0.85, `most played third ${check.mostPlayedThird}`);
  assert.ok(check.halvesAgree > 0.8, `two halves of the data agree ${check.halvesAgree}`);
});

// If the method could find a pattern in noise, it would find one here too.
test('with the winner counts shuffled between draws, the same method finds nothing', () => {
  const draws = loadDraws();
  let seed = 20261228;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  const shuffled = draws.map(d => ({ ...d }));
  for (const game of Object.keys(GAME_MAX)) {
    const own = shuffled.filter(d => d.game === game);
    const numbers = own.map(d => d.numbers);
    for (let i = numbers.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
    }
    own.forEach((d, i) => { d.numbers = numbers[i]; });
  }
  const check = report(shuffled);
  console.log(`  shuffled: correlation ${check.correlation}, two halves agree ${check.halvesAgree}`);
  assert.ok(Math.abs(check.correlation) < 0.2, `correlation ${check.correlation}`);
  assert.ok(Math.abs(check.halvesAgree) < 0.4, `halves agree ${check.halvesAgree}`);
});
