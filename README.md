# AI Smart Pick

A one-page lotto number picker for four Philippine games: 6/42, 6/49, 6/55 and 6/58. Choose a game, choose 1 to 5 tickets, press Generate.

**Try it: https://smart-pick-flax.vercel.app**

<img src="docs/screenshots/phone-light-first-visit.png" alt="AI Smart Pick on a phone, light theme" width="260"> <img src="docs/screenshots/phone-dark-first-visit.png" alt="AI Smart Pick on a phone, dark theme" width="260">

It is an unofficial helper for people who can't decide what numbers to play. It is not connected to PCSO.

## Why "AI"?

AI built this tool: the page, the tests and this README were written with Claude Code from a written spec. The first tested version took under an hour.

AI does **not** pick your numbers. They come from your device's secure random generator and are then checked against four fixed rules. No model runs when you press Generate, and nothing you do on the page leaves your device.

## What it does

- Shows the true jackpot odds for each game.
- Skips number patterns that many people play, so a jackpot is less likely to be shared.
- Makes sets of tickets that share no numbers, which slightly raises the chance of at least one prize.
- Explains each set under the result ("Why this set"), with figures counted from the tickets on screen.
- Shows the chances for the set: jackpot, any prize, and 3, 4 or 5 matches.
- Copies the numbers as text, one ticket per line, like `07-18-33-34-46-58`.
- Remembers the last game and ticket count on the device.
- Works on a phone and a desktop, in light and dark themes, and with the keyboard alone.

## What it cannot do

**No combination is more likely to win than any other.** Every combination has the same chance of being drawn, and AI Smart Pick cannot change that.

What the rules change is who you would share with. A jackpot is divided equally among the tickets that match all six numbers, so a combination that few people play is worth more if it comes up.

It also does not use past results, check a ticket against results, sell tickets, or show jackpot amounts and draw dates. Prize amounts are as listed by PCSO in 2026 and can change.

## The four rules

A ticket is shown only if it passes all four.

| Rule | A ticket is skipped when | Why |
| --- | --- | --- |
| High numbers | Too few numbers are 32 or higher (fewer than 2 on 6/42 and 6/49, fewer than 3 on 6/55 and 6/58) | Birthdays crowd the numbers 1 to 31 |
| No sequences | Five of the six numbers are equally spaced, such as 5, 10, 15, 20, 25 | Counting sequences are among the most played combinations |
| No long runs | Four or more numbers are in a row, such as 33, 34, 35, 36 | Runs are a common pattern pick |
| No times tables | Five or more numbers are multiples of the same number, 5 or higher | Multiples of one number are a common pattern pick |

Tickets made together also share no numbers. The rules keep between 50% and 73% of all combinations, depending on the game. The full reasoning, the numbers and the sources are in [`docs/SPEC.md`](docs/SPEC.md).

## How it is built

- **One file.** [`index.html`](index.html) holds the markup, the styles and the JavaScript. No framework, no build step, no backend, and no network requests after the page loads.
- **Fair randomness.** Numbers come from `crypto.getRandomValues`, with no modulo bias. `Math.random` is never used.
- **Private.** No analytics, ads, cookies or accounts. The only thing saved is your last game and ticket count, on your own device.
- **Tested against the spec.** The tests read the script inside `index.html` and the expected values in `docs/SPEC.md`, so they test the code that ships, not a copy.

## Run it yourself

Open `index.html` in a browser. That file is the whole site; it needs no install and no server.

## Run the tests

The tests need Node 22 or newer. Playwright is a test-only dependency; the site does not use it.

```sh
npm install
npx playwright install chromium
npm test
```

| Command | What it runs |
| --- | --- |
| `npm test` | Everything, in about 45 seconds |
| `npm run test:logic` | The rules, the generator and the wording checks |
| `npm run test:browser` | The real page in Chromium: layout, keyboard, clipboard, storage, speed, contrast |
| `npm run screenshots` | Phone and desktop screenshots, light and dark, saved to `docs/screenshots/` |

One test is statistical (400,000 random tickets) and can fail by chance about once in 2,000 runs. Run it again if it does.

## What is in the repo

| Path | What it is |
| --- | --- |
| `index.html` | The site |
| `docs/SPEC.md` | The spec the site was built from, kept word for word |
| `docs/screenshots/` | Screenshots taken by the test tooling |
| `tests/` | Logic, wording and browser tests |
| `CLAUDE.md` | The working rules given to the AI coding assistant |

`docs/SPEC.md` uses the project's first name, Smart Pick. Two things were added after it was written: the name AI Smart Pick and the "Why this set" explanation.

## Play responsibly

Unofficial tool, not connected to PCSO. For adults 18 and over. Lotto is a game of chance. Play only with money you can afford to lose.
