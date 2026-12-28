// "Phrases the site must not use" from docs/SPEC.md, each widened to its stem so a
// near miss ("guarantee", "predicts", "lucky pick") fails too.
const BANNED = [
  { phrase: 'Higher chance of winning', pattern: /higher\s+chance\s+of\s+winning/i },
  { phrase: 'increase your chance of winning the jackpot', pattern: /increase\s+your\s+chance/i },
  { phrase: 'Winning numbers', pattern: /winning\s+numbers?/i },
  { phrase: 'lucky numbers', pattern: /luck/i },
  { phrase: 'Guaranteed', pattern: /guarantee/i },
  { phrase: 'sure win', pattern: /sure\s+win/i },
  { phrase: 'Prediction', pattern: /predict/i },
  { phrase: 'hot', pattern: /\bhot\b/i },
  { phrase: 'cold', pattern: /\bcold\b/i },
  { phrase: 'due', pattern: /\bdue\b/i },
];

module.exports = { BANNED };
