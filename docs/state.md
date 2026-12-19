# State

Where the work stands and what will bite you. This is the file to read first after a pause, a restart, or a
handover; `docs/decisions.md` says why things are the way they are, this says what they are.

## Where it stands

- `main` carries **all eight phases** of `docs/academy-builder/references/10-build-phases.md` (0 through 7), with
  the gaps in "What is left" below rather than a phase waiting to start. The old line here said "phase 6 is next"
  long after 6 and 7 had shipped; a map that lags the code is worse than no map.
- The local push gate (`npm run push`) is types, lint, unit tests (335), the corpus lint, the schema/migration drift
  check and the build - about a minute. It does **not** run the browser suite.
- CI (`.github/workflows/ci.yml`) runs, on every push to `main` against a real Postgres 14 service on a four-core
  runner: the same gates, `npm audit --audit-level=high`, the browser suite (72 tests, ~1.7 minutes), the
  **performance budget** (Lighthouse, median of three runs per URL, numbers printed in the log, assertions are
  `error`), and the **backup and restore rehearsal** (dump + assets + proofs, restored into a second database, app booted
  against it, one proof file read back off the restored disk, restore cost printed). `workflow_dispatch` is on, and the latency logs, the screenshots and the budget
  reports upload as artifacts.

## What is left

Nothing in the phase list is unbuilt. What remains is either a decision only the owner can make or a check that
needs something this box does not have:

- **His six decisions, in the order they block**: (1) **the mail provider** - an account, a domain and a key, because
  until `MAIL_PROVIDER` is set nobody can sign in at all and the sign-in page says so out loud (`src/lib/mail.ts`);
  (2) the payment provider (PayPal or a Stripe registration abroad - Paymob is ruled out by the product's scope, see
  `docs/decisions.md`); (3) where backups are stored and how often (the scripts and the CI rehearsal exist, the
  schedule does not); (4) the log sink and the alert destination (`ALERT_WEBHOOK_URL` is the seam); (5) the three legal
  blanks - entity and registration, privacy contact, governing law - then a lawyer's review; (6) whether Amiri stays
  (125KB of the 229KB of fonts, headings only). Only (1) blocks a first user; (2) and (5) block money, (3) and (4)
  block operating it responsibly, and (6) blocks nothing.
- **Track landing pages are an open product question, not build work.** There is no `/tracks/[slug]` page, so a
  per-track OG image has nowhere to be emitted from; whether tracks get landing pages at all is the owner's call.
  If they do, the image comes almost free: the lesson poster is a page Playwright screenshots at 1080x1350.
- **A real screen-reader pass.** Phase 7's acceptance says "accessibility with a real screen reader". The suite runs
  axe and asserts no serious or critical violation, which is not the same thing: axe cannot hear a heading level
  announced.
- **A real phone on a slow network.** Lighthouse emulates a mid-range phone over 4G; a device in a hand is the thing
  phase 7 asks for.
- **Field INP.** Lighthouse cannot measure it; TBT stands in as its lab proxy, and the audit says so.
- **Session rotation does not happen**, and that is this version's behaviour rather than a gap in the tests. When a
  session passes its update age (24h), better-auth 1.7.29 extends `expires_at` on the same row and keeps the token
  (`dist/api/routes/session.mjs`, the `needsRefresh` branch), so there is no new token for a test to assert. The
  consequence: a copied cookie stays valid until the session is signed out or expires, and sign-out is asserted
  (`tests/e2e/session-cookie.spec.ts`). Turning rotation on is a code change on top of the library, not a switch.
- **The rate-limit windows are in the process**, which is correct for one server and is the thing that has to move to
  a shared store the day there are two.
- ~~The editor has no step anchors~~ done: the report's link carries the step id, the editor finds the step's line in
  the source with the same functions the importer used to name it, and the line is selected. A step the source no
  longer has says so rather than landing on the nearest heading (`tests/e2e/editor-step.spec.ts`).

## The rule that keeps fix-forward safe

**A red CI on a commit must not stay red past the next unit.** The next unit does not start until CI on the
pushed commit is green; if it is red, that commit is the work until it is green. Nothing deploys from `main`,
so fix-forward is acceptable - but only at one commit deep, never three units later, which is how the first
flake hid.

Check it with the token the box already holds at `~/.config/gexo/github-token`:

    curl -s -H "Authorization: token $(cat ~/.config/gexo/github-token)" \
      "https://api.github.com/repos/abodo-git/gexo-academy/actions/runs?per_page=3"

The run's own log carries the reading worth citing: `gate latency:` and `gate box:` lines at the end of the
End-to-end step.

## Operational notes

- **Free the ports before any suite run.** A killed or interrupted suite leaves `next start` on 3100 and the
  PGlite server on 5433, and `scripts/push.sh` refuses to start on a busy port (correctly: it would test
  someone else's server). Kill by pid, not by name:

      for port in 3100 5433; do
        pid=$(ss -ltnp | grep ":$port " | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -1)
        [ -n "$pid" ] && kill -9 "$pid"
      done

- **Bracket your pkill patterns.** `pkill -f "next start -p 3100"` matches the shell that is running it and
  kills your own command; `pkill -f "next[ ]start -p 3100"` does not. The same applies to `db[-]server.ts`.
- **Do not chain a commit with the gate in one command.** A shell call here has a two-minute limit and
  `npm run gate` can exceed it, which leaves the commit unlanded and the tree dirty with no error to read.
  Commit in its own call.
- **The GitHub token** lives in the vault and reaches a command through
  `~/.config/gexo/github-token`; materialise it with `tools vault write-file` and point the symlink at what it
  returns. Never copy the secret into a file of your own.
- **A long gate or suite** cannot run inside one shell call. Launch it with
  `setsid nohup npm run push > /tmp/pushX.log 2>&1 &` and poll the log.
