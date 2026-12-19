# Releasing

A release here is three things: a commit on `main` that CI has passed, a tag on that commit, and an instance deployed
from it. The version lives in `package.json` and nowhere else; `src/lib/version.ts` reads it and the site footer shows
it, so a person reporting a problem can say which build they are on.

**Nothing in this file happens without the owner's word.** A tag and a deploy are his call; this is the procedure for
when he gives it.

## Before

- [ ] CI is green on the exact commit to be released - not on the previous one, and not "green earlier".
- [ ] `docs/audit.md` has been re-read against that commit, and no row claims something the tree does not have.
- [ ] `.env.example` matches `src/lib/env.ts` plus the mail, storage and alert variables in `docs/deploy.md`.
- [ ] The mail provider is configured on the target. Without it nobody can sign in, and the sign-in page says so.
- [ ] The three legal blanks are filled and a lawyer has reviewed the pages, **or** the release is not public and the
      pages stay `noindex` as they are.
- [ ] `npm run backup` and `npm run restore:rehearsal` pass against the target's Postgres, and the dumps have a
      destination outside the app directory.
- [ ] `ALERT_WEBHOOK_URL` is set, so the four rules have somewhere to go.

## Steps

1. Tag the commit: `git tag -a vX.Y.Z -m "…" && git push origin vX.Y.Z`. Only with his word.
2. Deploy it as `docs/deploy.md` §3 says: `npm ci`, `db:migrate`, optional `db:seed`, `import:lessons`, `build`,
   `start`.
3. Run the smoke checks below against the deployed instance.

## Smoke checks, with the reading each one should give

| Check | Expected |
| --- | --- |
| `GET /api/health` | 200 `{"status":"ok"}` |
| `GET /ar`, `/ar/lessons` | 200 |
| A published lesson's page | 200, and it renders its steps |
| Sign-in with a real address | the link arrives in the inbox, not a file |
| A proof upload | the reviewer sees it in the queue |
| A certificate code at `/verify/[code]` | 200 for a real code, 404 for a made-up one |
| The four `/api/dev/*` endpoints | 404 (`DEV_OUTBOX` unset) |
| An unsigned `/api/assets/<key>` | 403 |
| The footer | the version being released |

## After

- Watch the alert rules for an hour: webhook failures, server error rate, slow responses, failed sign-ins.
- Confirm the first scheduled backup ran, and that the rehearsal against it passed.
- Write the release into `docs/state.md`: the tag, the date, and what changed since the last one.

## Undoing a release

- **Code**: redeploy the previous tag. Nothing in this app holds state that a redeploy loses.
- **Data**: restore the last dump and the two file directories per `docs/deploy.md` §5. The rehearsal is the proof
  that this works; run it before you need it.
- **Not undoable**: a magic link already sent, a published lesson (unpublish it instead), and any charge a live
  payment provider has taken - refunds go through the provider, not through this app.
