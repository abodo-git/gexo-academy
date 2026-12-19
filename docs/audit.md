# Final audit against `09` (security, privacy, quality)

Every line below is either proven by something in this repository today or named as a gap with the reason. No
line is a plan dressed as a result. Where a claim depends on a library's default rather than our own code, it says
so, because a default can change with a version.

**Numbers and statuses here were re-read against the tree and the CI runs of `f5a0ba8` and `9172e20` on 2026-12-16**, because a
table like this is what told a reader that session rotation existed when the library has no such behaviour. The rule
for every row: a claim names the file or the test that proves it, or says it is a library default, and a number
carries the date it was read. **A row with no reading date is not a reading** - it is somebody's memory, and this
table has already been wrong once for exactly that reason. Re-read the rows you rely on before you rely on them.

## Security: identity and permissions

| Item (`09`) | Status | Evidence |
| --- | --- | --- |
| Every server action goes through `can()`, and a direct request cannot get past it (IDOR) | proven for what exists | `can(` appears in 32 files under `src` (read 2026-12-16); the permission matrix is asserted in `tests/unit/policy.test.ts` (14 cases) and the specs that touch another person's rows are `tests/e2e/questions-guard.spec.ts`, `lesson-refused.spec.ts`, `proof-access.spec.ts`, `roles.spec.ts`, `audit.spec.ts` |
| Mandatory second factor for `admin` and `owner` | proven, with one deliberate limit | TOTP is ours (`src/modules/auth/totp.ts`, RFC 6238 vector in `tests/unit/totp.test.ts`), the requirement is a list (`SECOND_FACTOR_ROLES` in `src/modules/auth/second-factor.ts`), and both halves are enforced in `getActor` by withholding roles rather than by a check each capability must remember: an unenrolled required role keeps no privileged role, and an enrolled account's session carries no role at all until it gives a code. Proof: `tests/e2e/second-factor-held.spec.ts`, `second-factor-enrol.spec.ts`, `second-factor-verify.spec.ts`. The limit is the next section |
| Sessions HttpOnly + Secure + SameSite, with rotation | proven for the flags; rotation is the library's | The cookie is better-auth's (`src/lib/auth.ts`), and `tests/e2e/session-cookie.spec.ts` now reads the `Set-Cookie` header off the response that verifies a magic link and asserts `HttpOnly`, `SameSite=Lax` and `Path=/`. `Secure` follows the scheme: the suite runs on http on 127.0.0.1, where a browser would drop a `Secure` cookie before any test could see it, so the spec asserts it is present exactly when the base url is https - which makes the https deployment a demand rather than an assumption. **There is no session-token rotation in this version**, and that is the library's behaviour rather than a gap in the tests: when a session passes its update age (24h) better-auth 1.7.29 extends `expires_at` on the same row and keeps the token (`dist/api/routes/session.mjs`, the `needsRefresh` branch). What is asserted instead is revocation, which bounds the exposure: `tests/e2e/session-cookie.spec.ts` signs in, proves the cookie authenticates, signs out, and proves the same value no longer does. The consequence - a copied cookie lives until sign-out or expiry - is written down rather than papered over, and the decision not to rotate on top of the library is in `docs/state.md` |
| Dependencies with known advisories | **recorded, gated at high** | `npm audit --audit-level=high` runs in CI. Today: 0 high, 0 critical, 4 moderate, and all four are one chain - `drizzle-kit` -> `@esbuild-kit/core-utils` / `@esbuild-kit/esm-loader` -> `esbuild`. `drizzle-kit` is a dev dependency that generates migrations; none of the chain is in the built app or in the server bundle. The only offered fix is a semver-major change to the migration tool itself, which trades a working tool for a clean number. **This note is void the day any package in that chain reaches a runtime dependency**: at that moment the gate goes to `--audit-level=moderate` and the chain is upgraded or replaced |
| The performance budget from `04` (LCP 2.5s, INP 200ms, CLS 0.1, 150KB of script on a lesson page) | **proven, and the gate fails on a regression** | `npm run lighthouse` runs Lighthouse CI against the built app on a seeded database with one published lesson, and CI runs it on every push, after the browser suite (`lighthouserc.json`, `scripts/lighthouse.ts`). **On the GitHub runner** LCP, blocking time, CLS and the performance score are all inside budget on the home page, the catalogue and a lesson page; the script budget was missed on all three at 159095, 159095 and 162715 bytes against 153600, and after the translation runtime came out of the layout the same pages measure **142.3KB, 142.3KB and 145.8KB locally** - inside budget with room. The assertions are `error`, so a regression fails the run, and **every run prints its own numbers** in the log - one line per URL with the script bytes, LCP, blocking time, CLS and the score (`scripts/lighthouse-summary.ts`). A number that lives only in an uploaded artifact is a number the next person replaces with whatever their own machine says, which is how a development box's four-second first paint was nearly reported as the user's experience. On this development box the same run reads LCP 4085ms and blocking time 507ms on the home page, which is the box, not the app - it is one shared machine under load, and the runner is the number to quote. Lighthouse cannot measure INP, so TBT stands in as its lab proxy; INP itself still needs field data or a real interaction, which is a gap. **What the script was**, measured from the run's own network log on the home page: 70.6KB + 45.9KB of React and the Next runtime, 12.9KB of `next-intl`'s client runtime, 8KB of app code, 4.3KB of the turbopack loader, the rest small. So the app's own JavaScript is 8KB and the miss is the translation runtime: taking the provider out of the layout would put the page near 142KB, inside budget. The first attempt at exactly that broke every page - `next-intl`'s `Link` from `@/i18n/navigation` needs the provider and the server answered 500 - so the cut is a wrapper over `next/link` that prefixes the locale, then the provider goes. Fonts are the larger weight and not script: four Arabic woff2 files carry 195KB of the 446KB page, which is the font-subsetting line of `04` and a separate piece of work |
| The server decides; hiding a button is not a rule | proven | Every refusal has a spec that posts directly and expects a refusal: `lesson-refused`, `questions-guard`, `proof-access`, `entitlement` |

### What the second factor costs an enrolled learner

This is the sentence to argue with, so it is written down rather than left in a commit message.

A learner who turns two-step verification on loses their own progress pages until they prove a code on each new
session. `getActor` withholds **every** role, not only `admin` and `owner`, because the promise the second factor
makes is about the whole account: if a learner's session could update progress and submit proofs without a code, then
the second factor would protect the account's privileges and not the account. The cost is real - a person whose
phone is lost meets the verify page on a page that used to open - and the way through is on that page from the first
day: a backup code, ten of them, hashed, single-use, with the count left shown.

The alternative reading, that the second factor should only gate the privileged half, is defensible and is one line
away (`rolesWhilePending` already does exactly that for the enrolment grace). It was not taken because a stolen
session cookie that can still act as the person is the thing the second factor exists to stop, and "acts as the
person but only on their own progress" is not a smaller promise.

## Security: content and input

| Item | Status | Evidence |
| --- | --- | --- |
| No raw HTML from a user or an editor; rendering from validated JSON | proven | Blocks are a zod discriminated union (`src/content/blocks/registry.ts`); the only `dangerouslySetInnerHTML` in the app is JSON-LD built by `JSON.stringify` (`lessons/[slug]/page.tsx`) |
| `embed-sim` in a sandboxed iframe without `allow-same-origin` | proven | `src/components/lesson/blocks.tsx` now uses `sandbox="allow-scripts"` alone; `tests/e2e/security-headers.spec.ts` asserts both halves, and `blocks-a11y.spec.ts` still renders the block |
| Uploads: real type by magic bytes, size cap, private container, short signed links, malware scan for documents | proven except the scan | `acceptImage` proves the type from the first bytes and refuses SVG (`src/modules/assets/rules.ts`), the size cap is in the rules, and `/api/assets/[key]` serves only through a link this app signed with an expiry - `src/modules/assets/signed-url.ts`, a day for an image on a page and thirty days for an `og:image` a crawler may fetch later - answering 403 for a link that is missing, forged or expired. `tests/e2e/assets-signed.spec.ts` reads the link the app itself renders, serves it, then changes one character of the signature, expires it and strips it, and each of those three is refused; run against the unsigned route first, it failed with "a link with one character changed was served". **Still a gap: no malware scan for document proofs** |
| Strict CSP with a nonce, plus `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors` | proven | The four headers are set for every response in `next.config.ts`; the policy is built per request in `src/middleware.ts` for documents (nonce, `strict-dynamic`, `object-src 'none'`, `frame-ancestors 'self'`, `frame-src` from the embed allowlist). `form-action` is deliberately absent: measured, it aborted the plan button's form post before its redirect (`net::ERR_ABORTED`, checkout never opened). `tests/e2e/security-headers.spec.ts` asserts the policy, no `unsafe-inline` in `script-src`, and a fresh nonce per request |
| CSRF protection on mutations | library default, one control observed | Server actions carry Next's origin check; the form-post routes rely on the session cookie's SameSite. The auth endpoints refuse a state-changing request with no `Origin` header - observed while writing the sign-out test, which answers 403 until it sends one - and `tests/e2e/session-cookie.spec.ts` now depends on that. No explicit origin assertion of our own for the form-post routes, and no test for them |

## Security: secrets and infrastructure

| Item | Status | Evidence |
| --- | --- | --- |
| How mail leaves: the magic link is the only way in | **built, unconfigured** | `src/lib/mail.ts` has three modes and no silent fourth: `outbox` in development and in the gate (`DEV_OUTBOX=1`, because the gate runs `next start` and is therefore "production"), `http` with `MAIL_ENDPOINT`, `MAIL_API_KEY` and `MAIL_FROM`, and `unconfigured` in production with nothing chosen - where `sendMail` throws. Read against a production start with no provider: `POST /api/auth/sign-in/magic-link` answers **500** and the log says "mail is not configured, so this sign-in link cannot be delivered". Before this, the link was appended to `.dev/outbox.jsonl` in every environment, so a deployment answered "sent" while nobody could sign in. **What is left is a provider**: an account, a domain and a key are the owner's to choose, and until he does, a deployment cannot let anyone in. `tests/unit/mail.test.ts` proves the three modes, that a half-configured `http` refuses, and that the sign-in page declines to offer the form where no link can leave. **The person sees a sentence, not a 500**: the page asks `signInMailReady()` and, when mail cannot leave, renders "الدخول متوقف مؤقتًا: هذه النسخة لا تستطيع إرسال البريد الآن..." in place of the email field, and the action maps a `MailNotConfiguredError` to the same sentence rather than "try again". Read against a production start with no provider: `/ar/login` and `/en/login` both carry that sentence and **zero** email inputs. The gate, which can send, still shows the form (`tests/e2e/login-mail.spec.ts`), and the operator's log line is unchanged |
| Secrets in env only, validated at start-up | proven | `src/lib/env.ts` parses once and throws; `docs/decisions.md` records that secrets are env-only |
| Service keys used only in server code | proven | No `NEXT_PUBLIC_` secret; the payment provider's keys are read in `provider.ts` on the server |
| `npm audit` and dependency updates in CI, versions locked | proven | `.github/workflows/ci.yml` runs `npm audit --audit-level=high` as the step `Dependency advisories at high or above`, green on `a0d6a1b`; `npm audit` read on 2026-12-16 is 0 high, 0 critical, 4 moderate, all four the one dev-only `drizzle-kit` chain described in the row above, with the condition that voids that note. `package-lock.json` is committed and `npm ci` installs from it |
| Encrypted backup and a rehearsed restore | rehearsal proven, **encryption is a gap** | `scripts/backup.ts` dumps the database and both file directories (`ASSET_DIR`, `PROOF_STORAGE_DIR`) with a manifest of row counts and file counts; `scripts/restore-rehearsal.ts` restores into a second database, checks a row against each directory's files and boots the app against it, and CI runs it on every push (2.3-3s on the runner). **Not done: the dump and tarballs are written plain**, so whatever holds them holds the data. The schedule and the storage are the owner's decision (`docs/deploy.md` section 5) |

## Payment

| Item | Status | Evidence |
| --- | --- | --- |
| The fake provider cannot charge nobody in production | proven | `fakeBillingAllowed` (`src/modules/billing/provider.ts`) registers the fake only outside production, or where the gate says `ALLOW_FAKE_BILLING=1` for its own run. Read against a production start with no provider configured: `POST /api/billing/checkout` answers **500** rather than a pending page, because no provider is registered. `tests/unit/billing-fake.test.ts` proves the three cases. This is the same rule as mail: an app that reports a purchase nobody paid for is lying |
| We never touch card data | proven | Checkout returns a hosted url (`BillingProvider.createCheckout`); the one live provider implemented so far builds a hosted checkout link, and no card field exists anywhere in this app |
| Webhook signature and idempotency | proven for the boundary | `tests/unit/billing-paymob.test.ts` asserts the HMAC key order and that a wrong signature does not verify; `tests/e2e/entitlement.spec.ts` proves a replayed event changes nothing. **The provider itself is not chosen**: Paymob is ruled out by the product's scope (see `docs/decisions.md`), and PayPal or a Stripe registration abroad are the open options |

## Privacy

| Item | Status | Evidence |
| --- | --- | --- |
| No third-party trackers, no ad pixels, no Google-hosted fonts | proven | Fonts are `next/font/local`; no analytics package in `package.json` |
| Minimum collection: email, display name, progress | proven | `src/db/schema.ts` user/profiles |
| No raw IPs stored | **the address is stored, with a retention rule, and the rule is enforced** | The `session` table has an `ip_address` column (`src/db/schema.ts`) that the auth library fills on sign-in, and this row was wrong when it said nothing stores an IP. The rule now: **a session's `ip_address` lives exactly as long as its session row** - `expiresIn` is 30 days, and `purgeExpiredSessions` (`src/modules/auth/session-retention.ts`) deletes every row past its expiry. It runs when a session is created, so the app enforces the rule on its own, and `npm run purge:sessions` is the belt for a host with cron. Nothing else writes an address down: no request log keeps one, and the rate limiter keys anonymous search and the billing webhook on the address in memory only (`src/lib/rate-limit.ts`). Proof that the purge deletes *the* row rather than some row: `tests/e2e/session-retention.spec.ts` writes an expired session under an id of its own, proves it is there, signs in, and proves that id is gone - it failed with "the expired session row is still there after a sign-in" before the purge landed |
| Export (JSON) and account deletion, with anonymisation where a record must stay | proven | `/api/account/export` and `src/modules/users/delete.ts`; `docs/decisions.md` records what survives a deletion and why |
| Cancel a subscription from the account | **gap** | The account page links to `/subscribe`; no cancel action exists, and it cannot exist until a live provider is connected |
| Proofs private by default; a public gallery only by explicit consent per item | vacuously true, nothing to prove | There is no public gallery yet |
| Real privacy, terms and refund pages before launch | **drafted, still a gap before launch** | `src/content/legal.ts` holds privacy and terms in both languages at `/ar|/en/privacy` and `/ar|/en/terms`, written from the code, `noindex`, with a draft notice and exactly three blanks (legal entity and registration, privacy contact, governing law) that a test counts. The owner fills them and a lawyer reviews; nothing is published before that. There is no refund page: refunds belong with the payment provider that does not exist yet |
| Error monitoring configured to scrub personal data | partial | `src/lib/log.ts` writes one structured JSON line per event with a request id, and never writes the body of a message or a proof; `src/modules/observability/alerts.ts` holds the four rules. No error-monitoring service is connected, so there is nothing yet that would receive personal data and need scrubbing |

## SEO for Arabic

| Item | Status | Evidence |
| --- | --- | --- |
| `lang="ar"`, `dir="rtl"`, unique titles and descriptions, canonical | proven | `src/app/[locale]/layout.tsx` and the lesson page's `generateMetadata`; `tests/e2e/seo.spec.ts` asserts the canonical |
| `/ar` and `/en` with `hreflang` | proven | `alternatesFor` in `src/modules/seo/sitemap.ts`, asserted in `tests/unit/seo.test.ts` and in the sitemap e2e |
| Structured data: `Course` for tracks, `BreadcrumbList`, `Organization`; no `aggregateRating` unless real | proven | `src/modules/seo/structured-data.ts` builds `LearningResource` per lesson, `Course` per track, `BreadcrumbList` and `EducationalOrganization`; `tests/e2e/seo.spec.ts` asserts a lesson page emits exactly `['LearningResource', 'Course', 'BreadcrumbList']` in that order, and `tests/unit/seo.test.ts` asserts the resource's own fields. No `aggregateRating` exists anywhere, because there are no real ratings to report |
| A sitemap generated from the database, and `robots.txt` blocking admin and account pages | proven | `src/app/sitemap.ts`, `src/app/robots.ts`, `tests/e2e/seo.spec.ts` |
| Paid lessons: only title, summary and the first paragraph indexed | proven | Both halves are read off the app. The sitemap excludes paid lessons and `tests/e2e/seo.spec.ts` proves a paid fixture is absent from it; the page sets `robots: { index: lessonIsIndexable(access) }` (`lessons/[slug]/page.tsx`) and the same spec signs in as a learner with its own entitlement, proves the paid page renders `noindex` for them, and proves a free lesson does not - so the reading can tell the two apart. Without the entitlement the same URL answers 404, which the spec asserts first. The page still renders title and summary to a stranger, which is the point of a paywall page |
| An OG image per track and lesson | proven per lesson; **the per-track half is not a missing image** | The lesson poster and its `og:image` are proved (`tests/e2e/poster-store.spec.ts`, which reads the `og:image` off a lesson page and fetches it). There is **no `/tracks/[slug]` page** in this app, so nothing exists to emit a track image from. That is an open product question - does a track get a landing page - listed in `docs/state.md`, not build work waiting to be done |

## Quality gates in CI

| Gate (`09`) | Status | Evidence |
| --- | --- | --- |
| 1. `tsc --noEmit` and lint | proven | `.github/workflows/` runs both |
| 2. Vitest units (`can`, Arabic normalisation, question grading, `lintLesson`) | proven | 335 tests in 58 files (read 2026-12-16, `npx vitest run` on this tree); CI runs the same suite |
| 3. Integration: migrations, seed, webhook payloads | proven | `db:migrate`, drift check, `db:seed` in CI; the webhook is proven by `entitlement.spec.ts` against a real signed payload |
| 4. Playwright for the critical paths | proven | 72 e2e tests in 1.7m on the runner (read 2026-12-16, run `49727227444`): visitor → catalogue → lesson → steps → proof → review → next; paid lesson → subscribe → webhook → access; editor → draft → lint → review → publish → visible |
| 5. `@axe-core/playwright` on the main pages | proven | Five specs run axe: `site`, `catalog`, `lesson`, `review`, `blocks-a11y` |
| 6. RTL screenshots at 375 and 1280, light and dark, reviewed by a person | partial | Screenshots are taken with `SHOTS=1` and kept as a CI artifact; the human review of the diffs has not happened |
| 7. Lighthouse CI within the budget in `04` | proven, and the gate fails on a regression | `npm run lighthouse` in CI after the browser suite, median of three per URL, assertions `error`, every run printing its own numbers. Read from CI run `49727227444` on 2026-12-16: `/ar` script 145751B, LCP 778ms, TBT 36ms, CLS 0.000, score 100; `/ar/lessons` 145751B; a lesson page 149371B - all inside the 150KB script budget and the `04` timings. INP cannot be measured in the lab and is a gap named above |

## Monitoring

| Item | Status | Evidence |
| --- | --- | --- |
| Structured logs with a request id | built | `src/lib/log.ts`: one JSON line per event, a request id on every request, `/api/dev/log-tail` in development |
| Alerts on webhook failure, 5xx, queue lag, storage | partial | Four rules as pure predicates with tests (`src/modules/observability/alerts.ts`) and one delivery seam (`ALERT_WEBHOOK_URL`). Nothing calls them on a schedule: that is the host's decision |
| A health check that proves the database | built | `GET /api/health`: one `select 1`, `200`/`503`, public, no body detail. `tests/e2e/health.spec.ts` |
| A simple status board in admin | **gap** | Nothing |

## The gaps, in the order I would close them

1. ~~The script policy~~ done, after two attempts: `form-action 'self'` was what broke the checkout, and the middleware now covers documents only.
3. ~~Rate limits on Q&A and search~~ done: 20 writes in ten minutes per person, 60 searches a minute per person or address, both refused and both proved. The in-process window is the remaining limit: two servers would each allow the full rate.
4. ~~`npm audit` in CI~~ done at `--audit-level=high`, with the four dev-only moderates recorded above and the
   condition that voids the note. ~~Lighthouse CI~~ is in and measuring on every push.
5. ~~The performance slice, and the flip it owed~~ done: the translation runtime came out of the layout (13KB off
   every page), the pages measure 142.3KB and 145.8KB against 150KB, and every budget assertion is `error`.
   **Fonts are the next performance item and they are bigger than the script ever was**: four Arabic woff2 files
   carry 195KB of the 446KB page. Arabic subsetting is not the Latin job - shaping needs the presentation forms and
   the ligatures for the words actually rendered, and a subset that drops one makes a word fall back mid-sentence,
   which looks broken in a way a smaller number will not show. Measure coverage by rendering the real pages and
   looking for fallback, not by trusting the tool's report.
6. ~~Structured data: `Course` per track and `BreadcrumbList`; the paid-lesson indexing rule~~ done: three JSON-LD
   nodes per lesson page, a sitemap that lists only free lessons, and `noindex` on a paid lesson's own page.
7. ~~Second factor for admin and owner~~ done: enrolment, the held state, and the verify step at sign-in.
   ~~The assertion on the cookie flags~~ done: `tests/e2e/session-cookie.spec.ts` reads the header, asserts
   `HttpOnly`/`SameSite=Lax`/`Path=/`, and requires `Secure` whenever the base url is https.
   ~~Session rotation~~ read against the library before writing a test for it, and it does not exist here:
   better-auth 1.7.29 refreshes an aged session by extending `expires_at` on the same row and keeping the token
   (`dist/api/routes/session.mjs`, `needsRefresh` -> `updateSession(token, { expiresAt, updatedAt })`). So what is
   asserted is the property that bounds the exposure instead: **sign-out ends the session on the server**, and the
   cookie value it was handed stops authenticating, proved in a context of its own because the sign-in's jar has
   already dropped it. A copied cookie therefore lives until sign-out or expiry - worth a decision if the owner wants
   rotation, which is a change on top of the library (mint a new token on refresh, delete the old row, re-set the
   cookie, and answer the concurrency that follows), not a configuration flag.
8. ~~Backup and a rehearsed restore~~ done as scripts and a CI rehearsal (see the row above). **Both file
   directories are in it, not one**: uploaded images live in `ASSET_DIR` and submitted proofs in
   `PROOF_STORAGE_DIR`, and a backup that took only the first would restore a queue of proofs whose files are gone -
   the same failure as a database-only backup, one directory further along. The rehearsal restores the proofs too and
   reads one back off the disk it restored into. The manifest also records **how many files** each archive holds, and
   the rehearsal compares that with what came out of the archive and refuses an empty one: an archive's own size
   cannot carry that fact (a tarball of one eleven-byte file is about 150 bytes, which printed as kilobytes reads
   `0KB` - the same line as a backup that took nothing). What is left is the **schedule and the storage**: where the dumps go,
   and how often. That needs the owner's host decision, and it is the half that makes the scripts a backup rather
   than a demonstration.
9. ~~Structured logs and the four alerts~~ built: a structured line per event, one alert seam, and four rules as
   pure predicates with tests. **The remaining half is the host's decision** - the log sink and the alert destination.
   Until it is made, the alerts are a library nobody calls on a schedule.
10. ~~Legal pages~~ drafted: privacy and terms in both languages, written from the code, with a draft notice, `noindex`,
   and exactly three blanks - the legal entity and registration, the privacy contact, the governing law. **The owner
   fills the blanks and a lawyer reviews; nothing is published before that.
11. ~~A health check~~ added: `GET /api/health` asks the database rather than the process, because a process answers
    fine while the database is unreachable and that is the failure worth restarting for. `503` when it cannot answer,
    `200 {"status":"ok"}` when it can, nothing else in the body, `no-store`. `tests/e2e/health.spec.ts` asserts both
    the status and that the body has exactly one key.
12. ~~A deployment runbook~~ written: `docs/deploy.md` - what has to exist, every variable with what breaks without it,
    the order of operations, the health check, the backup, and the list of what is not ready. The two requirements it
    makes of the host are the ones the code cannot enforce from inside: https (or the session cookie is dropped) and
    absolute paths for the two file directories.

## When the gate fails for its own reasons

A red run is not always the tree. The steps that install software can fail on the runner image, and the failure then
looks exactly like a change of yours to whoever reads it next. Read the step log before reading the diff.

- **`Install Chrome for Playwright` fails with `E: Failed to fetch https://packages.microsoft.com/... 403 Forbidden`
  or `no longer signed`.** The runner image's apt source is having a bad day; `npx playwright install --with-deps
  chrome` runs `apt-get` and dies before any test runs. Seen on 2026-12-16, on a commit that changed only
  documentation, and green on `rerun-failed-jobs` minutes later. Tell it apart by the step name - it fails before
  `End to end` starts - and by the message naming `packages.microsoft.com`, not this repository. Re-run the failed
  jobs; do not change the workflow to work around it.
- **The budget step cannot start**: it refuses a busy port 3101 or 5433 by design, and says which. That is a runner
  left over from something else, not a budget regression.
