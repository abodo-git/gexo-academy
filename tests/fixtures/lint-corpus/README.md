# Linter corpus for `lint_lesson_md.py`

A regression suite built from the outside: every case is a lesson file written to make the linter say the wrong thing, then run against it. Nothing here was written from the document. That is why it catches things the document cannot: the checks that can never fail, the ones defeated by a hyphen, and the two lines that return before the general checks run.

## Contents

```
cases/            62 LMD files, one per attack
manifest.json     machine-readable: rule, source, verdicts, config, history, observed output
manifest.md       the same, readable, grouped, with the decision log and change log
history.json      per-case change trail; build_manifest.py merges it in
run_corpus.py     the runner
build_manifest.py regenerates manifest.json from the cases (re-runs the linter)
gen_manifest_md.py renders manifest.md from manifest.json
linter/           the supplied linter, the baseline that expect_current records
```

63 cases: 62 files plus one batch case.

## Run it

```
python3 run_corpus.py                        # asserts what the supplied linter does TODAY
python3 run_corpus.py --target               # asserts what the rules require
python3 run_corpus.py --status gap,bypass    # only those states
python3 run_corpus.py --linter <path>        # the product build instead of the supplied one
```

Two verdicts per case:

| field | meaning |
|---|---|
| `expect_current` | what the supplied script does. The default mode asserts this. |
| `expect_target` | what the rules require. `--target` asserts this. |

Default mode is green today (63 cases, 0 mismatches), so it can be added to the app as-is: it goes red if a change makes the linter accept something it used to reject, or reject something it used to accept. `--target` is red against the supplied linter by design; point `--linter` at the product build to see the real target state.

A verdict can hide a missing finding. `C8` errors in the shipped linter, but for the wrong reason: the missing-section error fires and the two findings it suppresses are never printed. Verdict equality would call that a pass in target mode. So a case may carry `must_mention`: findings that must appear in target mode. `C8` names the tracking-link and hype messages, and the runner reports `[missing findings]` instead of a false pass.

`expect_current` is never edited. It is a record of what the supplied script did, and it stays true even after the product moves past it.

## Config cases

`B8-hype-config` proves the vocabulary is configurable, so it declares the vocabulary it configures:

```json
"config": {
  "hype_words": ["استثنائية", "رائعة"],
  "argv": ["--hype-words", "استثنائية,رائعة"],
  "applied_in": "target mode only"
}
```

The runner appends `argv` only in `--target` mode. Against a linter with no such option the verdict is `no-config-support`, not `crash`, so the report does not look like a broken case file. The flag is `--hype-words`, comma-separated, confirmed by the product side (D-05): the corpus records that name, it did not choose it. Neither word may enter the product default: the default is the union of 05's named words and the supplied `HYPE` constant, and a corpus case must not widen it.

## Status vocabulary

- `ok` — does what the rule says (22 cases).
- `guard` — legal under a decision and must stay clean (3): the positive half of `review:auto`, so a later tightening cannot reject what the decision allows.
- `gap` — the rule requires a verdict, the linter is silent (17).
- `bypass` — a check exists but malformed input defeats it (8).
- `crash` — the script raises instead of reporting (3).
- `false-positive` — the linter rejects content the rule allows (1).
- `undocumented` — the check works but 05's rule table never mentions it (5).
- `config` — supplies its own configuration (1).
- `baseline` — must stay clean (2).

## Which label wins

When a red case could carry two labels, the label has to name the fault, because the label decides who fixes what. Ask one question: **is the content legal under the current rules?**

- Legal, and the linter rejects it: the linter is at fault. Label it *rejects valid content*.
- No longer legal, because a decision changed a rule: the fixture is at fault. Label it *stale*, with the decision id.

Never default to the more alarming label. A threshold case (`A2-summary-300`, `F6-summary-arabic-300`) that goes red as "the linter rejected valid content" accuses the linter while the file is what changed, and sends someone to debug a linter that is right. The same red output means two opposite things, and only the rule above tells them apart.

A mechanism built to quieten a class of cases will eventually swallow a real one. It has already happened twice here: the supplied linter returns early on a malformed file (lines 73–74) and loses the tracking-link and hype findings in exactly the file that needs them most; and the build agent's stale-stripping swallowed the error `H1` exists to assert, so the linter passed the case it was written to fail. Before adding anything that suppresses output, write the case that proves the suppression does not reach a real defect.

This is also why `expect_current` is never edited: it is the only record of what the supplied linter did with the file as it stood, and every later label is measured against it.

## The two halves of a rule

Every rule gets two guards, not one. `H1` says `kind=screenshot` with `review:auto` must be rejected; `T3a`, `T3b` and `T3c` say classification, link, and file-with-accept must not be. A corpus with only the negative half cannot tell a correct tightening from an over-correction, because it is silent when the linter starts rejecting what the decision allows. `T2` is the other half of the accept rule: `kind=file` without an accept list must fail.

## The cases to read first

1. `C5-unknown-block.md` — `:::evil-widget{src=x}` passes with zero issues. The allowed-block registry is the format's whole safety argument and nothing on the LMD boundary enforces it.
2. `C8-missing-section-suppresses-global.md` — a file missing «تحقّق», carrying a `utm_source` link and the word «مذهل», gets exactly one error. Lines 73–74 return before the general checks, so the broken file is the one whose other defects go unreported.
3. `BATCH-crash-aborts-run` — `F8a-crash.md` then `F8b-good.md`: `IndexError` on an empty step heading kills the loop, stdout is empty, the healthy file is never linted.
4. `C1-proof-kind-suffix.md` — `kind=screenshot-bogus` passes, because `\w+` stops at the hyphen and matches `screenshot`.
5. `G1` and `G3` — the same defect class twice: the supplied `HYPE` entry is `"سر "` with a trailing space, so the word never matches at the end of a line (`G1`) or before punctuation (`G3`). A check that passes on the exact input a person writes. `G2` is the other direction: «تكسر» trips the warning.
6. `H1-auto-on-screenshot.md` — the review-scope decision's own test. The supplied linter accepts it; the rule rejects it.

## Positive fixtures

`00-baseline.md` and `F8b-good.md` must always pass. The three real lessons (`sheets-one-table`, `sheets-formulas`, `sheets-one-question`) are the end-to-end positive path and live with the content work, not here.

## Adding or changing a case

Write the file, run the linter, add an entry to `build_manifest.py` with both verdicts and a status, then `python3 build_manifest.py && python3 gen_manifest_md.py`.

Do not write a case from the rule text: write the file you think should be rejected, run it, and record what actually happened. A case that passes on the first try is either a working rule or a broken one, and the manifest is where you say which.

When a decision changes a case, record it in `history.json` with the date, the decision id, what it was, what it is now, and why. Keep both values. A corpus that silently changes shape teaches the next reader nothing.
