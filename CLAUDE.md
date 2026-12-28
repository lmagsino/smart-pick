# Smart Pick: rules for Claude sessions

Leo's personal project: a one-page lotto number generator. The spec is `docs/SPEC.md`.

## The spec

- `docs/SPEC.md` is saved word for word. Never change a number, rule, wording or test in it.
- Follow it exactly. Use its reference code for the logic as written.
- If something in it looks wrong or unclear, stop and ask Leo. Don't fix it yourself.
- Build nothing from "Out of scope".

## How to work

- Show a short plan, then go ahead without waiting.
- Write tests first, from "Acceptance tests".
- The site stays one `index.html` with no dependencies. Tests live in separate files and test the code that is really inside `index.html`, not a copy of it.
- Build the logic, then the screen.
- Design: its own clean, friendly look, for a phone first. Don't copy PCSO's name, logo, colours or page design. No casino style, no flashing effects, nothing that pushes people to play more.
- Open it in a real browser at 360 px and desktop width, in light and dark, and show Leo screenshots.

## Check your own work, as if someone else wrote it

- Read `docs/SPEC.md` again from the top and compare every section with `index.html`, including the exact wording and the banned phrases.
- Run every acceptance test from a clean start and show the real output.
- Try to break it: tap Generate quickly 50 times, switch games while on 5 tickets, block localStorage, block the clipboard, use only the keyboard.
- Fix what you find, one small commit per fix, with a test where possible.
- Finish only when every acceptance test passes. Show a table (test, result, proof), then say what you couldn't check.

## Git and GitHub

- Git identity, for this repo only, never the global config: `Leo Magsino Jr <leo.magsino819@gmail.com>`.
- Before the first commit in a fresh clone, show Leo `git config user.name`, `git config user.email` and `git remote -v`.
- GitHub only as `lmagsino`, with its login used for this repo only: `GH_TOKEN="$(gh auth token --user lmagsino)" gh …`, and a repo-local credential helper for pushes. Don't change gh's active account, the global git config or SSH keys. If `lmagsino` isn't logged in, stop and tell Leo.
- The only remote is the private repo `lmagsino/smart-pick`. Push only there.
- Granular commits: small steps, one idea per commit, push after each one. Run the related tests before each commit.
- Never force-push, rewrite pushed history or make the repo public.
- Don't publish or deploy the site without Leo's OK.
- The site is live at https://smart-pick-flax.vercel.app (Vercel project `smart-pick` in Leo's personal account). Deploy only on his OK, from this folder, with `npx vercel deploy --prod`. The GitHub repo is not connected to Vercel, so a push does not deploy; keep it that way.
- `.vercelignore` publishes `index.html` only. After a deploy, check that `/CLAUDE.md` and `/docs/SPEC.md` return 404. If the Vercel CLI writes `.env.local`, delete it: the site needs no token.

## Personal project rules

- Use nothing from Leo's employer: no code, data, repos, connectors, API keys, email or GitHub organisation. The one exception is the Claude Code login.
- Never put the employer's name or the macOS username in any file or commit. Write `~` and relative paths.
- Another project, PayBench, runs on this Mac. Don't touch `~/paybench` or its ports, and don't stop processes you didn't start. Run heavy tests one at a time.
