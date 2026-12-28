# Lotto number generator project spec

Dec 28, 2026 · @Leo

## What to build

Build a one-page website that generates lotto numbers for four Philippine lotto games: 6/42, 6/49, 6/55 and 6/58. The visitor picks a game, optionally picks how many tickets (1 to 5), and presses Generate. The site does all the math in the background and shows the numbers with the true chances.

It is an unofficial helper for people who cannot decide what numbers to play. It does not sell tickets, check results or predict draws.

Working name: Smart Pick. Rename freely.

## What the math can and cannot do

No calculation can make a combination more likely to be drawn, so the site improves the three things math can improve and is honest about the rest.

Every six-number combination has the same chance in a fair draw. A ticket’s jackpot chance is fixed at 1 in the number of combinations for its game. The site must never claim otherwise.

| What the site does | What it improves | Size of the effect |
| --- | --- | --- |
| Shows the true jackpot odds on each game button | The visitor’s choice of game | A 6/42 ticket is 7.7 times more likely to hit the jackpot than a 6/58 ticket |
| Makes sets of tickets that share no numbers | The chance that at least one ticket wins a prize | 5 tickets on 6/58: 5.70% with no shared numbers, 5.58% with 5 fully random tickets |
| Skips combinations that many people play | The size of the jackpot share if the ticket wins | In 2022, 433 tickets with the same pattern split one 6/55 jackpot and got about ₱545,000 each |

Two limits apply. Tickets with no shared numbers win the same number of small prizes on average; they only make it less likely that every ticket loses. Skipping popular combinations matters only for the jackpot, because PCSO divides the jackpot equally among winning tickets while prizes for 3, 4 and 5 matches are fixed amounts.

## Screen and user flow

The whole site is one screen, designed for a phone first. The visitor needs two taps at most: choose a game, press Generate.

From top to bottom:

1.  Title and one line of help. Example: “Can’t decide? Pick a game and press Generate.”
2.  Game buttons. Four buttons: 6/42, 6/49, 6/55, 6/58. Each shows its jackpot odds, for example “1 in 5,245,786”. One game is always selected.
3.  Ticket count. A stepper from 1 to 5, default 1, labelled “Tickets”.
4.  Generate button. Large and full width on phones. Each press replaces the result with a new set.
5.  Result. One row per ticket, six numbers shown as balls, sorted low to high, two digits each (07, 33). A “Copy numbers” button copies all rows as text, one ticket per line, in the form 07-18-33-34-46-58.
6.  Your chances. For the current result: the jackpot chance, the chance of any prize, and a small table of prizes for 3, 4 and 5 matches with the odds of each.
7.  How it works. A collapsed section with the four rules in plain words and the honesty statement from the wording rules.
8.  Footer. The disclaimer from the wording rules.

Behaviour:

- The page opens with one generated ticket already showing, so it is never empty.
- Changing the game or the ticket count generates a new set at once, so the result always matches the settings.
- The site remembers the last game and ticket count on that device. A first visit starts on 6/42 with 1 ticket.
- The site shows no ticket prices, jackpot amounts or draw dates.

## Games supported

The site supports four PCSO games in which the player picks 6 different numbers. All game data lives in one config list, so another 6-number game such as 6/45 needs only one more entry.

| Button | Game | Numbers | Combinations (jackpot odds are 1 in this) | Minimum numbers from 32 up | Prize for 3 / 4 / 5 matches |
| --- | --- | --- | --- | --- | --- |
| 6/42 | Lotto 6/42 | 1 to 42 | 5,245,786 | 2 | ₱20 / ₱800 / ₱24,000 |
| 6/49 | Super Lotto 6/49 | 1 to 49 | 13,983,816 | 2 | ₱50 / ₱1,200 / ₱50,000 |
| 6/55 | Grand Lotto 6/55 | 1 to 55 | 28,989,675 | 3 | ₱60 / ₱1,500 / ₱100,000 |
| 6/58 | Ultra Lotto 6/58 | 1 to 58 | 40,475,358 | 3 | ₱100 / ₱2,000 / ₱120,000 |

In all four games a ticket wins a prize with 3 or more matches, the jackpot is divided equally among winning tickets, and the smaller prizes are fixed. Prize amounts are as published in 2026 and can change, so the site labels them “prizes as listed by PCSO, check PCSO for current amounts”.

## Smart Pick rules

A ticket is shown only if it passes four rules. The rules remove combinations that many people play; they do not remove combinations that are less likely to be drawn, because none are.

| Rule | A ticket is rejected when | Example rejected | Reason |
| --- | --- | --- | --- |
| R1 High numbers | Fewer than the game’s minimum are 32 or higher (2 for 6/42 and 6/49, 3 for 6/55 and 6/58) | 03-07-12-19-25-30 | Birthdays crowd the numbers 1 to 31 |
| R2 No sequences | Any five of the six numbers are equally spaced | 09-18-27-36-45-54 and 05-10-15-20-25-41 | Counting sequences are among the most played combinations |
| R3 No long runs | Four or more numbers are in a row | 08-33-34-35-36-50 | Runs are a common pattern pick |
| R4 No times tables | Five or more numbers are multiples of the same number, 5 or higher | 07-14-28-35-42-49 | Multiples of one number are a common pattern pick |

One more rule covers sets: tickets generated together share no numbers (M1). Two numbers in a row are allowed.

The rules keep a large part of each game, counted exactly by checking every combination:

| Game | Combinations allowed | Share of all combinations |
| --- | --- | --- |
| 6/42 | 2,628,520 | 50.1% |
| 6/49 | 10,156,334 | 72.6% |
| 6/55 | 15,440,428 | 53.3% |
| 6/58 | 24,042,907 | 59.4% |

Every allowed combination is equally likely to be generated.

The evidence comes from other lotteries and one PCSO draw. A study of five million combinations played in the Dutch Lotto, by Wang, Potter van Loon, van den Assem and van Dolder found that players favour birthday numbers and low numbers, and that the most popular combinations are sequences and patterns chosen hundreds of times. On 1 October 2022 the Grand Lotto 6/55 draw was 09-18-27-36-45-54 and 433 bettors shared the jackpot. Stephen Woodcock of the University of Technology Sydney lists similar cases in the UK and South Africa.

PCSO does not publish which numbers bettors choose, so the size of the benefit in pesos cannot be measured.

## How a set is generated

The generator draws fair random tickets and throws away any that break a rule, which keeps every allowed combination equally likely.

1.  Take the numbers from 1 to the game’s maximum, minus any numbers already used by earlier tickets in this set.
2.  Draw 6 different numbers with a fair shuffle that uses crypto.getRandomValues. Never use Math.random. Sort them low to high.
3.  If the ticket breaks any rule, discard it and draw again, up to 200 times.
4.  If no ticket is found, discard the whole set and start again. This happens on 6/42 with 5 tickets when earlier tickets have used up the numbers from 32 up.
5.  Show the set.

Use this reference code for the logic and keep it separate from the screen code. It ran in Node 22 on 80,000 generated sets across every game and ticket count. Every ticket was valid, an average set took under 2 ms and the slowest took 18 ms.

```js
const GAMES = [
  { id: "6-42", label: "6/42", name: "Lotto 6/42", max: 42, minHigh: 2, prizes: { 3: 20, 4: 800, 5: 24000 } },
  { id: "6-49", label: "6/49", name: "Super Lotto 6/49", max: 49, minHigh: 2, prizes: { 3: 50, 4: 1200, 5: 50000 } },
  { id: "6-55", label: "6/55", name: "Grand Lotto 6/55", max: 55, minHigh: 3, prizes: { 3: 60, 4: 1500, 5: 100000 } },
  { id: "6-58", label: "6/58", name: "Ultra Lotto 6/58", max: 58, minHigh: 3, prizes: { 3: 100, 4: 2000, 5: 120000 } },
];
const PICK = 6, HIGH_FROM = 32, MAX_LINES = 5;

// Number of ways to choose k from n.
function comb(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

// Fair random whole number from 0 to n-1 (no modulo bias).
function randomInt(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % n;
}

// Six different numbers from pool, sorted low to high.
function drawLine(pool) {
  const p = pool.slice();
  for (let i = 0; i < PICK; i++) {
    const j = i + randomInt(p.length - i);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p.slice(0, PICK).sort((a, b) => a - b);
}

// line must be sorted low to high.
function passesRules(line, game) {
  // R1: enough numbers from 32 up
  if (line.filter(x => x >= HIGH_FROM).length < game.minHigh) return false;
  // R2: no five of the six equally spaced
  for (let skip = 0; skip < PICK; skip++) {
    const s = line.filter((_, i) => i !== skip);
    const step = s[1] - s[0];
    if (s.every((x, i) => i === 0 || x - s[i - 1] === step)) return false;
  }
  // R3: no four numbers in a row
  let run = 1;
  for (let i = 1; i < PICK; i++) {
    run = line[i] === line[i - 1] + 1 ? run + 1 : 1;
    if (run >= 4) return false;
  }
  // R4: no five multiples of the same number (5 or higher)
  for (let k = 5; k * 5 <= game.max; k++) {
    if (line.filter(x => x % k === 0).length >= 5) return false;
  }
  return true;
}

// count tickets that pass the rules and share no numbers with each other.
function generateLines(game, count) {
  const all = Array.from({ length: game.max }, (_, i) => i + 1);
  for (let attempt = 0; attempt < 1000; attempt++) {
    const used = new Set();
    const lines = [];
    while (lines.length < count) {
      const pool = all.filter(x => !used.has(x));
      let line = null;
      for (let t = 0; t < 200 && !line; t++) {
        const c = drawLine(pool);
        if (passesRules(c, game)) line = c;
      }
      if (!line) break; // dead end: start the whole set again
      line.forEach(x => used.add(x));
      lines.push(line);
    }
    if (lines.length === count) return lines;
  }
  throw new Error("Could not generate tickets");
}

// Exact chance that at least one of count no-overlap tickets matches 3 or more.
function anyPrizeChance(game, count) {
  const total = comb(game.max, PICK);
  const rest = game.max - PICK * count;
  let miss = 0;
  (function walk(i, used, ways) {
    if (i === count) { miss += ways * comb(rest, PICK - used); return; }
    for (let a = 0; a <= 2 && used + a <= PICK; a++) walk(i + 1, used + a, ways * comb(PICK, a));
  })(0, 0, 1);
  return 1 - miss / total;
}

// Chance that one ticket matches exactly m numbers.
function matchChance(game, m) {
  return (comb(PICK, m) * comb(game.max - PICK, PICK - m)) / comb(game.max, PICK);
}
```

## Chances shown to the visitor

The site computes every chance with the functions above. The tables below are the values it must produce.

- Jackpot with k tickets: k in comb(max, 6). Show it as “1 in N”, where N is the combinations divided by k, rounded to a whole number.
- Any prize with k tickets: anyPrizeChance(game, k). Show it as “about 1 in N” and as a percent with two decimals.
- One ticket matching exactly m numbers: matchChance(game, m).

Odds for one ticket:

| Game | 3 matches | 4 matches | 5 matches | Jackpot |
| --- | --- | --- | --- | --- |
| 6/42 | 1 in 37 | 1 in 555 | 1 in 24,286 | 1 in 5,245,786 |
| 6/49 | 1 in 57 | 1 in 1,032 | 1 in 54,201 | 1 in 13,983,816 |
| 6/55 | 1 in 79 | 1 in 1,643 | 1 in 98,604 | 1 in 28,989,675 |
| 6/58 | 1 in 92 | 1 in 2,035 | 1 in 129,729 | 1 in 40,475,358 |

Chance of at least one prize, by number of tickets in the set:

| Game | 1 ticket | 2 tickets | 3 tickets | 4 tickets | 5 tickets | 5 fully random tickets, for comparison |
| --- | --- | --- | --- | --- | --- | --- |
| 6/42 | 2.91% | 5.81% | 8.70% | 11.58% | 14.46% | 13.71% |
| 6/49 | 1.86% | 3.72% | 5.58% | 7.44% | 9.29% | 8.98% |
| 6/55 | 1.33% | 2.66% | 3.99% | 5.32% | 6.65% | 6.49% |
| 6/58 | 1.14% | 2.28% | 3.42% | 4.56% | 5.70% | 5.58% |

Nearly all of these prizes are the 3-match prize. On 6/42 that prize is ₱20.

## Wording rules

The site describes only effects that are true. It never says or implies that its numbers are more likely to be drawn.

Phrases the site may use:

- “Every combination has the same chance of being drawn.”
- “Less likely to share the jackpot.”
- “Your tickets share no numbers, which slightly raises the chance of at least one prize.”
- “True odds for every game.”

Phrases the site must not use:

- “Higher chance of winning” or “increase your chance of winning the jackpot”
- “Winning numbers” or “lucky numbers” for generated tickets
- “Guaranteed” or “sure win”
- “Prediction”, or “hot”, “cold” or “due” numbers

Honesty statement, shown in the How it works section:

> Every combination has the same chance of being drawn. Smart Pick cannot change that. It avoids number patterns that many people play, so a jackpot is less likely to be shared, and it gives you tickets that share no numbers.

Footer disclaimer:

> Unofficial tool, not connected to PCSO. For adults 18 and over. Lotto is a game of chance. Play only with money you can afford to lose.

The site uses its own name and look. It does not use PCSO’s logo, colours or page design.

## Technical requirements

The site is one self-contained index.html file with plain HTML, CSS and JavaScript, and it needs no server.

- No dependencies. No framework, no build step, no backend, no network requests after the page loads.
- Randomness. Use crypto.getRandomValues through randomInt as in the reference code. Math.random is not allowed.
- Structure. Game data in the GAMES list. Logic in pure functions, separate from the code that updates the screen.
- Layout. Phone first, usable at 360 px wide, also comfortable on a desktop. Light and dark themes.
- Speed. A new set appears within 50 ms of pressing Generate.
- Memory. Save the last game and ticket count in localStorage inside try/catch. The page works the same if storage is unavailable.
- Copy. Call navigator.clipboard.writeText from the button’s click handler and show “Copied” or a short failure message.
- Accessibility. Real buttons, visible keyboard focus, the result announced through an aria-live region, AA colour contrast, reduced-motion setting respected.
- Privacy. No analytics, ads, cookies or accounts.

## Acceptance tests

The build is done when every check below passes.

- [ ] comb(42,6), comb(49,6), comb(55,6) and comb(58,6) return 5,245,786, 13,983,816, 28,989,675 and 40,475,358.
- [ ] passesRules gives the expected result for every ticket in the table below.
- [ ] For each game and each ticket count from 1 to 5, 10,000 generated sets contain only valid tickets: 6 different numbers in range, sorted, passing all rules, with no number repeated inside a set.
- [ ] The chances on screen match the two tables in the section above for every game and ticket count.
- [ ] Over 400,000 single 6/42 tickets, each number from 1 to 31 appears in 11.3% to 11.9% of tickets and each number from 32 to 42 in 21.6% to 22.2%.
- [ ] Changing the game or the ticket count shows a new set at once, and the ticket count cannot leave the range 1 to 5.
- [ ] Copy numbers produces one line per ticket in the form 07-18-33-34-46-58.
- [ ] The page is usable at 360 px wide in light and dark themes and makes no network requests after loading.
- [ ] None of the banned phrases appear anywhere, and the honesty statement and the footer disclaimer are present.

| Game | Ticket | Expected | Rule tested |
| --- | --- | --- | --- |
| 6/58 | 01-02-03-04-05-06 | Reject | R1, R2, R3 |
| 6/55 | 09-18-27-36-45-54 | Reject | R2, R4 |
| 6/55 | 05-15-25-35-45-55 | Reject | R2, R4 |
| 6/58 | 03-07-12-19-25-30 | Reject | R1 |
| 6/58 | 04-11-23-31-40-52 | Reject | R1 (6/58 needs 3 from 32 up) |
| 6/42 | 02-09-17-25-31-40 | Reject | R1 (6/42 needs 2 from 32 up) |
| 6/58 | 10-20-30-40-50-57 | Reject | R2 |
| 6/58 | 08-33-34-35-36-50 | Reject | R3 |
| 6/58 | 07-14-28-35-42-49 | Reject | R4 |
| 6/58 | 11-22-33-44-55-58 | Reject | R2, R4 |
| 6/58 | 04-17-33-34-46-58 | Accept | Two in a row is allowed |
| 6/58 | 06-33-34-35-47-52 | Accept | Three in a row is allowed |
| 6/55 | 08-21-32-41-47-55 | Accept | |
| 6/49 | 03-12-26-38-39-45 | Accept | |
| 6/49 | 04-11-23-31-40-41 | Accept | 6/49 needs only 2 from 32 up |
| 6/42 | 05-14-22-29-36-41 | Accept | |

## Out of scope

Version 1 only generates numbers and shows chances.

- Predicting draws, or using past results, hot, cold or due numbers
- Checking a ticket against results, or showing jackpot amounts and draw dates
- Selling tickets, payments, accounts, ads
- More than 5 tickets in a set, System play and wheeling
- Digit games such as 2D, 3D, 4D and 6D
- Letting the visitor lock favourite numbers

## Sources

Game rules and prizes come from PCSO and a 2026 results page; the rule evidence comes from one study and two news reports. All odds, percentages and counts were computed for this spec and checked by counting every combination and by simulation.

- PCSO: Lotto 6/42: combinations, prizes, shared jackpot
- PCSO: Ultra Lotto 6/58: combinations, prizes, shared jackpot
- The Summit Express, PCSO lotto result, 1 January 2026: fixed consolation prizes for all games
- Inquirer, 2 October 2022: 433 bettors share the Grand Lotto 6/55 jackpot
- Wang, Potter van Loon, van den Assem and van Dolder, Number preferences in lotteries, 2016: which numbers and combinations players choose
- Stephen Woodcock, University of Technology Sydney, 2022: popular patterns and shared jackpots in other countries
