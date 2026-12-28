// A second, independent reading of the four rules in docs/SPEC.md. generateLines
// filters with passesRules, so checking its output with passesRules alone proves nothing.
const HIGH_FROM = 32;

function brokenRules(line, game) {
  const broken = [];

  if (line.filter(n => n >= HIGH_FROM).length < game.minHigh) broken.push('R1');

  const fives = line.map((_, skip) => line.filter((__, i) => i !== skip));
  const evenlySpaced = five => new Set(five.slice(1).map((n, i) => n - five[i])).size === 1;
  if (fives.some(evenlySpaced)) broken.push('R2');

  if ([0, 1, 2].some(i => line[i + 3] - line[i] === 3)) broken.push('R3');

  for (let k = 5; k <= game.max; k++) {
    if (line.filter(n => n % k === 0).length >= 5) { broken.push('R4'); break; }
  }

  return broken;
}

// Returns a list of problems; empty means the set is valid.
function setProblems(lines, game, count) {
  const problems = [];
  if (lines.length !== count) problems.push(`has ${lines.length} tickets, wanted ${count}`);
  const seen = new Set();
  for (const line of lines) {
    const text = line.join('-');
    if (line.length !== 6) problems.push(`${text}: not 6 numbers`);
    if (!line.every(n => Number.isInteger(n) && n >= 1 && n <= game.max)) problems.push(`${text}: out of range 1 to ${game.max}`);
    if (!line.every((n, i) => i === 0 || n > line[i - 1])) problems.push(`${text}: not sorted, or a number repeats`);
    const broken = brokenRules(line, game);
    if (broken.length) problems.push(`${text}: breaks ${broken.join(', ')}`);
    for (const n of line) {
      if (seen.has(n)) problems.push(`${text}: ${n} is already used in this set`);
      seen.add(n);
    }
  }
  return problems;
}

module.exports = { brokenRules, setProblems };
