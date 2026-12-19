# Gexo Academy

A skills academy where every lesson ends with something the learner does and
proves. Built to the specification in `docs/academy-builder/`.

Arabic is the original, not a translation: the default tree is `/ar`, the
document is `dir="rtl"`, and the CSS uses logical properties from the first line.
English is prepared through `next-intl` and lives in `messages/en.json`.

## What exists today

Phases 0 and 1: the app, the database, sign-in, the permission function, the design
tokens, the base components, and the gates that prove them; then the content core - the
lesson format and its linter, the import path with stable step ids, and the screens that
show a lesson and the catalogue. The three lessons in `content/lessons/` are drafts:
lesson 1 is the user's own text, lessons 2 and 3 are marked `sample: true`. Nothing is
published, so the home page still says so in its empty state rather than inventing a
course.

| Phase                            | State                                                             |
| -------------------------------- | ----------------------------------------------------------------- |
| 0 Foundation                     | built, gates green locally, CI written and not yet run on GitHub  |
| 1 Content core                   | built: linter, corpus, importer, catalogue, read-only lesson page |
| 2 Learning loop                  | not started                                                       |
| 3 Admin and editor               | not started                                                       |
| 4 Interactive blocks and quizzes | not started                                                       |
| 5 Commerce                       | not started                                                       |
| 6 Community and ratings          | not started                                                       |
| 7 Polish and launch              | not started                                                       |

## Running it

```bash
npm install
cp .env.example .env.local        # then put a 32+ character secret in it
npm run db:server                 # a Postgres server on 127.0.0.1:5433, in another terminal
npm run db:setup                  # migrations, then seed
npm run dev                       # http://127.0.0.1:3000/ar
```

Signing in sends a magic link. In development the link is written to
`.dev/outbox.jsonl` instead of being emailed, and `/api/dev/outbox` returns the
last few. There is no mail provider until phase 5, and no password anywhere.

The database is a real Postgres wire-protocol server even locally, and the app
connects with `postgres` the same way it will in production. Why a shim and what
it cannot prove: `docs/decisions.md`.

## Starting it on your machine

Double-click **`start.bat`** on Windows, or run **`./start.sh`** on macOS and Linux.
That is the whole door. It needs one thing installed: **Node.js 22 or newer** from
<https://nodejs.org>. The database ships with the project, so there is nothing else
to install.

What it does, in order, one printed line per step:

1. Checks Node and stops with a plain sentence if it is missing or too old.
2. Creates `.env.local` on the first run, with a generated auth secret.
3. Runs `npm ci` only when `node_modules` is missing or the lockfile is newer, and
   says which it is doing.
4. Starts the database, in its own window on Windows so its log stays visible, and
   waits for it to accept connections before going on. If the database is already
   running, it says so and moves on.
5. Applies migrations, then seeds the two sample rows. Both are idempotent.
6. Starts the app and opens <http://127.0.0.1:3000/ar>.

Everything it prints is ASCII on purpose: a Windows console garbles Arabic whatever
the code page, and a script that prints nonsense looks broken even when it worked.
Arabic lives in the app, not in the terminal.

It is safe to run twice, and safe to run when the database is already up.

If a step fails, the script says which one and what to do, never a bare stack trace:
`[3/7] Installing dependencies failed` means read the npm lines above it, usually a
network problem; `[4/7] The database did not start` means look at the database
window (or `.dev/db.log`); `[5/7] Migrations or seed failed` usually means the
database was not ready yet, and running the file again continues from there.

`start.sh` was run here and its steps exercised. The `.bat` has not been run on
Windows, because this machine is Linux. If it stops, the last `[n/7]` line it
printed is the step to report.

## Gates

`npm run gate` runs them in order. Each one runs, none is described:

| Gate            | Command               | What it proves                                                                                                                                                                                                     |
| --------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Types           | `npm run typecheck`   | `tsc --noEmit`, strict, no `any` escaped                                                                                                                                                                           |
| Lint and format | `npm run lint`        | Biome 2, recommended rules plus `noExplicitAny` and `noNonNullAssertion`                                                                                                                                           |
| Unit            | `npm run test`        | Vitest: `can()` for every role and resource, and the environment contract                                                                                                                                          |
| Build           | `npm run build`       | the production build, which type-checks the app again                                                                                                                                                              |
| End to end      | `npm run test:e2e`    | starts the database, migrates, seeds, then Playwright on two viewports: RTL, no horizontal overflow, axe with nothing serious or critical, the four states, magic-link sign-in and sign-out, English left-to-right |
| Corpus          | `npm run lint:corpus` | the linter against all 63 corpus cases, compared with what ref 05 requires: 0 mismatches, and every case that names findings must actually report them                                                             |
| Drift           | `npm run db:drift`    | `drizzle-kit generate` produces nothing, so the schema and the migrations agree                                                                                                                                    |

One trap: `npm run test:e2e` starts `next start`, which serves whatever is in
`.next`. The full gate builds first; a single spec run does not. A page added since
the last build answers with the framework's 404, which reads exactly like a policy
refusal. Run `npm run build` before running one spec by hand.

CI adds two things a laptop cannot: the same migrations applied to a real
`postgres:14` service container, and a drift gate that fails if `drizzle-kit
generate` produces a migration that is not committed.

### Two files the gate leaves alone

`biome.json` excludes two paths on purpose, and both reasons matter more than the
exclusion:

- `next-env.d.ts`: `next build` rewrites it, and formatting it made every gate run
  leave the tree dirty, so the next push refused for a reason unrelated to the change.
  A gate run must be idempotent: running it twice leaves the same tree.
- `content/lessons`: a lesson file is content. A formatter that reflows it changes what
  the importer reads, since a directive ends at the next `##` and the `- [ ]` lines are
  the proof. Content is checked by the linter, which knows the format.

### Pushing

```
npm run push
```

That is the whole procedure: it refuses a dirty tree, runs `npm run gate`, and only
then pushes to `main`. It reads a token from the file named by `GITHUB_TOKEN_FILE`, or
from `~/.config/gexo/github-token`. The gate and the push are one command so that "I pushed it"
means the gate ran. `npm run hooks` points git at `.githooks/`, which runs the same
gate before any push typed by hand. The hook is untested here: this machine forces
`core.hooksPath=/dev/null` through the environment for the agent's own commands, so
nobody has watched it block a push. It is checked only as far as `bash -n` and git
resolving `.githooks/pre-push` as the hook path. `npm run push` is the enforced path;
the hook is a second net for pushes typed by hand, and a clone that has not run
`npm run hooks` has no net at all.

## Where things are

```
src/
  app/[locale]/            the Arabic and English trees; (public) and (auth) groups
  components/ui/           button, field, callout, and the four states
  design/tokens.css        every colour, size, space and shape, light and dark
  db/schema.ts             auth tables, profiles, user_roles
  lib/policy.ts            can(actor, action, resource), the only permission code
  lib/{auth,db,env,session,outbox}.ts
  modules/users/service.ts the service layer: every function checks can() first
  modules/catalog/         the catalogue service, empty until phase 1
messages/ar.json           the original copy
messages/en.json           the prepared translation
drizzle/                   SQL migrations, generated by drizzle-kit
docs/academy-builder/      the specification, the linter note, the format proposals
docs/editorial/            voice and tone, content outputs, production line, quality gates
docs/content-plan/         the 91-lesson map and lesson 1, planning material only
docs/audit.md              what the old repository was, and what happened to each part
docs/decisions.md          every departure from the spec, with its reason
docs/deploy.md             how to put it on a server: variables, order, health check, backups, what is not ready
tests/                     unit, e2e, and the 57-case lesson-linter corpus for phase 1
```

## The rules that decide this project

1. The learning loop is built before payment.
2. Arabic is the original; logical CSS properties from the first line.
3. Content is data, validated by Zod. Never raw HTML, never executable MDX.
4. Permissions live in one `can()`, called from the service layer. The UI hides
   buttons; it never decides.
5. Prices are copied and the old one retired, never edited in place.
6. Access comes from `entitlements` alone, written by webhooks, never from a
   browser redirect after payment.
7. Every screen has four states: loading, empty, error, done.
8. No third-party tracking. Numbers are computed from our own database.

## License

**GPL-3.0-or-later.** This project is distributed under the GNU General Public License, version 3 or, at your option,
any later version; the full text is in [`LICENSE`](LICENSE). That is the same grant the GexoPlayer repository makes in
its `NOTICE`, so the two projects do not differ by accident.

GPL is a copyleft license: anyone who distributes this code, or a modified version of it, has to pass on the same
freedoms and publish their source. It is not a license for a closed fork.
