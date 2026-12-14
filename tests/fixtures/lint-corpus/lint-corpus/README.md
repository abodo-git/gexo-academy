# Linter corpus for `lint_lesson_md.py`

A regression suite built from the outside: every case is a lesson file written to make the linter say the wrong thing, then run against it. Nothing here was written from the document. That is why it catches things the document cannot: the checks that can never fail, the ones defeated by a hyphen, and the two lines that return before the general checks run.

## Contents

```
cases/            57 LMD files, one per attack
manifest.json     machine-readable: rule, source, verdicts, observed output
manifest.md       the same, readable, grouped
run_corpus.py     the runner
build_manifest.py regenerates manifest.json from the cases (re-runs the linter)
```

## Run it

```
python3 run_corpus.py                        # asserts what the linter does TODAY
python3 run_corpus.py --target               # asserts what references/05 requires
python3 run_corpus.py --status gap,bypass    # only those states
python3 run_corpus.py --linter <path>        # a different build of the linter
```

Two verdicts per case:

| field | meaning |
|---|---|
| `expect_current` | what the shipped script does. The default mode asserts this. |
| `expect_target` | what 05 says it must do. `--target` asserts this. |

Default mode is green today (57 cases, 0 mismatches), so it can be added to the app as-is: it goes red if a change makes the linter start accepting something it used to reject, or reject something it used to accept. `--target` is red today by design (27 mismatches) and is the fix checklist, ordered by what it breaks.

## Status vocabulary

- `ok` — does what 05 says (22 cases).
- `gap` — 05 requires a verdict, the linter is silent (16).
- `bypass` — a check exists but malformed input defeats it (7).
- `crash` — the script raises instead of reporting (3).
- `false-positive` — the linter rejects content 05 allows (1).
- `undocumented` — the check works but 05's rule table never mentions it (5).
- `baseline` — must stay clean (2).

## The five cases to read first

1. `C5-unknown-block.md` — `:::evil-widget{src=x}` passes with zero issues. The allowed-block registry is the format's whole safety argument and nothing on the LMD boundary enforces it.
2. `C8-missing-section-suppresses-global.md` — a file missing «تحقّق», carrying a `utm_source` link and the word «مذهل», gets exactly one error. Lines 73–74 return before the general checks, so the broken file is the one whose other defects go unreported.
3. `BATCH-crash-aborts-run` — `F8a-crash.md` then `F8b-good.md`: `IndexError` on an empty step heading kills the loop, stdout is empty, the healthy file is never linted. 05 requires a line per file on bulk import.
4. `C1-proof-kind-suffix.md` — `kind=screenshot-bogus` passes, because `\w+` stops at the hyphen and matches `screenshot`.
5. `G2-hype-false-positive.md` — the innocent word «تكسر» triggers the hype warning, while «سر» at the end of a line (`G1`) does not. The matcher has no word boundaries.

## Positive fixtures

`00-baseline.md` and `F8b-good.md` are the two files that must always pass. The three real lessons (`sheets-one-table`, `sheets-formulas`, `sheets-one-question`) are the end-to-end positive path and live with the content work, not here.

## Adding a case

Write the file, run the linter, add an entry to `build_manifest.py` with both verdicts and a status, then `python3 build_manifest.py`. Do not write a case from the rule text: write the file you think should be rejected, run it, and record what actually happened. A case that passes on the first try is either a working rule or a broken one, and the manifest is where you say which.
