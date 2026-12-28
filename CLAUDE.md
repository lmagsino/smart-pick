# AI Smart Pick: rules for Claude sessions

Leo's personal project: a one-page lotto number generator. The spec is `docs/SPEC.md`, written when the name was Smart Pick. `docs/SPEC-CHANGES.md` lists every place the site now differs from it.

## The spec

- `docs/SPEC.md` is saved word for word. Never change a number, rule, wording or test in it.
- Follow it exactly. Use its reference code for the logic as written.
- If something in it looks wrong or unclear, stop and ask Leo. Don't fix it yourself.
- Build nothing from "Out of scope", except the one use of past results described in `docs/SPEC-CHANGES.md`.
- Changes to the spec go in `docs/SPEC-CHANGES.md`, never in `docs/SPEC.md`. Where the two disagree, the changes file wins. The tests read expected values from both. Leo asked for those changes on 28 Dec 2026 (the name, a trained model, 6/45, a simpler screen) and left the details to Claude, so a detail there can be wrong: if one looks wrong, ask him.
- The honesty statement keeps the spec's wording, "Smart Pick cannot change that".

## The model

- "AI" is a small trained model: one weight per number, learned by `model/train.js` from the winner counts in `model/draws.csv`. It rates how much numbers are played. The page makes several random sets with `generateLines` and shows the one the model rates least played.
- It cannot tell which numbers will be drawn, and the site must never say or hint that it can. No "more likely to be drawn", no forecasting words, no delay or effect that makes the model look busy. The tests enforce this.
- Every figure the site shows about the model comes from the trained model itself. After new draws: `npm run collect`, `npm run train`, `npm test`. `train` rewrites `model/weights.json` and the `const MODEL` line in `index.html`. Never edit either by hand.
- Downloaded result pages stay in the git-ignored `tmp/pages/`. Only the draw table is committed.
- `generateLines` is the spec's reference code plus one check, added on 28 Dec 2026 (section 9 of `docs/SPEC-CHANGES.md`): it gives up a set at once when the numbers from 32 up cannot cover the tickets still to make. Leo answered "yes" to a message that asked about a deploy and about this change together, and Claude read it as covering both, so confirm with him if he questions it. The check must never change which sets come out. A shortcut that never restarts a set does change them, and `tests/logic.test.js` catches it. Don't change the generator further without his go-ahead.
- The page compares 32, 16, 8, 4 and 1 sets for 1 to 5 tickets (`SETS_COMPARED` in `index.html`, the table in section 5 of `docs/SPEC-CHANGES.md`). Leo chose these on 28 Dec 2026 after seeing what more sets gain and cost. Don't raise them without asking him: more sets show the same few numbers on every press.
- Leo said no on 28 Dec 2026 to a line that says what a ticket is worth on average. Don't add one.

## How to work

- Show a short plan, then go ahead without waiting.
- Write tests first, from "Acceptance tests".
- The site stays one `index.html` with no dependencies. Tests live in separate files and test the code that is really inside `index.html`, not a copy of it.
- Build the logic, then the screen.
- Design: its own clean, friendly look, for a phone first. Don't copy PCSO's name, logo, colours or page design. No casino style, no flashing effects, nothing that pushes people to play more.
- Open it in a real browser at 360 px and desktop width, and show Leo screenshots.
- The look Leo asked for on 28 Dec 2026: simple, white or light, not styled like an AI product. One light look on every device (no dark version: Claude's reading of "make it white or light", his to overrule), white and near-black with one deep blue and a small gold detail, no sparkle icons.
- The title, the description and the help line name the games (Lotto 6/42 to Ultra Lotto 6/58) and nothing else: not PCSO, not the country. PCSO stays where the spec names it (footer, prize note) and where the page says whose results the model learned from.
- Two tabs since 28 Dec 2026, at Leo's request: "Pick numbers" opens first, "How it works" holds the explanation. He wants the first tab clean and short, so new explanation goes on the second tab. "Your chances" is on the second tab too: he asked to remove or simplify it, and moving it there whole is Claude's choice, his to overrule.

## Check your own work, as if someone else wrote it

- Read `docs/SPEC.md` again from the top and compare every section with `index.html`, including the exact wording and the banned phrases.
- Run every acceptance test from a clean start and show the real output.
- The speed test needs a quiet machine. When it fails, check `uptime` and run it again on its own before looking for a cause in the page.
- Try to break it: tap Generate quickly 50 times, switch games while on 5 tickets, block localStorage, block the clipboard, use only the keyboard.
- Fix what you find, one small commit per fix, with a test where possible.
- Finish only when every acceptance test passes. Show a table (test, result, proof), then say what you couldn't check.

## Git and GitHub

- Git identity, for this repo only, never the global config: the name and email on the existing commits (`git log -1 --format='%an <%ae>'`).
- Before the first commit in a fresh clone, show Leo `git config user.name`, `git config user.email` and `git remote -v`.
- GitHub only as `lmagsino`, with its login used for this repo only: `GH_TOKEN="$(gh auth token --user lmagsino)" gh …`, and a repo-local credential helper for pushes. Don't change gh's active account, the global git config or SSH keys. If `lmagsino` isn't logged in, stop and tell Leo.
- The only remote is `lmagsino/smart-pick`, public since 28 Dec 2026 at Leo's request. Push only there. Everything committed is public, so commit nothing private.
- Granular commits: small steps, one idea per commit, push after each one. Run the related tests before each commit.
- Never force-push or rewrite pushed history.
- Don't publish or deploy the site without Leo's OK.
- The site is live at https://smart-pick-flax.vercel.app (Vercel project `smart-pick` in Leo's personal account). Deploy only on his OK, from this folder, with `npx vercel deploy --prod`. The GitHub repo is not connected to Vercel, so a push does not deploy; keep it that way.
- `.vercelignore` publishes `index.html` only. After a deploy, check that `/CLAUDE.md` and `/docs/SPEC.md` return 404. If the Vercel CLI writes `.env.local`, delete it: the site needs no token.

## Personal project rules

- Use nothing from Leo's employer: no code, data, repos, connectors, API keys, email or GitHub organisation. The one exception is the Claude Code login.
- Never put the employer's name or the macOS username in any file or commit. Write `~` and relative paths.
- Other projects run on this Mac. Don't touch their folders or ports, and don't stop processes you didn't start. Run heavy tests one at a time.
