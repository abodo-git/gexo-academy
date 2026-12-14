# Manifest — linter corpus

57 cases. Every file was built by trying to break `lint_lesson_md.py`, then run against it.
`observed` is what the shipped script does; `want (05)` is what `references/05` requires.

Verdicts: `pass` | `warning` | `error` | `crash` (traceback) | `crash-aborts` (batch run stops) | `both-reported`.

Run: `python3 run_corpus.py` (regression, green today) · `python3 run_corpus.py --target` (spec, 27 red today).

## 0. Baseline

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `00-baseline.md` | the clean baseline | none - must stay clean | - | pass | pass | baseline |

## A. Rules 05 says the linter enforces

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `A1-summary-301.md` | summary of 301 chars | summary exists and <=300 chars | 05 rule 1 | error | error | ok |
| `A2-summary-300.md` | summary of exactly 300 chars | boundary: 300 is legal | 05 rule 1 | pass | pass | ok |
| `A3-now-missing.md` | no :::now block in read | now block required in read | 05 rule 2 | error | error | ok |
| `A4-now-late.md` | :::now after 250 words | now within first ~200 words | 05 rule 2 | warning | warning | ok |
| `A5-read-1300.md` | read section 1303 words | read >1200 words warns | 05 rule 3 | warning | warning | ok |
| `A6-read-1600.md` | read section 1603 words | read >8 min errors | 05 rule 3 | error | error | ok |
| `A7-five-steps.md` | five steps | 1-4 steps | 05 rule 4 | error | error | ok |
| `A8-step-title-90.md` | step title 90 chars | step title <=80 chars | 05 rule 4 | error | error | ok |
| `A9-no-proof.md` | no proof block | exactly one proof | 05 rule 5 | error | error | ok |
| `A10-two-proofs.md` | a second '## أثبت' section | duplicate section must not be silently merged | 05 rule 5 | error | error | ok |
| `A11-proof-kind-bogus.md` | kind=pdf | kind from the enum | 05 rule 5 | error | error | ok |
| `A12-img-no-alt-read.md` | image without alt in read | alt non-empty | 05 rule 7 | error | error | ok |
| `A13-utm.md` | utm_source link | no tracking links | 05 rule 8 | error | error | ok |
| `A14-hype.md` | word مذهل | hype vocabulary warns | 05 rule 9 | warning | warning | ok |
| `A15-crit-wrong-prefix.md` | criterion without أنجزتها إذا | prefix required | 05 rule 6 | error | error | ok |
| `A16-crit-count-4.md` | four criteria | exactly three | 05 rule 6 | error | error | ok |
| `A17-crit-170.md` | criterion 170 chars | criterion <=160 chars | 05 rule 6 | error | error | ok |
| `A18-embed-evil-domain.md` | embed-sim from evil.example | domain allowlist enforced | 05 rule 8 | error | pass | gap |
| `A19-video-no-captions.md` | video with no captions | video needs captions or text alternative | 05 rule 7 | error | pass | gap |

## B. Rules 05 states that the linter does not check

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `B1-step-title-noun.md` | step title starts with a noun | step title starts with an imperative | 05 rule 4 | warning | pass | gap |
| `B2-step-title-past-verb.md` | step title starts with a past-tense verb | step title starts with an imperative | 05 rule 4 | warning | pass | gap |
| `B3-proof-empty-prompt.md` | proof with no prompt text | proof = kind + text + checklist | 05 rule 5 | error | pass | gap |
| `B4-proof-review-bogus.md` | review=مراجع | review from the enum | 05 rule 5 | error | pass | gap |
| `B5-img-no-alt-do.md` | image without alt in do | alt non-empty anywhere | 05 rule 7 | error | pass | gap |
| `B6-img-no-alt-prove.md` | image without alt in prove | alt non-empty anywhere | 05 rule 7 | error | pass | gap |
| `B7-hype-secret.md` | word السر | hype vocabulary warns | 05 rule 9 | warning | warning | ok |
| `B8-hype-config.md` | wording outside the hardcoded list | hype list is configurable | 05 rule 9 | warning | pass | gap |

## C. Checks that cannot fail (bypasses)

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `C1-proof-kind-suffix.md` | kind=screenshot-bogus | kind matched exactly | 05 rule 5 | error | pass | bypass |
| `C2-now-prefix.md` | :::nowhere instead of :::now | now block detected exactly | 05 rule 2 | error | pass | bypass |
| `C3-now-empty.md` | :::now with no content | now must contain a block | 05 rule 2 | error | pass | bypass |
| `C4-proof-prefix.md` | :::proofread instead of :::proof | proof detected exactly | 05 rule 5 | error | pass | bypass |
| `C5-unknown-block.md` | :::evil-widget | only registered blocks allowed | 05 block registry | error | pass | bypass |
| `C6-checklist-over-6.md` | nine proof criteria | checklist <=6 items | 05 rule 5 | error | pass | gap |
| `C7-checklist-item-200.md` | one 200-char criterion | checklist item <=140 chars | 05 rule 5 | error | pass | gap |
| `C8-missing-section-suppresses-global.md` | no تحقق section plus utm link plus hype word | global checks run before any early return | 05 rules 8-9 | error | error | gap |
| `C9-html-img-no-alt.md` | <img> tag without alt | alt non-empty | 05 rule 7 | error | pass | gap |

## D. Checks the linter runs that 05 does not describe

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `D1-access-bogus.md` | access=premium | access enum | not in 05 table | error | error | undocumented |
| `D2-missing-field.md` | frontmatter missing order | required frontmatter fields | not in 05 table | error | error | undocumented |
| `D3-sections-out-of-order.md` | do before read | section order | not in 05 table | error | error | undocumented |
| `D4-missing-section.md` | no تحقق section | all four sections present | not in 05 table | error | error | undocumented |
| `D5-no-frontmatter.md` | no frontmatter | frontmatter required and closed | not in 05 table | error | error | undocumented |

## E. Robustness

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `E1-empty-step-title.md` | step heading with no text | must report an error | - | error | crash | crash |
| `E2-types-not-validated.md` | minutes: ست and skills as a bare value | frontmatter types validated | - | error | pass | gap |

## F. Mixed / structural

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `F1-two-proofs-same-section.md` | two proofs in one أثبت section | exactly one proof | 05 rule 5 | error | error | ok |
| `F2-empty-step-title.md` | step heading with no text (isolated) | must report an error | - | error | crash | crash |
| `F3-step-title-with-al.md` | step title starts with ال | imperative heuristic can fire | 05 rule 4 | warning | warning | ok |
| `F4-checklist-before-directive.md` | proof criterion placed before the directive | criteria belong to the proof | 05 rule 5 | error | pass | bypass |
| `F5-proof-minimal.md` | proof with kind only | proof = kind + text + checklist + review | 05 rule 5 | error | pass | gap |
| `F6-summary-arabic-300.md` | 300 Arabic chars in summary | boundary: 300 is legal | 05 rule 1 | pass | pass | ok |
| `F7-read-only-now.md` | read section containing only :::now | read.blocks min(1) | 05 schema | error | pass | gap |
| `F8a-crash.md` | crash case used in the batch test | - | - | error | crash | crash |
| `F8b-good.md` | healthy file used in the batch test | - | - | pass | pass | baseline |
| `F9-checkbox-x.md` | all proof criteria written as - [x] | proof checklist must be - [ ] | 05 rule 5 | error | error | ok |

## G. Hype matcher precision

| file | attacks | rule | source | want (05) | observed | status |
|---|---|---|---|---|---|---|
| `G1-hype-end-of-line.md` | hype word at end of line | hype matched on word boundaries | 05 rule 9 | warning | pass | bypass |
| `G2-hype-false-positive.md` | the innocent word تكسر | must not warn | 05 rule 9 | pass | warning | false positive |

## Batch case (not a single file)

| case | files | rule | want (05) | observed | status |
|---|---|---|---|---|---|
| `BATCH-crash-aborts-run` | `F8a-crash.md` + `F8b-good.md` | every file gets its own success/failure line (05: bulk import report) | both-reported | crash-aborts | crash |

One file with an empty step heading raises `IndexError` and kills the loop in `main`, so the healthy file after it is never linted and gets no line in the report. 05 requires a success/failure line per file on bulk import.

## What each status means

- **ok** — the linter does what 05 says.
- **gap** — 05 requires a verdict, the linter is silent.
- **bypass** — a check exists but malformed input defeats it.
- **crash** — the script raises instead of reporting.
- **false positive** — the linter rejects content 05 allows.
- **undocumented** — the check works but 05's rule table does not mention it, so the document and the script disagree about what is legal.
- **baseline** — must stay clean; a change here means the linter broke on valid input.
