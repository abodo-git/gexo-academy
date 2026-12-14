# Triage of the 27 linter divergences

`python3 run_corpus.py --target` reports 27 mismatches against `references/05`:
15 gaps, 7 bypasses, 4 crashes, 1 false positive. This file says what happens to
each one before any code is written, so a case is never quietly made to pass by
changing what it expects. No file in `tests/fixtures/lint-corpus/` is edited.

Three verdicts: **fix**; **fix + spec edit** (the check is right and 05 never
documented it, so the code lands with the edit to 05 in the same commit);
**refuse** (the case asks for something the spec does not sanction, with the
reason).

## The 15 gaps: 05 requires a verdict, the linter says nothing

| case | rule | verdict |
|---|---|---|
| `A18-embed-evil-domain` | embed-sim domain allowlist | **fix**: `embed-sim` does ship in v1 (9 textual + 7 interactive = 16; the four that do not ship are hotspot, compare, diagram and code-playground), so the block exists and its `src` domain is checked against the allowlist. The allowlist is a linter parameter like the hype list, and an empty allowlist rejects every embed. |
| `A19-video-no-captions` | every video needs captions or a text alternative | **fix + spec edit**: `video.captionsUrl` required unless a transcript block follows. Flagged for the user below. |
| `B1-step-title-noun` | step title starts with an imperative | **fix** as a warning, per 05's own parenthetical (الفعل الأمر: تحذير), over an expandable verb list. |
| `B2-step-title-past-verb` | same | **fix** as a warning, same heuristic. |
| `B3-proof-empty-prompt` | proof = kind + text + checklist | **fix**: Zod `.min(1)` on the prompt. |
| `B4-proof-review-bogus` | review from the enum | **fix**: enum `self|auto|manual` plus the `auto` legality rule from the format decisions (only classification, link, and file with accept). |
| `B5-img-no-alt-do`, `B6-img-no-alt-prove`, `C9-html-img-no-alt` | alt non-empty anywhere | **fix**: the `image` block requires `alt`; raw `<img>` is not a block, so an HTML image is an unknown node and an error. |
| `B8-hype-config` | the hype list is configurable | **fix**: `lintLesson(lesson, { hype })`, default list, word-boundary matching. |
| `C6-checklist-over-6`, `C7-checklist-item-200` | checklist max 6, item max 140 | **fix**: Zod `.max(6)` and `.max(140)`, straight from 05's schema. |
| `C8-missing-section-suppresses-global` | global checks before any early return | **fix** by construction: issues are collected in phases, never with an early return. |
| `E2-types-not-validated` | frontmatter types validated | **fix**: Zod rejects (`minutes` and `order` numbers, `skills` an array of slugs). |
| `F5-proof-minimal` | proof = kind + text + checklist + review | **fix**: all four required. |
| `F7-read-only-now` | `read.blocks` min(1) | **fix**: a read section containing only `:::now` fails. |

## The 7 bypasses: a check exists, malformed input defeats it

| case | what defeats it | verdict |
|---|---|---|
| `C1-proof-kind-suffix` | `\w+` stops at the hyphen, so `kind=screenshot-bogus` matches `screenshot` | **fix**: the kind is parsed as an attribute and compared exactly. |
| `C2-now-prefix` | `startswith(":::now")` accepts `:::nowhere` | **fix**: directives are parsed as directives, so `nowhere` is an unknown name. |
| `C3-now-empty` | an empty `:::now` passes | **fix**: one action required after trim. |
| `C4-proof-prefix` | `startswith(":::proof")` accepts `:::proofread` | **fix**: same parser. |
| `C5-unknown-block` | `:::evil-widget{src=x}` passes with zero issues | **fix**: the block registry is the only authority; unknown name is an error, not a warning. |
| `F4-checklist-before-directive` | criteria searched across the whole proof section | **fix**: the proof node owns its checklist; `- [ ]` outside a checklist scope is an error. |
| `G1-hype-end-of-line` | «سر» at the end of a line does not warn | **fix**: word boundaries that treat Arabic punctuation and line ends as boundaries. |

## The 4 crashes

`E1-empty-step-title`, `F2-empty-step-title`, `F8a-crash`, and
`BATCH-crash-aborts-run` (`F8a` then `F8b`: empty stdout, healthy file never
linted). **fix**: a step title is required and the issue carries its line; one bad
file never stops a batch; every file gets a report line, per 05's bulk import.

## The 1 false positive

`G2-hype-false-positive`: «تكسر» triggers the hype warning because the matcher has
no word boundaries. **fix**: with boundaries «تكسر» is not «سر» and the file passes.

## The 5 undocumented checks

`D1-access-bogus`, `D2-missing-field`, `D3-sections-out-of-order`,
`D4-missing-section`, `D5-no-frontmatter` already produce the error the corpus
wants, and each is a rule 05 never states. **fix + spec edit**: the checks stay and
05 documents them in the same commit. A lesson written from 05 alone must not be
rejected by a rule 05 does not contain.

## Two readings for the user to confirm

1. **Which frontmatter fields are required.** `D2-missing-field` expects nine
   (`id`, `title`, `track`, `chapter`, `order`, `minutes`, `access`, `skills`,
   `summary`). 05's example shows all nine; its Zod lesson schema contains none of
   `track`, `chapter`, `order`, `minutes`, `access` or `skills`, because those are
   database columns. **Decided: the LMD file requires all nine.** The file is the
   authoring artifact and the importer has to place a lesson from the file alone, a
   CLI import with no panel to ask being exactly phase 1; the stored content does
   not repeat what the database already holds. The apparent duplication is the
   point, not an oversight.
2. **Captions for every video.** `A19` makes a missing caption an error. **Decided:
   a transcript block directly after the video is the primary answer**, because the
   spec's second unbreakable rule is that the page is the source and the video is
   derived from it: a transcript block is not a workaround for captions, it is the
   source the video should have been made from. `captionsUrl` stays for authors who
   own one; it points at something the author cannot edit, which is why it is the
   alternative and not the rule.

## What is not happening

- No case file is edited and no expectation changed to match the code.
- `hotspot`, `compare`, `diagram` and `code-playground` are not implemented in v1, so
  a case using them fails as an unknown block. That is the registry working. The
  other seven interactive blocks ship, embed-sim included.
- The supplied `lint_lesson_md.py` is not patched. It stays in
  `docs/academy-builder/scripts/` with `LINTER-NOTES.md` beside it and becomes a
  thin wrapper over `lintLesson` once that exists.
