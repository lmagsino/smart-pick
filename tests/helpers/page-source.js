// Every test reads the code that ships: the <script id="logic"> block inside index.html.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const INDEX = path.join(ROOT, 'index.html');

const EXPORTS = [
  'GAMES', 'PICK', 'HIGH_FROM', 'MAX_LINES',
  'comb', 'randomInt', 'drawLine', 'passesRules', 'generateLines', 'anyPrizeChance', 'matchChance',
];

function readIndex() {
  return fs.readFileSync(INDEX, 'utf8');
}

function logicSource() {
  const match = readIndex().match(/<script id="logic">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('index.html has no <script id="logic"> block');
  return match[1];
}

// Runs the logic block with nothing but `crypto` (and `Math`) in reach, so a
// reference to the screen (document, window, localStorage) fails here.
function loadLogic(overrides = {}) {
  const scope = { crypto: globalThis.crypto, Math, ...overrides };
  const body = `${logicSource()}\nreturn { ${EXPORTS.join(', ')} };`;
  return new Function(...Object.keys(scope), body)(...Object.values(scope));
}

module.exports = { ROOT, INDEX, readIndex, logicSource, loadLogic };
