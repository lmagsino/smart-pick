# AI Smart Pick: changes to the spec

`docs/SPEC.md` is the original brief and is kept word for word. This file lists every place where the site now differs from it, and why. Where the two disagree, this file wins. The tests read their expected values from both files.

Decided on 28 December 2026. Leo asked for the new name, a model trained on PCSO results, a fifth game and a simpler screen. He left the details to Claude, so the details below are Claude’s choices and his to overrule.

## 1. Name

The site is called AI Smart Pick. The spec allows this: “Working name: Smart Pick. Rename freely.” The honesty statement and the footer disclaimer keep the spec’s wording, including the name “Smart Pick”.

The browser title and the description say which games the site is for, so that a search for them finds it: “AI Smart Pick: number picker for lotto 6/42 to 6/58”. The line of help under the title is “Can’t decide your lotto numbers? Pick a game and press Generate.” The title, the description and the help line name the games and nothing else: not PCSO and not the country. PCSO is still named where the spec names it, in the footer disclaimer and in the note on prize amounts, and where the page says whose published results the model learned from.

## 2. A fifth game: 6/45

The spec lists four games and says another 6-number game “needs only one more entry”. Mega Lotto 6/45 is that entry. It follows the same four rules. Like 6/42 and 6/49 it needs 2 numbers from 32 up.

| Added button | Game | Numbers | Combinations | Minimum from 32 up | Combinations allowed | Share of all combinations |
| --- | --- | --- | --- | --- | --- | --- |
| 6/45 | Mega Lotto 6/45 | 1 to 45 | 8,145,060 | 2 | 5,009,832 | 61.5% |

Odds for one ticket:

| Added game | 3 matches | 4 matches | 5 matches | Jackpot |
| --- | --- | --- | --- | --- |
| 6/45 | 1 in 45 | 1 in 733 | 1 in 34,808 | 1 in 8,145,060 |

Chance of at least one prize, by number of tickets in the set:

| Added game | 1 ticket | 2 tickets | 3 tickets | 4 tickets | 5 tickets | 5 fully random tickets, for comparison |
| --- | --- | --- | --- | --- | --- | --- |
| 6/45 | 2.38% | 4.76% | 7.14% | 9.50% | 11.87% | 11.36% |

These figures come from the spec’s own functions and were checked with a separate calculation.

## 3. Prizes for 4 and 5 matches are shared

The spec says “the smaller prizes are fixed” and lists a fixed amount for 4 and 5 matches. That stopped being true on 1 February 2026. Since then only the 3-match prize is a fixed amount. The 4-match and 5-match prizes are each a fixed pool, divided equally among the tickets that win it, so the amount per winner changes every draw.

This replaces the prize column of the spec’s games table:

| Game | 3 matches, fixed | 4 matches, pool | 5 matches, pool | 4 matches, typical share | 5 matches, typical share |
| --- | --- | --- | --- | --- | --- |
| 6/42 | ₱20 | ₱1,000,000 | ₱1,100,000 | ₱820 | ₱48,000 |
| 6/45 | ₱30 | ₱1,100,000 | ₱1,200,000 | ₱1,100 | ₱57,000 |
| 6/49 | ₱50 | ₱1,200,000 | ₱1,300,000 | ₱1,600 | ₱110,000 |
| 6/55 | ₱60 | ₱1,300,000 | ₱1,400,000 | ₱2,500 | ₱180,000 |
| 6/58 | ₱100 | ₱1,400,000 | ₱1,500,000 | ₱2,500 | ₱190,000 |

A typical share is the middle amount a winner got over the draws in `model/draws.csv`, rounded to two figures. The site shows it with the word “about”. The spec’s label stays: “prizes as listed by PCSO, check PCSO for current amounts”.

Sources: PCSO’s announcement of the new prize structure as reported by GMA News on 30 January 2026, and the draws themselves. In all 642 draws, winners times the amount each got equals the pool above. PCSO’s own website refuses automated requests, so its prize page was not read directly.

Two sentences of the spec change with it:

- “Skipping popular combinations matters only for the jackpot” becomes: it matters for the jackpot and for the 4-match and 5-match prizes, because all three are shared.
- “PCSO does not publish which numbers bettors choose, so the size of the benefit in pesos cannot be measured” still holds for the jackpot. For 4 matches it can now be measured, because PCSO publishes how many tickets won.

## 4. Past results may be used for one thing

The spec puts “using past results” out of scope. That now has one exception: the number of winners in past draws is used to estimate how much each number is played.

Still out of scope, and still never claimed: forecasting draws, and treating any number as more or less likely to be drawn because of past draws.

## 5. A trained model chooses among random sets

`model/train.js` learns one weight per number, 58 in all, from `model/draws.csv`. A weight says how much more or less than average a number is played. When a draw’s numbers are popular, more tickets win, and the model works backwards from the winner counts.

On each press the page:

1. makes several sets with the spec’s `generateLines`, unchanged, so every ticket still passes R1 to R4 and M1;
2. adds up the weights of each set’s numbers;
3. shows the set with the lowest total.

| Tickets in the set | Sets the model compares |
| --- | --- |
| 1 | 32 |
| 2 | 16 |
| 3 | 8 |
| 4 | 4 |
| 5 | 1 |

The first version compared 8, 4, 2, 2 and 1. Leo agreed to the larger numbers on 28 December 2026, after seeing what more sets gain and what they cost. For one 6/42 ticket:

| Sets compared | How much its numbers are played, where any random ticket is 100 | Share of all the numbers shown that are the six commonest |
| --- | --- | --- |
| 1, the four rules alone | 94 | 22% |
| 8 | 87 | 34% |
| 32 | 83 | 41% |
| 128 | 79 | 48% |

The middle column is judged by draws the model did not learn from. For tickets made with no rules and no model the last column would be 14%. Comparing more sets keeps lowering the middle column, but the page then shows nearly the same numbers on every press, and the people using it would end up sharing prizes with each other. 32 takes most of the gain and keeps the picks varied.

Fewer sets are compared for more tickets because a large set uses most of the numbers and leaves little to choose, and because making one takes longer. On 6/42 the middle column is 88 for 16 sets of two, 91 for 8 sets of three and 93 for 4 sets of four.

The page still has to answer within 50 ms. Pressed one at a time, the slowest of 8,000 single-ticket presses took 7 ms, where the first version took 3 ms. A script that fires thousands of presses without a pause is different: the browser has four times as many used random numbers to clear away, and about one press in 400 takes 20 to 30 ms. The slowest press of all is still a single set of five on 6/42, which the model does not touch.

With five tickets one set is made and nothing is compared: judged by draws the model did not learn from, comparing sets of five lowered how much their numbers are played by only 1 to 2 points in 100, and on 6/42 a set of five is the slowest thing the generator makes. The page says so in that case instead of naming the model.

One sentence of the spec no longer holds for the page: “Every allowed combination is equally likely to be generated.” It still holds for `generateLines`, and the acceptance test over 400,000 tickets still runs against `generateLines`. The page now leans toward sets that fewer people play. It stays random on purpose: if the page always showed the same least-played numbers, everyone using it would be playing them.

What the model has been shown to do, in `tests/model.test.js`:

- It was trained on the first 70% of the draws and tested on the rest. In the draws it rated least played, a 4-match winner got about 1.5 times the middle amount. In the draws it rated most played, about two-thirds.
- With the winner counts shuffled between draws, the same method finds nothing.

What it has not been shown to do: the effect is weaker at 5 matches and cannot be measured for the jackpot, where winners are too rare.

## 6. Screen

The screen has the spec’s parts. Five things change:

- Game buttons are a list of five rows, so the odds line up and can be compared. Each row shows the game’s full name, such as Ultra Lotto 6/58, which is how players know the games. The rows are separated by thin lines; the selected row is tinted and its circle is filled and ticked.
- Under the tickets, one line says how much the numbers are played compared with the average number in that game, and how many sets the model compared. It replaces the “Why this set” box.
- “How it works” explains the model before the four rules, with a chart of how much each number is played.
- “How it works” is a tab of its own. The spec asks for one screen with a collapsed section at the bottom. Leo asked on 28 December 2026 for a separate tab, so that the first page is clean and carries less. The page opens on “Pick numbers”. The honesty statement leads the second tab, and the footer stays under both. With JavaScript off there are no tabs: both parts show, one after the other.
- “Your chances” is on the “How it works” tab, straight after the honesty statement. The spec puts it on the first screen, under the tickets. Leo asked on 28 December 2026 to remove “Your chances” or at least simplify it. Taking it off the first tab and keeping it whole on the second is Claude’s choice, his to overrule. It still gives the jackpot chance, the chance of any prize and the table of prizes, for the game and the number of tickets picked, and the table is shown at once, as in the spec. The first tab keeps the jackpot odds beside each game. With JavaScript off the card would hold only blanks, so it is not shown.

## 7. Wording

The spec’s wording rules all stay, including every banned phrase. Added:

- The site may say that a model was trained on PCSO results and that it favours numbers fewer people play.
- The site must say, wherever it describes the model, that the model cannot make a number more likely to be drawn.
- The site must not add a delay or an effect that makes the model look busy.

## 8. Look

Leo asked for a look that is simple, white or light, and not styled like an AI product. The details are Claude’s choices.

- One look, and it is light. The spec asks for light and dark themes. The site is now light on every device, including one set to dark. Reading “make it white or light” as “no dark version” is Claude’s reading. The tests still open the page on a device set to dark, and check that it stays light and readable there.
- White cards on a paper-white page, near-black text, one deep blue for the main button and the selected game, and one small gold detail. No sparkle icons and no chat bubble.
- Leo pointed to white, red, yellow and blue. The site uses white, a deep blue and a little gold, in its own shades, and no red. The spec’s rule stands: it does not use PCSO’s logo or page design, and it is not made to look like PCSO’s site.

## What has not changed

The four rules and the no-shared-numbers rule, the reference code for the logic, the random source, the chances and the way each figure is written, the one-file site with no dependencies and no network requests, and everything in the spec’s “Out of scope” list except the single exception in section 4.
