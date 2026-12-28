# Smart Pick

A one-page lotto number generator for four Philippine games: 6/42, 6/49, 6/55 and 6/58. Pick a game, pick 1 to 5 tickets, press Generate.

It is an unofficial helper for people who can't decide what numbers to play. It is not connected to PCSO.

<img src="docs/screenshots/phone-light-first-visit.png" alt="Smart Pick on a phone, light theme" width="240"> <img src="docs/screenshots/phone-dark-first-visit.png" alt="Smart Pick on a phone, dark theme" width="240">

## What it does

- Shows the true jackpot odds for each game.
- Skips number patterns that many people play (birthday-only numbers, sequences, long runs, times tables), so a jackpot is less likely to be shared.
- Makes sets of tickets that share no numbers, which slightly raises the chance of at least one prize.
- Shows the chances for the set on screen: jackpot, any prize, and 3, 4 or 5 matches.
- Copies the numbers as text, one ticket per line, like `07-18-33-34-46-58`.
- Remembers the last game and ticket count on the device.

## What it can't do

**No combination is more likely to win than any other.** Every combination has the same chance of being drawn, and Smart Pick cannot change that.

It also does not use past results, check a ticket against results, sell tickets, or show jackpot amounts and draw dates. Prize amounts are as listed by PCSO in 2026 and can change.

## How to open it

Go to https://smart-pick-flax.vercel.app, or open `index.html` in a browser. That file is the whole site: no install, no server needed, and no network requests after it loads.

## How to run the tests

The tests need Node 22 or newer. Playwright is a test-only dependency; the site does not use it.

```sh
npm install
npx playwright install chromium
npm test
```

- `npm run test:logic` runs the rules, the generator and the wording checks (about 30 seconds).
- `npm run test:browser` opens `index.html` in Chromium and checks the screen.
- `npm run screenshots` saves phone and desktop screenshots, light and dark, to `docs/screenshots/`.

The tests read the script inside `index.html` and the expected values in `docs/SPEC.md`, so they test the code that ships. One test is statistical (400,000 random tickets) and can fail by chance about once in 2,000 runs; run it again if it does.

## How it was built

Built from the spec in [`docs/SPEC.md`](docs/SPEC.md) with help from AI (Claude Code). The number logic is the spec's reference code, unchanged.
