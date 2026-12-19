# Deploying this

The order matters more than the commands. Everything here is checked by the code: a variable that is missing or wrong
fails at boot with the variable's name in the message (`src/lib/env.ts`), not hours later as a page that quietly
serves the wrong thing.

## 1. What has to exist before the app starts

| Thing | Why it cannot be skipped |
| --- | --- |
| Postgres 14+ reachable by `DATABASE_URL` | The app reads its lessons, accounts and proofs from it. Without `DATABASE_URL` it falls back to embedded PGlite, which is a development convenience and one process's files, not a deployment. |
| A writable directory for `ASSET_DIR` | Uploaded lesson images are bytes on disk with a row pointing at them (`src/modules/assets/store.ts`). A read-only or missing directory fails the first upload, not the boot. |
| A writable directory for `PROOF_STORAGE_DIR` | Same shape, for learner proofs (`src/lib/storage.ts`). |
| https on the public origin | The session cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` follows the scheme (`tests/e2e/session-cookie.spec.ts`). Over http a browser drops the `Secure` cookie and nobody can stay signed in. |

Image links are signed with `BETTER_AUTH_SECRET` and carry an expiry, so rotating that secret invalidates every
image link already handed out (they are re-signed on the next page render). Both directories are **local disk**, and that is a known limit: they are one machine's disk, and they must be replaced
with object storage before more than one instance serves traffic. Until then, a second instance sees a database row
for a file it cannot read.

## 2. The variables

Set these in the host's environment, or in `.env.local` on the box (`scripts/load-env.ts` reads `.env.local` then
`.env`; values already in the environment win).

| Variable | Required | What it is |
| --- | --- | --- |
| `NODE_ENV` | yes, in production | `production`. It gates the dev endpoints and the seed refusal. |
| `DATABASE_URL` | yes | The Postgres connection string. |
| `BETTER_AUTH_SECRET` | yes | Session and backup-code hashing. **At least 32 characters**; shorter is refused at boot. Rotating it signs everyone out and invalidates every backup code. |
| `BETTER_AUTH_URL` | yes | The origin the app is served from, including the scheme. Default `http://127.0.0.1:3100` is a dev default and wrong in production. |
| `SITE_URL` | strongly | The public origin used where an absolute URL is required: sitemap, `robots.txt`, structured data, lesson canonicals. Unset, those fall back to `BETTER_AUTH_URL`; set it when the public name differs. |
| `ASSET_DIR` | yes | Absolute path for uploaded lesson images. Default `.dev/assets` is relative to the process's working directory, which a host does not promise to keep. |
| `PROOF_STORAGE_DIR` | yes | Absolute path for learner proof files. Default `.dev/proofs`, same caveat. |
| `DATABASE_POOL_MAX` | no | Connections per process, default 1. Raise it when the host runs several workers, and keep `workers × max` under the database's connection limit. |
| `ALERT_WEBHOOK_URL` | no | Where an alert leaves by (`src/lib/log.ts`). Unset means alerts are logged and not sent. The four rules and their thresholds are in `src/modules/observability/alerts.ts`. |
| `DEV_OUTBOX` | **must be unset** | Set to `1`, it opens the development endpoints: `/api/dev/outbox` (magic-link and sign-in mail), `/api/dev/log-tail` (the last structured lines) `/api/dev/sessions` (writes and reads an expired session row, for the retention test) and `/api/dev/assets/sign` (a signed image link, for the signature test). In production they answer 404 unless this is set, so the deployment requirement is that it is not. |
| `ALLOW_SEED` | only for a deliberate seed | `npm run db:seed` refuses to run against production without `ALLOW_SEED=1`. Seed once, on purpose, then unset it. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | **required for anyone to sign in** | Google is the primary door. The id is public; the secret is a secret and comes in through the vault. Register `https://<host>/api/auth/callback/google` as the redirect URI on the OAuth client. No billing account and no Google review are needed: the email and profile scopes are non-sensitive. With both unset, no Google provider is registered and no Google button appears. |
| `MAIL_PROVIDER` | **required for anyone to sign in** | `http` sends the magic link through a provider; anything else, or unset in production, means nobody can sign in: the sign-in page shows a sentence saying so instead of the form, a submit that races the change answers 500, and the log names what to set. `outbox` is the development and gate mode. |
| `MAIL_ENDPOINT`, `MAIL_API_KEY`, `MAIL_FROM` | with `MAIL_PROVIDER=http` | The provider's send URL, its key (sent as a bearer token, never in the body) and the from address. The request shape is Resend's; another provider needs a branch in `src/lib/mail.ts`. |
| `BILLING_PROVIDER` | **leave unset for now** | Defaults to `fake`, which is a development provider: it records a purchase without money moving. In production the fake is **not registered**, so a checkout answers 500 instead of a pending page; payments are not connected (§7). |
| `ALLOW_FAKE_BILLING` | **must be unset** | The gate sets it for its own run, because `next start` is production and its specs exercise the fake. A deployment that sets it re-opens the hole the row above closes. |
| `PAYMOB_*` | **leave unset** | `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_INTEGRATION_IDS`, `PAYMOB_HMAC_SECRET`. Paymob is ruled out by the product's scope; see `docs/decisions.md`. |
| `BACKUP_DIR` | no | Where `npm run backup` writes, default `.dev/backups`. Point it outside the app directory. |
| `PGLITE_DIR` | no | Only used when `DATABASE_URL` is unset. Ignored in a real deployment. |

The mail provider is Resend, and its allowance is the thing that stops a sign-in in practice: 100 emails a day and
3,000 a month on the free tier, with received mail counted in the same quota. When it is gone, Resend answers `429`
with `daily_quota_exceeded` or `monthly_quota_exceeded` and neither queues nor retries that message. The app treats
that as its own outcome rather than a generic failure: the sign-in page says which window is closed and that the
address is fine, and the log records `auth.mail-quota-exceeded` with the provider's own code and the window. No
variable configures this; it is in `src/lib/mail.ts`, and a plain rate limit (`rate_limit_exceeded`) is a moment, not
a day.

## 3. Order of operations

```bash
npm ci                                  # exactly the lockfile; a floating install is a deploy nobody can reproduce
npm run db:migrate                      # schema first; the app reads tables that must already exist
npm run db:seed                         # optional, once, with ALLOW_SEED=1 in production; then unset it
npm run import:lessons -- content/lessons   # the lessons in this repository into the database
npm run build
npm run start                           # serves on PORT, default 3000
```

`db:migrate` is idempotent: it applies what is not applied. `db:seed` is not a migration and should not run on every
deploy.

**The import creates drafts, and a draft is invisible.** After a fresh import the catalogue is empty and every lesson
URL answers 404 - that is the product's rule, not a failed import: a lesson becomes public when an editor publishes it.
An operator who sees an empty catalogue after a successful import will assume the import broke, so this is the line to
remember. Re-running the import is safe; it updates the lessons it already knows.

## 4. Is it up?

`GET /api/health` runs one `select 1` against the database.

- `200 {"status":"ok"}`: the process is up **and** the database answers.
- `503 {"status":"unavailable"}`: the database does not. Restart or investigate; do not route traffic here.

It is public and deliberately says nothing else: no version, no counts, no configuration. Point the host's health
check at it. A probe that answers 200 because the process is running is a probe that reports a dead database as
healthy.

## 5. Backups

```bash
npm run backup           # writes db-<stamp>.sql.gz, assets-<stamp>.tar.gz, proofs-<stamp>.tar.gz, manifest-<stamp>.json
npm run restore:rehearsal # dumps, restores into a second database, boots the app against it, checks a proof file
```

Both need `pg_dump` and `psql` on `PATH` and a **real Postgres**. The embedded Postgres the app falls back to when
`DATABASE_URL` is unset speaks the wire protocol for the app's own queries but closes the connection on `pg_dump`, so a
rehearsal against it cannot work - run the rehearsal against a Postgres 14 like the one CI uses. The backup refuses to
write a manifest for a dump it could not read: it fails, and deletes the half-written file, rather than reporting a
20-byte dump as a backup.

A database-only backup is not a backup of this app: uploaded images and proof files live on disk, and the database keeps
only a row describing each one. There are **two** such directories, `ASSET_DIR` and `PROOF_STORAGE_DIR`, and a backup
that takes one restores a catalogue of files that are half there. The manifest carries per-table row counts, each archive's size and **how many files it holds**, so a restore can prove
what it got; the rehearsal compares the file count against what came out of the archive and refuses an empty one,
because an archive's size alone cannot tell "one small file" from "nothing".

The rehearsal is the proof the backup is restorable: it restores into a different database, starts the app against it,
reads a row and the file the row points at, and prints what it cost. CI runs it on every push.

**What is not set up:** the schedule and the storage. Where the dumps go and how often is the owner's decision, and
until it is made these are scripts a person runs, not a backup that runs itself.

## 6. Retention

A session row carries the address the person signed in from, and the rule is that the address lives exactly as long as
the row. Expired session rows are deleted by `purgeExpiredSessions`, which the app runs whenever a session is created -
so the rule holds on a host with no scheduler. A host with cron should also run:

```bash
npm run purge:sessions   # daily: deletes every session row past its expiry, prints the count and the oldest age
```

The script and the sign-in purge do the same thing; running both is harmless.

## 7. What is not ready

- **Mail.** No provider is configured, so nobody can sign in on a deployment: the seam exists and fails loudly
  (`src/lib/mail.ts`), but an account, a domain and a key are the owner's to choose.
- **Payments.** No provider is connected. `BILLING_PROVIDER` unset means the fake provider: a purchase is recorded and
  no money moves. Paymob is ruled out by the product's scope; PayPal or a Stripe registration abroad is the
  owner's choice. Opening a merchant account is a commitment only he can make.
- **The backup schedule** and where dumps are stored (§5).
- **The three legal blanks** in `src/content/legal.ts` - legal entity and registration, privacy contact, governing law
  - then a lawyer's review. The pages are `noindex` drafts until then.
- **A real screen-reader pass.** The suite runs axe and asserts no serious or critical violation, which is not the same
  as a person hearing the page.
- **A real phone on a slow network.** Lighthouse emulates one; a device in a hand is the thing the phase asks for.
- **The log sink and the alert destination.** The alert seam exists; where the lines go and who is woken is undecided.
- **One instance only.** The rate-limit windows are in the process and the file directories are on local disk; both
  move to a shared store the day there are two instances.

## 8. This order was run

On 2026-12-16, against a fresh database (`PGLITE_DIR=/tmp/runbook/pgdata`), in production mode with `DEV_OUTBOX`
unset. What each step did, and what it cost:

| Step | Exit | Time | Reading |
| --- | --- | --- | --- |
| `npm ci` | 0 | - | Not re-run here: CI runs it on every push and it is the same command. |
| `db:migrate` | 0 | 1s | `migrations applied` |
| `db:seed` (with `ALLOW_SEED=1`) | 0 | 0s | 9 users, one product, two prices, one coupon |
| `import:lessons -- content/lessons` | 0 | 1s | 5 files imported, 0 failed; catalogue still empty because they are drafts |
| `build` | 0 | 8s | warm `.next`; a cold build on this box measured 30-70s |
| `start` (`PORT=3200`) | - | 1s to serve | - |
| `GET /api/health` | 200 | 32ms | `{"status":"ok"}` |
| `GET /ar`, `/ar/lessons`, `/ar/privacy` | 200 | 24-32ms | - |
| `/api/dev/outbox`, `/api/dev/log-tail`, `/api/dev/sessions`, `/api/dev/assets/sign` | 404 | - | all four are off with `DEV_OUTBOX` unset, which is the deployment requirement |
| `GET /api/assets/anything` unsigned | 403 | - | an image needs a signed link |
| `npm run backup` | 1 | 1s | **the finding below** |

The finding was a code defect, not a runbook mistake: `pg_dump` could not read this database, gzip happily compressed
nothing, and the script reported success with a 20-byte dump and a manifest describing it. The pipeline's exit status
was gzip's. Fixed with `set -o pipefail` plus a check that the dump contains a schema, and the half-written file is
deleted rather than left for somebody's script to find. The backup's positive path is proved on every push by the CI
rehearsal, which runs against a real Postgres; it cannot be proved against the embedded one, which is why this runbook
says so two sections up.
