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
| `BILLING_PROVIDER` | **leave unset for now** | Defaults to `fake`, which is a development provider: it records a purchase without money moving. Payments are not connected (see §6). |
| `PAYMOB_*` | **leave unset** | `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_INTEGRATION_IDS`, `PAYMOB_HMAC_SECRET`. Paymob is ruled out by the owner's stated position; see `docs/decisions.md`. |
| `BACKUP_DIR` | no | Where `npm run backup` writes, default `.dev/backups`. Point it outside the app directory. |
| `PGLITE_DIR` | no | Only used when `DATABASE_URL` is unset. Ignored in a real deployment. |

## 3. Order of operations

```bash
npm ci                 # exactly the lockfile; a floating install is a deploy nobody can reproduce
npm run db:migrate     # schema first; the app reads tables that must already exist
npm run db:seed        # optional, once, with ALLOW_SEED=1 in production; then unset it
npm run build
npm run start          # serves on PORT, default 3000
```

`db:migrate` is idempotent: it applies what is not applied. `db:seed` is not a migration and should not run on every
deploy.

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

- **Payments.** No provider is connected. `BILLING_PROVIDER` unset means the fake provider: a purchase is recorded and
  no money moves. Paymob is ruled out by the owner's stated position; PayPal or a Stripe registration abroad is his
  open choice. Opening a merchant account is a commitment only he can make.
- **The backup schedule** and where dumps are stored (§5).
- **The three legal blanks** in `src/content/legal.ts` - legal entity and registration, privacy contact, governing law
  - then a lawyer's review. The pages are `noindex` drafts until then.
- **A real screen-reader pass.** The suite runs axe and asserts no serious or critical violation, which is not the same
  as a person hearing the page.
- **A real phone on a slow network.** Lighthouse emulates one; a device in a hand is the thing the phase asks for.
- **The log sink and the alert destination.** The alert seam exists; where the lines go and who is woken is undecided.
- **One instance only.** The rate-limit windows are in the process and the file directories are on local disk; both
  move to a shared store the day there are two instances.
