# Final audit against `09` (security, privacy, quality)

Every line below is either proven by something in this repository today or named as a gap with the reason. No
line is a plan dressed as a result. Where a claim depends on a library's default rather than our own code, it says
so, because a default can change with a version.

## Security: identity and permissions

| Item (`09`) | Status | Evidence |
| --- | --- | --- |
| Every server action goes through `can()`, and a direct request cannot get past it (IDOR) | proven for what exists | `can(` appears in 31 files under `src`; the permission matrix is asserted in `tests/unit/policy.test.ts` (14 cases) and the specs that touch another person's rows are `tests/e2e/questions-guard.spec.ts`, `lesson-refused.spec.ts`, `proof-access.spec.ts`, `roles.spec.ts`, `audit.spec.ts` |
| Mandatory second factor for `admin` and `owner` | **gap** | No TOTP/WebAuthn anywhere (`rg -i "two.?factor|mfa|totp" src` is empty). Sign-in is a magic link to the address, which is one factor and not two |
| Sessions HttpOnly + Secure + SameSite, with rotation | library default, not asserted | The cookie is better-auth's (`src/lib/auth.ts`); we configure only `expiresIn`/`updateAge`. No test asserts the flags. `Secure` depends on the deployment being https |
| Rate limiting on sign-in, Q&A, uploads, search, webhooks | partial | Sign-in: better-auth's own (`src/lib/auth.ts`). Webhook: 60 a minute per address, checked before the signature, answered with 429 and `Retry-After` (`src/app/api/billing/webhook/route.ts`, proven by `tests/e2e/webhook-limit.spec.ts`). Uploads: 30 a minute per person (`src/app/api/editor/assets/route.ts`). Q&A and search still have none |
| The server decides; hiding a button is not a rule | proven | Every refusal has a spec that posts directly and expects a refusal: `lesson-refused`, `questions-guard`, `proof-access`, `entitlement` |

## Security: content and input

| Item | Status | Evidence |
| --- | --- | --- |
| No raw HTML from a user or an editor; rendering from validated JSON | proven | Blocks are a zod discriminated union (`src/content/blocks/registry.ts`); the only `dangerouslySetInnerHTML` in the app is JSON-LD built by `JSON.stringify` (`lessons/[slug]/page.tsx`) |
| `embed-sim` in a sandboxed iframe without `allow-same-origin` | proven | `src/components/lesson/blocks.tsx` now uses `sandbox="allow-scripts"` alone; `tests/e2e/security-headers.spec.ts` asserts both halves, and `blocks-a11y.spec.ts` still renders the block |
| Uploads: real type by magic bytes, size cap, private container, short signed links, malware scan for documents | mostly proven, one gap | `acceptImage` proves the type from the first bytes and refuses SVG (`src/modules/assets/rules.ts`), the size cap is in the rules, files are served by key through `/api/assets/[key]` with `nosniff`. Not present: signed short-lived links (the route serves anyone with the key) and any malware scan for document proofs |
| Strict CSP with a nonce, plus `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors` | partial, attempted once and reverted | The four headers are set for every response in `next.config.ts` and asserted in `tests/e2e/security-headers.spec.ts`. The script policy was built in `src/middleware.ts` (nonce, `strict-dynamic`, `object-src 'none'`, `frame-ancestors 'self'`, `frame-src` from the embed allowlist) and reverted the same night: with it on, `subscribe.spec` stopped reaching the checkout redirect and the suite went from 1.1m to 5.2m on CI. The policy read correctly; the failure is in how a form post to `/api/billing/checkout` and its redirect behave under middleware, and that is the one flow to measure before shipping it again |
| CSRF protection on mutations | library default | Server actions carry Next's origin check; the form-post routes rely on the session cookie's SameSite. No explicit origin assertion in our code and no test for it |

## Security: secrets and infrastructure

| Item | Status | Evidence |
| --- | --- | --- |
| Secrets in env only, validated at start-up | proven | `src/lib/env.ts` parses once and throws; `docs/decisions.md` records that secrets are env-only |
| Service keys used only in server code | proven | No `NEXT_PUBLIC_` secret; the Paymob keys are read in `provider.ts` on the server |
| `npm audit` and dependency updates in CI, versions locked | **gap** | The workflow runs types, lint, units, migrations, drift, seed, build, e2e. No `npm audit`. `package-lock.json` is committed |
| Encrypted backup and a rehearsed restore | **gap** | Nothing in `scripts/` takes a backup; `docs/state.md` does not describe one |

## Payment

| Item | Status | Evidence |
| --- | --- | --- |
| We never touch card data | proven | Checkout returns a hosted url (`BillingProvider.createCheckout`); the Paymob provider builds a hosted unified-checkout link |
| Webhook signature and idempotency | proven for the boundary | `tests/unit/billing-paymob.test.ts` asserts the HMAC key order and that a wrong signature does not verify; `tests/e2e/entitlement.spec.ts` proves a replayed event changes nothing |

## Privacy

| Item | Status | Evidence |
| --- | --- | --- |
| No third-party trackers, no ad pixels, no Google-hosted fonts | proven | Fonts are `next/font/local`; no analytics package in `package.json` |
| Minimum collection: email, display name, progress | proven | `src/db/schema.ts` user/profiles |
| No raw IPs stored | unverified | Nothing in the schema stores an IP; no salted hash is stored either, and nothing rate-limits abuse by address |
| Export (JSON) and account deletion, with anonymisation where a record must stay | proven | `/api/account/export` and `src/modules/users/delete.ts`; `docs/decisions.md` records what survives a deletion and why |
| Cancel a subscription from the account | **gap** | The account page links to `/subscribe`; no cancel action exists, and it cannot exist until a live provider is connected |
| Proofs private by default; a public gallery only by explicit consent per item | vacuously true, nothing to prove | There is no public gallery yet |
| Real privacy, terms and refund pages before launch | **gap, and not ours to write** | They need the owner's own words and a legal review |
| Error monitoring configured to scrub personal data | not applicable yet | No error monitoring is connected |

## SEO for Arabic

| Item | Status | Evidence |
| --- | --- | --- |
| `lang="ar"`, `dir="rtl"`, unique titles and descriptions, canonical | proven | `src/app/[locale]/layout.tsx` and the lesson page's `generateMetadata`; `tests/e2e/seo.spec.ts` asserts the canonical |
| `/ar` and `/en` with `hreflang` | proven | `alternatesFor` in `src/modules/seo/sitemap.ts`, asserted in `tests/unit/seo.test.ts` and in the sitemap e2e |
| Structured data: `Course` for tracks, `BreadcrumbList`, `Organization`; no `aggregateRating` unless real | partial | `LearningResource` per lesson and `Organization` exist (`src/modules/seo/structured-data.ts`); no `Course` for a track and no `BreadcrumbList` |
| A sitemap generated from the database, and `robots.txt` blocking admin and account pages | proven | `src/app/sitemap.ts`, `src/app/robots.ts`, `tests/e2e/seo.spec.ts` |
| Paid lessons: only title, summary and the first paragraph indexed | **gap** | The paywall page renders title and summary for a stranger, and nothing in `robots.txt` or metadata distinguishes a paid lesson |
| An OG image per track and lesson | proven per lesson | The poster and `og:image` (`tests/e2e/poster-store.spec.ts`); no per-track image yet |

## Quality gates in CI

| Gate (`09`) | Status | Evidence |
| --- | --- | --- |
| 1. `tsc --noEmit` and lint | proven | `.github/workflows/` runs both |
| 2. Vitest units (`can`, Arabic normalisation, question grading, `lintLesson`) | proven | 298 unit tests today |
| 3. Integration: migrations, seed, webhook payloads | proven | `db:migrate`, drift check, `db:seed` in CI; the webhook is proven by `entitlement.spec.ts` against a real signed payload |
| 4. Playwright for the critical paths | proven | 59 e2e tests: visitor → catalogue → lesson → steps → proof → review → next; paid lesson → subscribe → webhook → access; editor → draft → lint → review → publish → visible |
| 5. `@axe-core/playwright` on the main pages | proven | Five specs run axe: `site`, `catalog`, `lesson`, `review`, `blocks-a11y` |
| 6. RTL screenshots at 375 and 1280, light and dark, reviewed by a person | partial | Screenshots are taken with `SHOTS=1` and kept as a CI artifact; the human review of the diffs has not happened |
| 7. Lighthouse CI within the budget in `04` | **gap** | No Lighthouse run anywhere |

## Monitoring

| Item | Status | Evidence |
| --- | --- | --- |
| Structured logs with a request id | **gap** | No logger; Next's own output only |
| Alerts on webhook failure, 5xx, queue lag, storage | **gap** | Nothing |
| A simple status board in admin | **gap** | Nothing |

## The gaps, in the order I would close them

1. **The script policy (CSP with a nonce).** Attempted, reverted: the middleware broke the checkout redirect and made the suite five times slower. The next attempt starts by measuring that single flow - a form post to an API route that answers with a redirect - before the policy goes near everything.
3. **Rate limits on Q&A and search.** The webhook and uploads are done; these two are cheap to add and cost nothing to skip, which is why they are last of the three.
4. **`npm audit` in CI, and Lighthouse CI with the budget from `04`.**
5. **Structured data: `Course` per track and `BreadcrumbList`; the paid-lesson indexing rule.**
6. **Second factor for admin and owner, and an assertion on the cookie flags** rather than a library default.
7. **Backup and a rehearsed restore.** This is the item that cannot be undone when it is missing.
8. **Structured logs and the four alerts.** Needs a host decision, which belongs to the owner.
9. **Legal pages.** The owner's words, reviewed by a lawyer.
