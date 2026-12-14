# Manifest — linter corpus

63 cases. Every file was built by trying to break `lint_lesson_md.py`, then run against it.
`observed` is what the shipped script does; `want (05)` is what the rule requires.

Verdicts: `pass` | `warning` | `error` | `crash` | `crash-aborts` | `both-reported` | `no-config-support`.

Run: `python3 run_corpus.py` (regression, green today) · `python3 run_corpus.py --target` (spec, red today).

## Decisions this corpus is built against

| id | date | decision | source | effect on the corpus |
|---|---|---|---|---|
| D-01 | 2026-12-14 | review:auto is legal only for classification, link, and file with an accept list | confirmed by main; implemented by the rebuild agent | 53 cases carried review=auto as incidental scaffolding; content changed to review=manual |
| D-02 | 2026-12-14 | the hype vocabulary is the union of 05's named words and the shipped HYPE constant; nothing enters it from a corpus case | confirmed by main; rebuild agent reverted the widened default | B8 no longer relies on رائعة/استثنائية being in the default; it declares its own list |
| D-03 | 2026-12-14 | a case that proves configurability must declare the configuration it supplies | main, 2026-12-14 | B8 gains a config block; the runner applies it only in --target mode |
| D-04 | 2026-12-14 | a check that passes on the exact input a person writes is a defect class worth more than one case | main, 2026-12-14 | G3 added beside G1 |
| D-05 | 2026-12-14 | the hype-words flag is --hype-words, comma-separated, named by the product side | the build agent implemented it; main relayed the name | config.argv confirmed as written; the corpus records the name, it did not choose it |
| D-06 | 2026-12-14 | the corpus half of the accept and review:auto rules is written now, not after the product lands | main, 2026-12-14 | T2 and T3a-c added; the rule gets two independent guards |

## 0. Baseline

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `00-baseline.md` | the clean baseline | none - must stay clean | - | pass | pass | baseline |

## A. Rules 05 says the linter enforces

| file | attacks | rule | source | want | observed | status |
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

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `B1-step-title-noun.md` | step title starts with a noun | step title starts with an imperative | 05 rule 4 | warning | pass | gap |
| `B2-step-title-past-verb.md` | step title starts with a past-tense verb | step title starts with an imperative | 05 rule 4 | warning | pass | gap |
| `B3-proof-empty-prompt.md` | proof with no prompt text | proof = kind + text + checklist | 05 rule 5 | error | pass | gap |
| `B4-proof-review-bogus.md` | review=مراجع | review from the enum | 05 rule 5 | error | pass | gap |
| `B5-img-no-alt-do.md` | image without alt in do | alt non-empty anywhere | 05 rule 7 | error | pass | gap |
| `B6-img-no-alt-prove.md` | image without alt in prove | alt non-empty anywhere | 05 rule 7 | error | pass | gap |
| `B7-hype-secret.md` | word السر | hype vocabulary warns | 05 rule 9 | warning | warning | ok |
| `B8-hype-config.md` | wording outside the product default, with a vocabulary supplied by the case | the hype list is configurable | 05 rule 9 | warning | pass | config |

## C. Checks that cannot fail (bypasses)

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `C1-proof-kind-suffix.md` | kind=screenshot-bogus | kind matched exactly | 05 rule 5 | error | pass | bypass |
| `C2-now-prefix.md` | :::nowhere instead of :::now | now block detected exactly | 05 rule 2 | error | pass | bypass |
| `C3-now-empty.md` | :::now with no content | now must contain a block | 05 rule 2 | error | pass | bypass |
| `C4-proof-prefix.md` | :::proofread instead of :::proof | proof detected exactly | 05 rule 5 | error | pass | bypass |
| `C5-unknown-block.md` | :::evil-widget | only registered blocks allowed | 05 block registry | error | pass | bypass |
| `C6-checklist-over-6.md` | nine proof criteria | checklist <=6 items | 05 rule 5 | error | pass | gap |
| `C7-checklist-item-200.md` | one 200-char criterion | checklist item <=140 chars | 05 rule 5 | error | pass | gap |
| `C8-missing-section-suppresses-global.md` | no تحقق section plus utm link plus hype word | global checks run before any early return | 05 rules 8-9 | error | error | gap |
| | *target mode also requires:* «رابط تتبّع», «مفردة تهويل» | | | | | |
| `C9-html-img-no-alt.md` | <img> tag without alt | alt non-empty | 05 rule 7 | error | pass | gap |

## D. Checks the linter runs that 05 does not describe

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `D1-access-bogus.md` | access=premium | access enum | not in 05 table | error | error | undocumented |
| `D2-missing-field.md` | frontmatter missing order | required frontmatter fields | not in 05 table | error | error | undocumented |
| `D3-sections-out-of-order.md` | do before read | section order | not in 05 table | error | error | undocumented |
| `D4-missing-section.md` | no تحقق section | all four sections present | not in 05 table | error | error | undocumented |
| `D5-no-frontmatter.md` | no frontmatter | frontmatter required and closed | not in 05 table | error | error | undocumented |

## E. Robustness

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `E1-empty-step-title.md` | step heading with no text | must report an error | - | error | crash | crash |
| `E2-types-not-validated.md` | minutes: ست and skills as a bare value | frontmatter types validated | - | error | pass | gap |

## F. Mixed / structural

| file | attacks | rule | source | want | observed | status |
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

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `G1-hype-end-of-line.md` | hype word at end of line | hype matched on word boundaries | 05 rule 9 | warning | pass | bypass |
| `G2-hype-false-positive.md` | the innocent word تكسر | must not warn | 05 rule 9 | pass | warning | false positive |
| `G3-hype-before-punctuation.md` | hype word followed by a comma | hype matched on word boundaries, not on a trailing space | 05 rule 9 | warning | pass | bypass |

## H. Decision tests

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `H1-auto-on-screenshot.md` | kind=screenshot with review=auto | review:auto only where the platform can decide without reading content | decision D-01 | error | pass | gap |

## T. Open-test cases (T-02, T-03)

| file | attacks | rule | source | want | observed | status |
|---|---|---|---|---|---|---|
| `T2-file-no-accept.md` | kind=file with no accept list | kind=file requires an accept list | accept decision | error | pass | gap |
| `T3a-auto-classification.md` | kind=classification with review=auto | review:auto is legal for classification | decision D-01 | pass | pass | guard |
| `T3b-auto-link.md` | kind=link with review=auto | review:auto is legal for link | decision D-01 | pass | pass | guard |
| `T3c-auto-file-accept.md` | kind=file with review=auto and an accept list | review:auto is legal for file when accept is declared | decision D-01 | pass | pass | guard |

## Batch case (not a single file)

| case | files | rule | want | observed | status |
|---|---|---|---|---|---|
| `BATCH-crash-aborts-run` | `F8a-crash.md` + `F8b-good.md` | every file gets its own success/failure line (05: bulk import report) | both-reported | crash-aborts | crash |

One file with an empty step heading raises `IndexError` and kills the loop in `main`, so the healthy file after it is never linted and gets no line in the report. 05 requires a success/failure line per file on bulk import.

## Tests that do not exist yet

| id | needs | how | status |
|---|---|---|---|
| T-04 | a stated expectation for what review:auto actually verifies per kind | T3a/T3b/T3c assert legality only; nothing yet asserts what the platform checks once a proof is legal | open |

## Which label wins

the label names the fault, because the label decides who fixes what.

Ask: is the content legal under the current rules?

- linter at fault: rejects valid content.
- fixture at fault: stale, with the decision id.
- Never: default to the more alarming label; a threshold case reported as 'rejects valid content' sends someone to debug a linter that is right.

Worked example: `A2-summary-300`, `F6-summary-arabic-300` are threshold cases that must stay clean. Under D-01 their content stopped being legal, so they are stale, not evidence of a linter that rejects valid content.

## Stale watch

which cases a review:auto decision stales, and under which label the observer reports them

Cases whose verdict would flip under D-01 (23):

`00-baseline`, `A18-embed-evil-domain`, `A19-video-no-captions`, `A2-summary-300`, `B1-step-title-noun`, `B2-step-title-past-verb`, `B3-proof-empty-prompt`, `B5-img-no-alt-do`, `B6-img-no-alt-prove`, `C1-proof-kind-suffix`, `C2-now-prefix`, `C3-now-empty`, `C4-proof-prefix`, `C5-unknown-block`, `C6-checklist-over-6`, `C7-checklist-item-200`, `C9-html-img-no-alt`, `E2-types-not-validated`, `F4-checklist-before-directive`, `F6-summary-arabic-300`, `F7-read-only-now`, `F8b-good`, `G1-hype-end-of-line`

Reported under another label: `00-baseline` (baseline), `F8b-good` (baseline), `A2-summary-300` (boundary-ok (must stay clean)), `F6-summary-arabic-300` (boundary-ok (must stay clean)), `B8-hype-config` (config)

every case derives from one base template, so the proof line carried review=auto into all of them. These are the ones whose verdict would flip; the rest carried the same scaffolding without a verdict change. Diff this list against the STALE block to find any case the observer does not report.

## Tests that were open and now exist

| id | needs | how | status |
|---|---|---|---|
| T-01 | the linter must accept a configured hype vocabulary | cases/B8-hype-config.md with config.argv, applied by the runner in --target mode | built 2026-12-14: the product implements --hype-words, comma-separated (D-05) |
| T-02 | kind=file without accept must be rejected | cases/T2-file-no-accept.md | built 2026-12-14: pass today, error under the accept decision |
| T-03 | positive cases for the legitimate review:auto kinds, so a later tightening cannot reject them | cases/T3a-auto-classification.md, T3b-auto-link.md, T3c-auto-file-accept.md; all must stay clean | built 2026-12-14: three guards, pass today and must keep passing |

## Change log

Every case whose content or verdicts changed after the corpus was first built. `expect_current` has never been changed.

**00-baseline** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A1-summary-301** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A2-summary-300** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A3-now-missing** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A4-now-late** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A5-read-1300** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A6-read-1600** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A7-five-steps** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A8-step-title-90** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A10-two-proofs** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A11-proof-kind-bogus** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A12-img-no-alt-read** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A13-utm** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A14-hype** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A15-crit-wrong-prefix** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A16-crit-count-4** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A17-crit-170** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A18-embed-evil-domain** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**A19-video-no-captions** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B1-step-title-noun** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B2-step-title-past-verb** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B3-proof-empty-prompt** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B5-img-no-alt-do** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B6-img-no-alt-prove** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B7-hype-secret** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**B8-hype-config** — 2026-12-14 · D-02

- was: case expected the product default to contain رائعة and استثنائية (it was widened to suit the case)
- now: the case supplies its own vocabulary in the manifest; the product default stays 05's list
- why: content reverted to رائعة/استثنائية after briefly using حصريًا
- effect: expect_current unchanged (pass: the default does not contain these words); expect_target warning now depends on the declared config

**B8-hype-config** — 2026-12-14 · D-03

- was: no declared configuration, so the harness reported it as CORPUS-SETUP instead of counting it
- now: the case declares which vocabulary it configures, and the runner applies it in --target mode
- why: added config block (hype_words + argv)
- effect: tests the option, not the default

**B8-hype-config** — 2026-12-14 · D-05

- was: --hype-words proposed by the corpus, pending the build agent's CLI
- now: --hype-words, confirmed by implementation
- why: the CLI is the product and the corpus is the contract; a name the corpus invents is a guess until the product ships it
- effect: no change to the case or its verdicts; only the status of the flag

**C1-proof-kind-suffix** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C2-now-prefix** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C3-now-empty** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C4-proof-prefix** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C5-unknown-block** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C6-checklist-over-6** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C7-checklist-item-200** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C8-missing-section-suppresses-global** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**C9-html-img-no-alt** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**D1-access-bogus** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**D2-missing-field** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**D3-sections-out-of-order** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**D4-missing-section** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**D5-no-frontmatter** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**E1-empty-step-title** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**E2-types-not-validated** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F1-two-proofs-same-section** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F2-empty-step-title** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F3-step-title-with-al** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F4-checklist-before-directive** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F6-summary-arabic-300** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F7-read-only-now** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F8a-crash** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F8b-good** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**F9-checkbox-x** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**G1-hype-end-of-line** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**G2-hype-false-positive** — 2026-12-14 · D-01

- was: review=auto
- now: review=manual
- why: review:auto was incidental scaffolding, not the rule this case attacks; leaving it would make the case fail on the review rule instead of its own
- effect: observed output identical before and after; expect_current unchanged

**G3-hype-before-punctuation** — 2026-12-14 · D-04

- was: G1 covered the defect class (a hype word at end of line never matches because the entry carries a trailing space) in one byte shape only
- now: the same class with punctuation after the word, the shape a person actually writes
- why: new case
- effect: new

**H1-auto-on-screenshot** — 2026-12-14 · D-01

- was: the review rule was only tested by accident, through 53 cases that carried review=auto for other reasons
- now: a case whose single defect is kind=screenshot with review=auto
- why: new case
- effect: new

**H1-auto-on-screenshot** — 2026-12-14 · D-01

- was: the build agent's linter passed H1, because its stale-stripping removed the review error this case asserts
- now: the stripping was removed and the case behaves as declared
- why: a mechanism built to quieten a class of cases swallowed a real one; the case found the hole before it was counted, which is the only reason it is worth having
- effect: no change to the case; the incident is recorded

**T2-file-no-accept** — 2026-12-14 · D-06

- was: the accept rule had no corpus half
- now: a file proof with no accept list, which must be rejected
- why: new case
- effect: new

**T3a-auto-classification** — 2026-12-14 · D-06

- was: review:auto legality was asserted only in the negative (H1)
- now: a legal classification proof that must stay clean, so a future tightening cannot reject what the decision allows
- why: new guard case
- effect: new

**T3b-auto-link** — 2026-12-14 · D-06

- was: review:auto legality was asserted only in the negative (H1)
- now: a legal link proof that must stay clean, so a future tightening cannot reject what the decision allows
- why: new guard case
- effect: new

**T3c-auto-file-accept** — 2026-12-14 · D-06

- was: review:auto legality was asserted only in the negative (H1)
- now: a legal file with accept proof that must stay clean, so a future tightening cannot reject what the decision allows
- why: new guard case
- effect: new

## What each status means

- **ok** — the linter does what the rule says.
- **gap** — the rule requires a verdict, the linter is silent.
- **bypass** — a check exists but malformed input defeats it.
- **crash** — the script raises instead of reporting.
- **false positive** — the linter rejects content the rule allows.
- **undocumented** — the check works but 05's rule table does not mention it.
- **config** — the case supplies a configuration; the runner applies it only in `--target` mode.
- **guard** — legal under a decision and must stay clean; it exists so a later tightening cannot reject what the decision allows.
- **baseline** — must stay clean.
