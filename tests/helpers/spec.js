// Expected values are read from docs/SPEC.md and docs/SPEC-CHANGES.md themselves, so a
// test can't drift from them. SPEC-CHANGES.md wins where the two disagree.
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'docs', name), 'utf8');
const SPEC = read('SPEC.md');
const CHANGES = read('SPEC-CHANGES.md');

const cells = line => line.split('|').slice(1, -1).map(cell => cell.trim());

function tables(text) {
  const found = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('|')) {
      (current ??= []).push(cells(line));
    } else if (current) {
      found.push({ header: current[0], rows: current.slice(2) });
      current = null;
    }
  }
  return found;
}

function table(text, ...headerStart) {
  const match = tables(text).filter(t => headerStart.every((heading, i) => t.header[i] === heading));
  if (match.length !== 1) throw new Error(`Expected one table starting ${headerStart.join(' | ')}, found ${match.length}`);
  return match[0].rows;
}

const number = text => Number(text.replace(/[₱,]/g, ''));

// { "6/42": { 3: "₱20", 4: "₱820", 5: "₱48,000", pools: { 4: 1000000, 5: 1100000 } } }
// 3 is a fixed amount. 4 and 5 are a typical share of a pool, shown with "about".
const prizes = Object.fromEntries(table(CHANGES, 'Game', '3 matches, fixed').map(([label, fixed3, pool4, pool5, share4, share5]) => (
  [label, { 3: fixed3, 4: share4, 5: share5, pools: { 4: number(pool4), 5: number(pool5) } }]
)));

// [{ label: "6/42", name, max, combinations, minHigh, prizes }], lowest game first
const games = [...table(SPEC, 'Button', 'Game'), ...table(CHANGES, 'Added button', 'Game')]
  .map(([label, name, range, combinations, minHigh]) => (
    { label, name, max: number(range.split(' to ')[1]), combinations: number(combinations), minHigh: number(minHigh), prizes: prizes[label] }
  ))
  .sort((a, b) => a.max - b.max);

// [{ label, ticket: [n × 6], text: "01-02-…", expected: "Accept" | "Reject", rule }]
const ruleCases = table(SPEC, 'Game', 'Ticket', 'Expected').map(([label, text, expected, rule]) => (
  { label, text, ticket: text.split('-').map(Number), expected, rule }
));

// { "6/42": { 3: "1 in 37", 4: "1 in 555", 5: "1 in 24,286", jackpot: "1 in 5,245,786" } }
const oneTicketOdds = Object.fromEntries([...table(SPEC, 'Game', '3 matches'), ...table(CHANGES, 'Added game', '3 matches')]
  .map(([label, m3, m4, m5, jackpot]) => [label, { 3: m3, 4: m4, 5: m5, jackpot }]));

// { "6/42": ["2.91%", "5.81%", "8.70%", "11.58%", "14.46%"] } and the fully random column
const anyPrizeRows = [...table(SPEC, 'Game', '1 ticket'), ...table(CHANGES, 'Added game', '1 ticket')];
const anyPrize = Object.fromEntries(anyPrizeRows.map(row => [row[0], row.slice(1, 6)]));
const fiveRandom = Object.fromEntries(anyPrizeRows.map(row => [row[0], row[6]]));

// { "6/42": 2628520 }
const allowed = Object.fromEntries([
  ...table(SPEC, 'Game', 'Combinations allowed').map(([label, count]) => [label, number(count)]),
  ...table(CHANGES, 'Added button', 'Game').map(row => [row[0], number(row[5])]),
]);

// { 1: 32, 2: 16, 3: 8, 4: 4, 5: 1 }: how many random sets the model compares
const candidates = Object.fromEntries(table(CHANGES, 'Tickets in the set').map(([count, sets]) => [number(count), number(sets)]));

const quote = heading => {
  const match = SPEC.split(heading)[1].match(/\n> (.+)\n/);
  if (!match) throw new Error(`No quoted text after "${heading}"`);
  return match[1];
};
const honestyStatement = quote('Honesty statement, shown in the How it works section:');
const footerDisclaimer = quote('Footer disclaimer:');

const referenceCode = SPEC.match(/```js\n([\s\S]*?)```/)[1];
// The one function of the reference code that has changed: section 9 of the changes file.
const changedGenerateLines = CHANGES.match(/```js\n([\s\S]*?)```/)[1];

module.exports = { games, ruleCases, oneTicketOdds, anyPrize, fiveRandom, allowed, candidates, honestyStatement, footerDisclaimer, referenceCode, changedGenerateLines };
