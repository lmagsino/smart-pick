// The model is data plus arithmetic, so it is tested like any other code: retrained from
// the draw table, compared with what is committed, and checked on draws it never saw.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, loadModel, modelSource } = require('./helpers/page-source');
const { setProblems } = require('./helpers/rules-oracle');
const spec = require('./helpers/spec');
const { loadDraws, train, build, pageModel, report } = require('../model/train');

const NUMBERS = 58;
const BIRTHDAY_MAX = 31;
const POOL_TOLERANCE = 0.002;
// Node's test runner records every getRandomValues call a test makes until the test yields, and
// dies with "Map maximum size exceeded" past about 16.7 million. So the heavy tests run one subtest
// per case, and these sizes keep each case far below that.
const SETS_PER_CASE = 1_000;
const TICKETS_PER_GAME = 5_000;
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

// From here on: the model as it runs inside index.html.

test('the model inside index.html is the trained model', () => {
  assert.deepEqual(loadModel().MODEL, pageModel(saved));
});

test('the model block is pure: no screen code, no storage, no Math.random', () => {
  assert.doesNotMatch(modelSource(), /document|window|localStorage|navigator|Math\s*\.\s*random/);
});

test('the page compares as many random sets as the changes file says', () => {
  const { candidateCount, MAX_LINES } = loadModel();
  for (let count = 1; count <= MAX_LINES; count++) assert.equal(candidateCount(count), spec.candidates[count], `${count} tickets`);
});

// generateLines is replaced by a queue of known sets, so the choice can be checked by hand.
test('the model keeps the least played of the sets it is given, and only asks for as many as it should', () => {
  const total = lines => lines.flat().reduce((sum, n) => sum + saved.weights[n - 1], 0);
  for (const [label, count] of [['6/42', 1], ['6/58', 1], ['6/45', 2], ['6/55', 5]]) {
    const real = loadModel();
    const game = real.GAMES.find(g => g.label === label);
    const offered = Array.from({ length: spec.candidates[count] + 3 }, () => real.generateLines(game, count));
    const calls = [];
    const fake = (...args) => { calls.push(args); return offered[calls.length - 1]; };
    const { pickLeastPlayed } = loadModel({ fake }, 'generateLines = fake;');
    const picked = pickLeastPlayed(game, count);
    const used = offered.slice(0, spec.candidates[count]);
    assert.equal(calls.length, used.length, `${label} × ${count}: sets asked for`);
    for (const args of calls) assert.deepEqual(args, [game, count]);
    assert.equal(picked, [...used].sort((a, b) => total(a) - total(b))[0], `${label} × ${count}: least played kept`);
  }
});

test(`${SETS_PER_CASE.toLocaleString('en-US')} sets kept by the model per game and ticket count contain only valid tickets`, async t => {
  const model = loadModel();
  for (const game of model.GAMES) {
    for (let count = 1; count <= model.MAX_LINES; count++) {
      await t.test(`${game.label} × ${count}`, () => {
        for (let i = 0; i < SETS_PER_CASE; i++) assert.deepEqual(setProblems(model.pickLeastPlayed(game, count), game, count), []);
      });
    }
  }
});

test('the play rate of a game\'s numbers averages exactly 1', () => {
  const { GAMES, playRate } = loadModel();
  for (const game of GAMES) {
    const rates = Array.from({ length: game.max }, (_, i) => playRate(game, i + 1));
    assert.ok(Math.abs(mean(rates) - 1) < 1e-9, game.label);
    const expected = Math.exp(saved.weights[8]) / mean(saved.weights.slice(0, game.max).map(Math.exp));
    assert.ok(Math.abs(playRate(game, 9) - expected) < 1e-9, `${game.label}: number 9`);
  }
});

// The fair comparison: weights learned from half the draws choose, weights from the other half judge.
test('tickets the model keeps are played less than plain random tickets, judged by draws it did not learn from', async t => {
  const draws = loadDraws();
  const chooser = train(draws.filter((_, i) => i % 2 === 0));
  const judge = train(draws.filter((_, i) => i % 2 === 1));
  const model = loadModel({ chooser }, 'MODEL.weights = chooser;');
  for (const game of model.GAMES) {
    await t.test(game.label, () => {
      const base = mean(judge.slice(0, game.max).map(Math.exp));
      const rate = line => mean(line.map(n => Math.exp(judge[n - 1]) / base));
      const pool = Array.from({ length: game.max }, (_, i) => i + 1);
      let plain = 0, rules = 0, kept = 0;
      for (let i = 0; i < TICKETS_PER_GAME; i++) {
        plain += rate(model.drawLine(pool));
        rules += rate(model.generateLines(game, 1)[0]);
        kept += rate(model.pickLeastPlayed(game, 1)[0]);
      }
      const [a, b, c] = [plain, rules, kept].map(sum => (sum / TICKETS_PER_GAME) * 100);
      console.log(`  ${game.label}, average number = 100: any random ticket ${a.toFixed(0)}, with the four rules ${b.toFixed(0)}, kept by the model ${c.toFixed(0)}`);
      assert.ok(Math.abs(a - 100) < 1.5, `${game.label}: plain tickets sit at the average (${a})`);
      assert.ok(b < a - 2, `${game.label}: the rules lower it (${b})`);
      assert.ok(c < b - 4, `${game.label}: the model lowers it further (${c})`);
    });
  }
});
