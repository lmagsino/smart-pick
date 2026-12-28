// Learns one weight per number from PCSO winner counts: how much more or less than
// average each number is played. It says nothing about which numbers will be drawn.
//
//   node model/train.js   retrain from model/draws.csv, write model/weights.json, put the
//                         new model into index.html and print the check
const fs = require('node:fs');
const path = require('node:path');

const GAMES = { '6/42': 42, '6/45': 45, '6/49': 49, '6/55': 55, '6/58': 58 };
const GAME_LIST = Object.keys(GAMES);
const MIN_JACKPOT = { '6/42': 10e6, '6/45': 15e6, '6/49': 25e6, '6/55': 45e6, '6/58': 75e6 };
const NUMBERS = 58;
const RIDGE = 1;
const TRAIN_SHARE = 0.7;

const comb = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r); };
const matchChance = (max, k) => (comb(6, k) * comb(max - 6, 6 - k)) / comb(max, 6);
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const median = xs => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const corr = (a, b) => {
  const ma = mean(a), mb = mean(b);
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return ab / Math.sqrt(aa * bb);
};

// Draws that have a winner count at every prize level, oldest first.
function loadDraws(file = path.join(__dirname, 'draws.csv')) {
  const [header, ...lines] = fs.readFileSync(file, 'utf8').trim().split('\n');
  const names = header.split(',');
  return lines
    .map(line => Object.fromEntries(line.split(',').map((cell, i) => [names[i], cell])))
    .filter(r => r.winners_3 !== '' && r.winners_4 !== '' && r.winners_5 !== '' && Number(r.winners_3) > 0 && Number(r.winners_4) > 0)
    .map(r => ({
      game: r.game, max: GAMES[r.game], date: r.date, weekday: new Date(`${r.date}T00:00:00Z`).getUTCDay(),
      numbers: r.numbers.split('-').map(Number), jackpot: Number(r.jackpot),
      w3: Number(r.winners_3), w4: Number(r.winners_4), w5: Number(r.winners_5), each4: Number(r.each_4), each5: Number(r.each_5),
    }))
    .sort((a, b) => (a.date === b.date ? GAME_LIST.indexOf(a.game) - GAME_LIST.indexOf(b.game) : a.date < b.date ? -1 : 1));
}

// Weighted ridge regression. Rows are sparse: [[column, value], ...].
function ridge(rows, y, weights, penalty) {
  const p = penalty.length;
  const A = Array.from({ length: p }, (_, j) => { const row = new Float64Array(p + 1); row[j] = penalty[j]; return row; });
  rows.forEach((row, r) => {
    for (const [j, v] of row) {
      A[j][p] += weights[r] * v * y[r];
      for (const [k, u] of row) A[j][k] += weights[r] * v * u;
    }
  });
  for (let c = 0; c < p; c++) {
    let pivot = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[pivot][c])) pivot = r;
    [A[c], A[pivot]] = [A[pivot], A[c]];
    for (let r = c + 1; r < p; r++) {
      const f = A[r][c] / A[c][c];
      if (f) for (let k = c; k <= p; k++) A[r][k] -= f * A[c][k];
    }
  }
  const x = new Array(p).fill(0);
  for (let c = p - 1; c >= 0; c--) {
    let s = A[c][p];
    for (let k = c + 1; k < p; k++) s -= A[c][k] * x[k];
    x[c] = s / A[c][c];
  }
  return x;
}

// PCSO publishes no sales figures. Tickets sold are implied by the 3-match count, and the
// level near a draw is the same game's two draws before and two after, never the draw itself.
function nearbySales(draws) {
  const implied = draws.map(d => Math.log(d.w3 / matchChance(d.max, 3)));
  const near = new Array(draws.length);
  for (const game of GAME_LIST) {
    const ids = draws.map((d, i) => (d.game === game ? i : -1)).filter(i => i >= 0);
    ids.forEach((i, pos) => {
      const around = [pos - 2, pos - 1, pos + 1, pos + 2].filter(q => q >= 0 && q < ids.length).map(q => implied[ids[q]]);
      near[i] = around.length ? mean(around) : implied[i];
    });
  }
  return { implied, near };
}

// One weight per number, from three kinds of evidence, each weighted by how noisy it is:
//   level  3-match winners against the stand-in for sales   (a drawn number counts 3/6)
//   r43    4-match to 3-match ratio, which needs no sales   (counts 1/6)
//   r54    5-match to 4-match ratio                         (counts 1/6)
// The fractions follow from a ticket needing k of the 6 drawn numbers.
function train(draws) {
  const { implied, near } = nearbySales(draws);
  const games = GAME_LIST.length;
  const BASE = games * 3 + 7, OFFSETS = games * 2, FIRST_NUMBER = BASE + OFFSETS;
  const numberCells = (d, scale) => d.numbers.map(n => [FIRST_NUMBER + n - 1, scale]);
  const rows = [], y = [], kinds = [], counting = [];
  draws.forEach((d, i) => {
    const g = GAME_LIST.indexOf(d.game);
    const jackpot = Math.log(Math.max(d.jackpot, MIN_JACKPOT[d.game]) / MIN_JACKPOT[d.game]);
    rows.push([[g * 3, 1], [g * 3 + 1, jackpot], [g * 3 + 2, near[i] - 13.5], [games * 3 + d.weekday, 1], ...numberCells(d, 3 / 6)]);
    y.push(implied[i]); kinds.push('level'); counting.push(1 / d.w3);
    rows.push([[BASE + g, 1], ...numberCells(d, 1 / 6)]);
    y.push(Math.log(d.w4 / d.w3)); kinds.push('r43'); counting.push(1 / d.w4 + 1 / d.w3);
    if (d.w5 > 0) {
      rows.push([[BASE + games + g, 1], ...numberCells(d, 1 / 6)]);
      y.push(Math.log(d.w5 / d.w4)); kinds.push('r54'); counting.push(1 / d.w5 + 1 / d.w4);
    }
  });
  const penalty = [...new Array(FIRST_NUMBER).fill(0.01), ...new Array(NUMBERS).fill(RIDGE)];
  const extra = { level: 0.03, r43: 0.01, r54: 0.01 }; // noise beyond counting noise, re-estimated below
  let beta;
  for (let pass = 0; pass < 3; pass++) {
    let weights = kinds.map((kind, r) => 1 / (counting[r] + extra[kind]));
    const scale = mean(weights);
    weights = weights.map(w => w / scale);
    beta = ridge(rows, y, weights, penalty);
    const residual = rows.map((row, r) => y[r] - row.reduce((s, [j, v]) => s + v * beta[j], 0));
    for (const kind of Object.keys(extra)) {
      const ids = kinds.map((k, r) => (k === kind ? r : -1)).filter(r => r >= 0);
      extra[kind] = Math.max(1e-4, mean(ids.map(r => residual[r] ** 2)) - mean(ids.map(r => counting[r])));
    }
  }
  const raw = beta.slice(FIRST_NUMBER);
  const centre = mean(raw);
  return raw.map(w => Number((w - centre).toFixed(3)));
}

const rating = (weights, numbers) => numbers.reduce((s, n) => s + weights[n - 1], 0);

// How the model does on draws after the ones it was trained on.
function report(draws) {
  const cut = Math.floor(draws.length * TRAIN_SHARE);
  const weights = train(draws.slice(0, cut));
  const later = draws.slice(cut);
  const points = [];
  for (const game of GAME_LIST) {
    const own = later.filter(d => d.game === game);
    const mid = median(own.map(d => d.each4));
    for (const d of own) points.push({ rating: rating(weights, d.numbers), prize: d.each4 / mid });
  }
  points.sort((a, b) => a.rating - b.rating);
  const third = Math.floor(points.length / 3);
  const odd = train(draws.filter((_, i) => i % 2 === 0)), even = train(draws.filter((_, i) => i % 2 === 1));
  return {
    trainedOn: cut, testedOn: later.length, trainedTo: draws[cut - 1].date,
    correlation: Number(corr(points.map(p => p.rating), points.map(p => Math.log(p.prize))).toFixed(2)),
    leastPlayedThird: Number(median(points.slice(0, third).map(p => p.prize)).toFixed(2)),
    mostPlayedThird: Number(median(points.slice(-third).map(p => p.prize)).toFixed(2)),
    halvesAgree: Number(corr(odd, even).toFixed(2)),
  };
}

// What a 4-match and a 5-match winner usually got: the median over the draws.
function typicalShares(draws) {
  return Object.fromEntries(GAME_LIST.map(game => {
    const own = draws.filter(d => d.game === game);
    return [game, { 4: Math.round(median(own.map(d => d.each4))), 5: Math.round(median(own.filter(d => d.w5 > 0).map(d => d.each5))) }];
  }));
}

// Everything the page needs. `weights` come from all the draws; `check` from holding the last 30% back.
function build(draws = loadDraws()) {
  return { draws: draws.length, from: draws[0].date, to: draws[draws.length - 1].date, weights: train(draws), typical: typicalShares(draws), check: report(draws) };
}

// The part of the model that index.html carries.
const pageModel = ({ draws, weights, check }) => ({ draws, weights, check });

function writeIntoPage(model) {
  const file = path.join(__dirname, '..', 'index.html');
  const page = fs.readFileSync(file, 'utf8');
  const line = /^const MODEL = .*;$/m;
  if (!line.test(page)) throw new Error('index.html has no "const MODEL = ...;" line to replace');
  fs.writeFileSync(file, page.replace(line, () => `const MODEL = ${JSON.stringify(pageModel(model))};`));
}

module.exports = { loadDraws, train, report, typicalShares, build, pageModel, rating };

if (require.main === module) {
  const model = build();
  fs.writeFileSync(path.join(__dirname, 'weights.json'), `${JSON.stringify(model)}\n`);
  writeIntoPage(model);
  console.log(`model/weights.json: ${model.draws} draws, ${model.from} to ${model.to}`);
  console.log(model.check);
}
