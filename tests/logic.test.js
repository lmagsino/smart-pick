const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, loadLogic, logicSource, readIndex } = require('./helpers/page-source');
const { brokenRules, setProblems } = require('./helpers/rules-oracle');
const spec = require('./helpers/spec');

const SETS_PER_CASE = 10_000;
const UNIFORMITY_TICKETS = 400_000;
const LOW_BAND = [11.3, 11.9]; // percent of tickets, numbers 1 to 31
const HIGH_BAND = [21.6, 22.2]; // percent of tickets, numbers 32 to 42

const gameFor = (logic, label) => logic.GAMES.find(game => game.label === label);
const oneIn = chance => `1 in ${Math.round(1 / chance).toLocaleString('en-US')}`;
const percent = chance => `${(chance * 100).toFixed(2)}%`;

test('comb(42,6), comb(45,6), comb(49,6), comb(55,6) and comb(58,6)', () => {
  const { comb } = loadLogic();
  assert.equal(comb(42, 6), 5_245_786);
  assert.equal(comb(45, 6), 8_145_060);
  assert.equal(comb(49, 6), 13_983_816);
  assert.equal(comb(55, 6), 28_989_675);
  assert.equal(comb(58, 6), 40_475_358);
});

test('GAMES matches the games tables in the spec and in its changes', () => {
  const logic = loadLogic();
  assert.equal(spec.games.length, 5);
  assert.deepEqual(logic.GAMES.map(g => g.label), spec.games.map(g => g.label));
  for (const expected of spec.games) {
    const game = gameFor(logic, expected.label);
    assert.equal(game.id, expected.label.replace('/', '-'));
    assert.equal(game.name, expected.name);
    assert.equal(game.max, expected.max);
    assert.equal(game.minHigh, expected.minHigh);
    assert.equal(logic.comb(game.max, logic.PICK), expected.combinations);
    for (const m of [3, 4, 5]) assert.equal(`₱${game.prizes[m].toLocaleString('en-US')}`, expected.prizes[m], `${game.label}, ${m} matches`);
  }
});

// The shared prizes in the changes file are not typed in by hand: they come from the draw table.
test('the typical 4- and 5-match shares are the middle amounts in the draw table, to two figures', () => {
  const { typical } = JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'weights.json'), 'utf8'));
  for (const game of spec.games) {
    for (const m of [4, 5]) {
      const rounded = Number(typical[game.label][m].toPrecision(2));
      assert.equal(`₱${rounded.toLocaleString('en-US')}`, game.prizes[m], `${game.label}, ${m} matches`);
    }
  }
});

// Counting 6/55 and 6/58 the same way takes minutes, so the two smallest games stand for the method.
test('the rules keep exactly the number of combinations the spec and its changes count', () => {
  const logic = loadLogic();
  for (const label of ['6/42', '6/45']) {
    const game = gameFor(logic, label);
    let kept = 0;
    const line = [];
    (function walk(from) {
      if (line.length === logic.PICK) { if (logic.passesRules(line, game)) kept++; return; }
      for (let n = from; n <= game.max - (logic.PICK - line.length - 1); n++) { line.push(n); walk(n + 1); line.pop(); }
    })(1);
    assert.equal(kept, spec.allowed[label], label);
  }
});

test('passesRules gives the expected result for every ticket in the spec table', async t => {
  const logic = loadLogic();
  assert.equal(spec.ruleCases.length, 16);
  for (const row of spec.ruleCases) {
    await t.test(`${row.label} ${row.text} → ${row.expected}`, () => {
      const passed = logic.passesRules(row.ticket, gameFor(logic, row.label));
      assert.equal(passed ? 'Accept' : 'Reject', row.expected);
    });
  }
});

// Not from the spec: its "R2" row (10-20-30-40-50-57) also breaks R4, so no spec row fails on R2 alone.
test('extra: a ticket that breaks only R2 is rejected', () => {
  const logic = loadLogic();
  const game = gameFor(logic, '6/58');
  const onlyR2 = [3, 14, 25, 36, 47, 51];
  assert.deepEqual(brokenRules(onlyR2, game), ['R2']);
  assert.equal(logic.passesRules(onlyR2, game), false);
});

test('extra: passesRules agrees with an independent reading of the rules on 200,000 unfiltered tickets', () => {
  const logic = loadLogic();
  for (const game of logic.GAMES) {
    const pool = Array.from({ length: game.max }, (_, i) => i + 1);
    for (let i = 0; i < 50_000; i++) {
      const line = logic.drawLine(pool);
      assert.equal(logic.passesRules(line, game), brokenRules(line, game).length === 0, `${game.label} ${line.join('-')}`);
    }
  }
});

test(`${SETS_PER_CASE.toLocaleString('en-US')} generated sets per game and ticket count contain only valid tickets`, async t => {
  const logic = loadLogic();
  assert.equal(logic.MAX_LINES, 5);
  for (const game of logic.GAMES) {
    for (let count = 1; count <= logic.MAX_LINES; count++) {
      await t.test(`${game.label} × ${count}`, () => {
        for (let i = 0; i < SETS_PER_CASE; i++) {
          const problems = setProblems(logic.generateLines(game, count), game, count);
          assert.deepEqual(problems, []);
        }
      });
    }
  }
});

test(`over ${UNIFORMITY_TICKETS.toLocaleString('en-US')} single 6/42 tickets every number lands in its band`, () => {
  const logic = loadLogic();
  const game = gameFor(logic, '6/42');
  const seen = new Array(game.max + 1).fill(0);
  for (let i = 0; i < UNIFORMITY_TICKETS; i++) {
    for (const n of logic.generateLines(game, 1)[0]) seen[n]++;
  }
  const outside = [];
  let lowMin = 100, lowMax = 0, highMin = 100, highMax = 0;
  for (let n = 1; n <= game.max; n++) {
    const share = (seen[n] / UNIFORMITY_TICKETS) * 100;
    const [min, max] = n < logic.HIGH_FROM ? LOW_BAND : HIGH_BAND;
    if (share < min || share > max) outside.push(`${n}: ${share.toFixed(3)}%`);
    if (n < logic.HIGH_FROM) { lowMin = Math.min(lowMin, share); lowMax = Math.max(lowMax, share); }
    else { highMin = Math.min(highMin, share); highMax = Math.max(highMax, share); }
  }
  console.log(`  1 to 31: ${lowMin.toFixed(2)}% to ${lowMax.toFixed(2)}%   32 to 42: ${highMin.toFixed(2)}% to ${highMax.toFixed(2)}%`);
  assert.deepEqual(outside, []);
});

test('matchChance and comb produce the spec\'s one-ticket odds table', () => {
  const logic = loadLogic();
  for (const game of logic.GAMES) {
    const expected = spec.oneTicketOdds[game.label];
    for (const m of [3, 4, 5]) assert.equal(oneIn(logic.matchChance(game, m)), expected[m], `${game.label}, ${m} matches`);
    assert.equal(`1 in ${logic.comb(game.max, logic.PICK).toLocaleString('en-US')}`, expected.jackpot);
  }
});

test('anyPrizeChance produces the spec\'s any-prize table', () => {
  const logic = loadLogic();
  for (const game of logic.GAMES) {
    const got = [1, 2, 3, 4, 5].map(count => percent(logic.anyPrizeChance(game, count)));
    assert.deepEqual(got, spec.anyPrize[game.label], game.label);
    const fullyRandom = 1 - (1 - logic.anyPrizeChance(game, 1)) ** 5;
    assert.equal(percent(fullyRandom), spec.fiveRandom[game.label], `${game.label}, 5 fully random`);
  }
});

// The GAMES rows are data and follow docs/SPEC-CHANGES.md (checked above). Every function is the spec's.
test('the logic in index.html is the spec\'s reference code, unchanged apart from the GAMES rows', () => {
  const withoutRows = code => code.trim().replace(/const GAMES = \[\n(  \{.*\},\n)+\];/, 'const GAMES = [];');
  assert.notEqual(withoutRows(spec.referenceCode), spec.referenceCode.trim(), 'the GAMES rows were found');
  assert.equal(withoutRows(logicSource()), withoutRows(spec.referenceCode));
});

test('Math.random is never used', () => {
  assert.doesNotMatch(readIndex(), /Math\s*\.\s*random/);
  const noRandom = Object.create(Math, { random: { value() { throw new Error('Math.random was called'); } } });
  const logic = loadLogic({ Math: noRandom });
  for (const game of logic.GAMES) logic.generateLines(game, logic.MAX_LINES);
});

test('the logic block holds no screen code', () => {
  assert.doesNotMatch(logicSource(), /\b(document|window|localStorage|navigator|addEventListener)\b/);
});
