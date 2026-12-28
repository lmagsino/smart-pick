// Expected values are read from docs/SPEC.md itself, so a test can't drift from the spec.
const fs = require('node:fs');
const path = require('node:path');

const SPEC = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'SPEC.md'), 'utf8');

const cells = line => line.split('|').slice(1, -1).map(cell => cell.trim());

function tables() {
  const found = [];
  let current = null;
  for (const line of SPEC.split('\n')) {
    if (line.startsWith('|')) {
      (current ??= []).push(cells(line));
    } else if (current) {
      found.push({ header: current[0], rows: current.slice(2) });
      current = null;
    }
  }
  return found;
}

function table(...headerStart) {
  const match = tables().filter(t => headerStart.every((text, i) => t.header[i] === text));
  if (match.length !== 1) throw new Error(`Expected one spec table starting ${headerStart.join(' | ')}, found ${match.length}`);
  return match[0].rows;
}

const number = text => Number(text.replace(/,/g, ''));

// [{ label: "6/42", name, max, combinations, minHigh, prizes: { 3, 4, 5 } }]
const games = table('Button', 'Game').map(([label, name, range, combinations, minHigh, prizes]) => {
  const [p3, p4, p5] = prizes.split('/').map(p => p.trim());
  return { label, name, max: number(range.split(' to ')[1]), combinations: number(combinations), minHigh: number(minHigh), prizes: { 3: p3, 4: p4, 5: p5 } };
});

// [{ label, ticket: [n × 6], text: "01-02-…", expected: "Accept" | "Reject", rule }]
const ruleCases = table('Game', 'Ticket', 'Expected').map(([label, text, expected, rule]) => (
  { label, text, ticket: text.split('-').map(Number), expected, rule }
));

// { "6/42": { 3: "1 in 37", 4: "1 in 555", 5: "1 in 24,286", jackpot: "1 in 5,245,786" } }
const oneTicketOdds = Object.fromEntries(table('Game', '3 matches').map(([label, m3, m4, m5, jackpot]) => (
  [label, { 3: m3, 4: m4, 5: m5, jackpot }]
)));

// { "6/42": ["2.91%", "5.81%", "8.70%", "11.58%", "14.46%"] } and the fully random column
const anyPrizeRows = table('Game', '1 ticket');
const anyPrize = Object.fromEntries(anyPrizeRows.map(row => [row[0], row.slice(1, 6)]));
const fiveRandom = Object.fromEntries(anyPrizeRows.map(row => [row[0], row[6]]));

// { "6/42": 2628520 }
const allowed = Object.fromEntries(table('Game', 'Combinations allowed').map(([label, count]) => [label, number(count)]));

const quote = heading => {
  const match = SPEC.split(heading)[1].match(/\n> (.+)\n/);
  if (!match) throw new Error(`No quoted text after "${heading}"`);
  return match[1];
};
const honestyStatement = quote('Honesty statement, shown in the How it works section:');
const footerDisclaimer = quote('Footer disclaimer:');

const referenceCode = SPEC.match(/```js\n([\s\S]*?)```/)[1];

module.exports = { games, ruleCases, oneTicketOdds, anyPrize, fiveRandom, allowed, honestyStatement, footerDisclaimer, referenceCode };
