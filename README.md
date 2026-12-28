# AI Smart Pick

A one-page lotto number picker for five games: Lotto 6/42, Mega Lotto 6/45, Super Lotto 6/49, Grand Lotto 6/55 and Ultra Lotto 6/58. Choose a game, choose 1 to 5 tickets, press Generate. A small trained model keeps the numbers that fewer people play.

**Try it: https://smart-pick-flax.vercel.app**

<img src="docs/screenshots/phone-first-visit.png" alt="AI Smart Pick on a phone: the list of five games, the Generate button and one ticket" width="250"> <img src="docs/screenshots/desktop-first-visit.png" alt="AI Smart Pick on a desktop: games on the left, the ticket and its chances on the right" width="560">

It is an unofficial helper for people who can't decide what numbers to play. It is not connected to PCSO.

The page has two tabs. **Pick numbers** has the games, your tickets and your chances. **How it works** explains the model and the four rules.

## What the AI does

After every draw, PCSO publishes how many tickets won each prize. When a draw has many winners, its numbers are ones that many people play. A small machine-learning model went through 642 draws from 2026 and learned, for each number from 1 to 58, how much more or less than average it is played.

<img src="docs/screenshots/model-chart.png" alt="Bar chart of how much each 6/58 number is played: numbers 1 to 31 sit above the average line, numbers from 32 up sit below it" width="560">

When you press Generate:

1. Your device makes up to 32 random sets of tickets. Every ticket passes the four rules below.
2. The model adds up how much each set's numbers are played.
3. The page shows the set that fewer people play, and says how it compares with the average.

This matters because the jackpot and the prizes for 4 and 5 matches are shared among the tickets that win them. Fewer winners means more for each.

### Does the model work?

It was trained on the first 449 draws and tested on the 193 after them, which it had never seen.

| In those later draws | A 4-match winner got |
| --- | --- |
| The third whose numbers the model rated least played | about 49% more than usual |
| The third it rated most played | about 33% less than usual |

How much it moves a single ticket, judged by draws the model did not learn from. The average number in each game is 100, and lower means fewer people play the ticket's numbers:

| Game | Any random ticket | After the four rules | After the model |
| --- | --- | --- | --- |
| 6/42 | 100 | about 94 | about 83 |
| 6/45 | 100 | about 95 | about 82 |
| 6/49 | 100 | about 96 | about 82 |
| 6/55 | 100 | about 93 | about 79 |
| 6/58 | 100 | about 94 | about 80 |

Two more checks run with the tests:

- **Shuffle test.** With the winner counts shuffled between draws, the same method finds nothing. So it is reading a real pattern, not noise.
- **Birthdays.** Nobody told the model about birthdays. From the winner counts alone it learned that 1 to 31 are played more than 32 and up.

### What the model is, exactly

One weight per number, 58 in all, fitted by ridge regression. That is machine learning at its smallest, and it is small on purpose. Richer versions were tried (pairs in a row, repeated last digits, number bands, separate weights for the larger games) and none did noticeably more on draws it had not seen.

AI also wrote the code. The page, the training script, the tests and this README were written with Claude Code from a written spec. The first tested version took under an hour. The model, the fifth game and the simpler screen followed the same day.

## What it cannot do

**No combination is more likely to win than any other.** Every combination has the same chance of being drawn. The model cannot change that, and it cannot tell which numbers will be drawn. No model can.

What it changes is who you would share a prize with.

Limits worth knowing:

- The effect is measured at 4 matches. It is weaker at 5 matches and cannot be measured for the jackpot, where winners are too rare.
- "Played about 15% less than average" is the model's estimate. PCSO does not publish which numbers people choose.
- The model has less than one year of draws. Habits can change.
- With 5 tickets a set uses most of the numbers, so the model does not choose, and the page says so.
- The page stays random on purpose. If it always showed the same least-played numbers, everyone using it would be playing them.

It also does not check a ticket against results, sell tickets, or show jackpot amounts and draw dates.

## Prizes

Since 1 February 2026 only the 3-match prize is a fixed amount. The 4-match and 5-match prizes are each a fixed pool, divided equally among the tickets that win it. The page shows a typical share with the word "about".

| Game | 3 matches | 4 matches, pool | 5 matches, pool | 4 matches, typical share | 5 matches, typical share |
| --- | --- | --- | --- | --- | --- |
| 6/42 | ₱20 | ₱1,000,000 | ₱1,100,000 | about ₱820 | about ₱48,000 |
| 6/45 | ₱30 | ₱1,100,000 | ₱1,200,000 | about ₱1,100 | about ₱57,000 |
| 6/49 | ₱50 | ₱1,200,000 | ₱1,300,000 | about ₱1,600 | about ₱110,000 |
| 6/55 | ₱60 | ₱1,300,000 | ₱1,400,000 | about ₱2,500 | about ₱180,000 |
| 6/58 | ₱100 | ₱1,400,000 | ₱1,500,000 | about ₱2,500 | about ₱190,000 |

A typical share is the middle amount a winner got over the 2026 draws in `model/draws.csv`. Check PCSO for current amounts.

## The four rules

Every ticket passes all four, before the model sees it.

| Rule | A ticket is skipped when | Why |
| --- | --- | --- |
| High numbers | Too few numbers are 32 or higher (fewer than 2 on 6/42, 6/45 and 6/49, fewer than 3 on 6/55 and 6/58) | Birthdays crowd the numbers 1 to 31 |
| No sequences | Five of the six numbers are equally spaced, such as 5, 10, 15, 20, 25 | Counting sequences are among the most played combinations |
| No long runs | Four or more numbers are in a row, such as 33, 34, 35, 36 | Runs are a common pattern pick |
| No times tables | Five or more numbers are multiples of the same number, 5 or higher | Multiples of one number are a common pattern pick |

Tickets made together also share no numbers, which slightly raises the chance of at least one prize. The rules keep between 50% and 73% of all combinations, depending on the game.

## How it is built

- **One file.** [`index.html`](index.html) holds the markup, the styles, the JavaScript and the model. No framework, no build step, no backend, and no network requests after the page loads.
- **The model runs on your device.** It is 58 numbers and five short functions inside that file. Nothing is sent anywhere.
- **Fair randomness.** Numbers come from `crypto.getRandomValues`, with no modulo bias. `Math.random` is never used.
- **Private.** No analytics, ads, cookies or accounts. The only thing saved is your last game and ticket count, on your own device.
- **Tested against the spec.** The tests read the scripts inside `index.html` and the expected values in the two spec files, so they test the code that ships, not a copy.

## Run it yourself

Open `index.html` in a browser. That file is the whole site. It needs no install and no server.

## Run the tests

The tests need Node 22 or newer. Playwright is a test-only dependency. The site does not use it.

```sh
npm install
npx playwright install chromium
npm test
```

| Command | What it runs |
| --- | --- |
| `npm test` | Everything, in about a minute and a half |
| `npm run test:logic` | The rules, the generator, the model and the wording checks |
| `npm run test:browser` | The real page in Chromium: layout, keyboard, clipboard, storage, speed, contrast |
| `npm run screenshots` | Phone and desktop screenshots, saved to `docs/screenshots/` |

One test is statistical (400,000 random tickets) and can fail by chance about once in 2,000 runs. Run it again if it does. The speed test needs a quiet computer: it fails if anything else is keeping the processor busy.

## Retrain the model

```sh
npm run collect   # add new draws to model/draws.csv
npm run train     # learn the weights again and write them into index.html
npm test
```

`collect` reads the daily result pages of The Summit Express, a news site that republishes PCSO's results, one page every 1.5 seconds. PCSO's own website refuses automated requests. Winner counts for 3, 4 and 5 matches exist only from February 2026, when those prizes became shared.

## What is in the repo

| Path | What it is |
| --- | --- |
| `index.html` | The site, model included |
| `model/draws.csv` | 684 draws from February to December 2026: numbers drawn and winners at each prize level |
| `model/train.js` | Learns the weights and checks them on draws held back |
| `model/collect.js` | Gathers new draws |
| `model/weights.json` | What the training produced |
| `docs/SPEC.md` | The spec the site was first built from, kept word for word |
| `docs/SPEC-CHANGES.md` | Every place the site now differs from that spec, and why |
| `docs/screenshots/` | Screenshots taken by the test tooling |
| `tests/` | Logic, model, wording and browser tests |
| `CLAUDE.md` | The working rules given to the AI coding assistant |

## Play responsibly

Unofficial tool, not connected to PCSO. For adults 18 and over. Lotto is a game of chance. Play only with money you can afford to lose.
