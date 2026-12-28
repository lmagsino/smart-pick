// Every test reads the code that ships: the <script> blocks inside index.html.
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

const MODEL_EXPORTS = ['MODEL', 'candidateCount', 'crowdScore', 'playRate', 'setPlayRate', 'pickLeastPlayed'];

function block(id) {
  const match = readIndex().match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`));
  if (!match) throw new Error(`index.html has no <script id="${id}"> block`);
  return match[1];
}

const logicSource = () => block('logic');
const modelSource = () => block('model');

// Runs the logic block with nothing but `crypto` (and `Math`) in reach, so a
// reference to the screen (document, window, localStorage) fails here. `patch` is code
// run after the block, for a test that needs to replace one of its functions.
function loadLogic(overrides = {}, patch = '') {
  const scope = { crypto: globalThis.crypto, Math, ...overrides };
  const body = `${logicSource()}\n${patch}\nreturn { ${EXPORTS.join(', ')} };`;
  return new Function(...Object.keys(scope), body)(...Object.values(scope));
}

// The model block runs on top of the logic block, as it does in the page. `patch` as above, run after both.
function loadModel(overrides = {}, patch = '') {
  const scope = { crypto: globalThis.crypto, Math, ...overrides };
  const body = `${logicSource()}\n${modelSource()}\n${patch}\nreturn { ${[...EXPORTS, ...MODEL_EXPORTS].join(', ')} };`;
  return new Function(...Object.keys(scope), body)(...Object.values(scope));
}

module.exports = { ROOT, INDEX, readIndex, logicSource, modelSource, loadLogic, loadModel };
