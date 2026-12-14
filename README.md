# Gexo Academy

A skills academy where every lesson ends with something the learner does and
proves. Built to the specification in `docs/academy-builder/`.

Arabic is the original, not a translation: the default tree is `/ar`, the
document is `dir="rtl"`, and the CSS uses logical properties from the first line.
English is prepared through `next-intl` and lives in `messages/en.json`.

## What exists today

Phase 0, the foundation: the app, the database, sign-in, the permission function,
the design tokens, the base components, and the gates that prove it. There is no
course yet. The home page says so in its empty state rather than inventing one.

| Phase                            | State                                                            |
| -------------------------------- | ---------------------------------------------------------------- |
| 0 Foundation                     | built, gates green locally, CI written and not yet run on GitHub |
| 1 Content core                   | not started                                                      |
| 2 Learning loop                  | not started                                                      |
| 3 Admin and editor               | not started                                                      |
| 4 Interactive blocks and quizzes | not started                                                      |
| 5 Commerce                       | not started                                                      |
| 6 Community and ratings          | not started                                                      |
| 7 Polish and launch              | not started                                                      |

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

## Gates

`npm run gate` runs them in order. Each one runs, none is described:

| Gate            | Command             | What it proves                                                                                                                                                                                                     |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Types           | `npm run typecheck` | `tsc --noEmit`, strict, no `any` escaped                                                                                                                                                                           |
| Lint and format | `npm run lint`      | Biome 2, recommended rules plus `noExplicitAny` and `noNonNullAssertion`                                                                                                                                           |
| Unit            | `npm run test`      | Vitest: `can()` for every role and resource, and the environment contract                                                                                                                                          |
| Build           | `npm run build`     | the production build, which type-checks the app again                                                                                                                                                              |
| End to end      | `npm run test:e2e`  | starts the database, migrates, seeds, then Playwright on two viewports: RTL, no horizontal overflow, axe with nothing serious or critical, the four states, magic-link sign-in and sign-out, English left-to-right |

CI adds two things a laptop cannot: the same migrations applied to a real
`postgres:14` service container, and a drift gate that fails if `drizzle-kit
generate` produces a migration that is not committed.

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
