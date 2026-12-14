# Audit: the old repository against the skills-academy-builder spec

Run on 14 December 2026 against `github.com/abodo-git/gexo-academy` at commit
`aae12b6`, before anything was deleted. 91 tracked files, 1.5 MB, 20 commits, two
hand-rolled sub-projects: `site/` (a static generator concatenating HTML strings)
and `panel/` (a `node:http` server on port 4173 with a file store). It built and
its five `check-*.mjs` gates passed, so it was a working repository built to a
different plan, not a broken one. That is the honest starting point.

## Reusable, and where it went

| What | Files | Verdict |
|---|---|---|
| Editorial guides | `01-الصوت-والنبرة.md`, `02-أنواع-المحتوى.md`, `03-خط-الإنتاج.md`, `04-بوابات-الجودة.md` | Kept, moved to `docs/editorial/` with English names. They say what the spec says and carry before/after examples the spec lacks. |
| Curriculum taxonomy | `الوحدات/خريطة-الدروس.csv` (91 lessons, 22 chapters, 8 tracks, each row with a one-sentence outcome) | Kept as planning material in `docs/content-plan/units/`. The taxonomy and the outcome sentences are the right seed for `tracks`, `chapters`, `lessons.summary`; the CSV itself is not app data. |
| Lesson 1 | `الدروس/الدرس-01.md` (649 words including its video script and image brief; the lesson body is ~450) | Kept in `docs/content-plan/lessons/` to be converted to LMD in phase 1. Real original Arabic, 4 action steps, a proof, and three criteria that already begin «أنجزتها إذا». |
| Quiz and media briefs | `الدرس-01.qa.md` (247 words), `الدرس-01.assets.md` (1240 words: type, placement, alt text, caption, generation prompt) | Kept as content-plan material. The quiz becomes `quiz-inline` blocks in phase 4; the media brief is a good production idea the spec covers with `lesson_outputs` and `media_assets`. |
| Design tokens and contrast | `site/src/design/tokens.ts` (412 lines, ~50 named tokens with labels and hints), `site/src/design/contrast.ts` | Values ported to `src/design/tokens.css` (light and dark). The old contract had 24 contrast pairs, lowest 5.64:1. The token editor itself was not ported: it is not in the spec. |
| Fonts | `site/src/fonts/amiri-400.woff2`, `amiri-700.woff2`, `site/src/styles/fonts.css` | Files kept in `src/fonts/`, wired through `next/font/local`. Amiri is now the heading face. |
| RTL discipline | `site/src/styles/main.css` (36 KB) | Zero physical `margin-left/right` or `padding-left/right`, 31 logical properties. The discipline was real; the CSS itself is keyed to old markup and Tailwind replaced it. |
| Money formatting | `site/src/data/money.ts` | Logic worth keeping (integer minor units, `Intl` formatting, EGP symbol). Not needed in phase 0; phase 5 takes it. |
| Arabic copy | `site/src/pages/{home,features,subscribe,map,lesson}.ts`, ~3,364 words | Harvested conceptually into `messages/ar.json`. What shipped is rewritten and shorter: the old copy described a product with 91 lessons and a course map, which does not exist yet. |
| Panel logic | `panel/src/server/importer.ts`, `csv.ts`, `panel/src/shared/labels.ts`, `panel/src/shared/plans.ts` | The importer (map parse, sha, preview/report) and the output labels (`page/image/video/clip`) are worth porting in phases 1 and 3. The plan validators are worth keeping as rules; the model is not. |

## Rewritten

- `site/src/build.ts`, `site/src/pages/*.ts`, `site/src/site/{layout,html,ar}.ts`: a static
  generator is replaced by Next.js App Router, `next-intl` and server components.
- `site/src/client/{lesson,map,progress}.ts`: vanilla DOM against static HTML, replaced by
  React components and, from phase 2, server-held progress.
- `site/src/data/{lesson,plans,availability,media,qa,site}.ts`: build-time readers of
  markdown and JSON, replaced by service modules over Postgres.
- `panel/src/server/{index,store,design,plans}.ts` (696 + 1005 + 323 + 236 lines) and all of
  `panel/src/client/*` plus `panel/public/*` (1413-line stylesheet): a custom router, a
  sqlite/JSON store and a vanilla panel, replaced by the admin modules in phase 3.
- `scripts/check-server.mjs`, `site/scripts/check-{map,numerals,plans,lessons,design}.mjs`:
  five gates that grep built HTML with regexes. The ideas move to Vitest and Playwright;
  the code does not.

## Deleted

- `site/src/data/map.generated.ts` (816 generated lines), `site/scripts/gen-map.mjs`,
  `site/public/`, `site/tsconfig*.json`, `site/package.json`.
- The whole of `panel/` as a running application: server, store, JSON fallback, client,
  public assets.
- `start.bat`, `start.sh`, `config.json` (port 4173, paths to the CSV and the store),
  the root `package-lock.json`.
- The panel's token editor at `/admin/#/design`. The spec's `/design` is a component
  gallery; token editing is not in scope. Deferred, not deleted by accident.

## Violations that were not ported

- Progress lived in `localStorage` (`site/src/client/progress.ts`). The spec forbids it.
- Prices were edited in place (`panel/src/server/plans.ts` mutated `amountMinor`). The spec
  requires copying a price and retiring the old one.
- No four states anywhere: the pages were static strings.
- No tests of any kind: no vitest, no Playwright, no axe, no screenshots. The five
  `check-*.mjs` scripts were the only automated checks.

## What was wrong with the supplied lesson linter

These belong together, because each one is a rule the document promises and the code
does not deliver:

- **A banned word that never matches.** The hype list held «سر » with a trailing space
  inside the string, so the word passed silently at the end of a line, which is
  exactly where a writer puts it. A check that cannot fire on the case someone would
  write is worse than no check, because it reports success.
- **An early return that hides defects.** A file missing a section returned before the
  general checks, so the most broken file reported the fewest errors.
- **A registry nothing enforces.** `:::evil-widget` passed with zero issues, so the
  block registry, which is the format's whole safety argument, was not enforced at the
  boundary.
- **Checks defeated by a hyphen or a prefix.** `kind=screenshot-bogus` matched
  `screenshot`; `:::nowhere` satisfied the mandatory now block; `:::proofread`
  satisfied the proof.
- **A crash where a report belongs.** An empty step heading raised `IndexError` and
  killed a batch, so one bad file erased the report for every file after it.

Full detail, case by case, in `docs/academy-builder/LINTER-NOTES.md`.

## Honest verdict on the 91 lessons

They do not survive as content. 90 of them are a title and one sentence of intent, status
«لم يبدأ»; one is written. The curriculum survives as a plan, and lesson 1 survives as
prose that converts to LMD. Nothing else in the repository was a lesson.
