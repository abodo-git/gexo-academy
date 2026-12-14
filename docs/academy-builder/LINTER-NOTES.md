# What is wrong with the supplied `lint_lesson_md.py`

The original script is kept in this folder unchanged, so the next reader can see
what we were given. Do not treat it as the content gate. It is a CLI over
Markdown that never calls Zod, so it can bless a file whose JSON the schema
would reject, and the block registry (the whole security story of the LMD
format) is not enforced at the format boundary at all.

Findings from running it against 40 files that should all be rejected:

- **Unknown blocks pass.** `:::evil-widget` returns zero errors.
- **Checks that cannot fail.** `kind=(\w+)` stops at the hyphen, so
  `kind=screenshot-bogus` passes. `startswith(":::now")` accepts `:::nowhere`
  as the mandatory now-block. `startswith(":::proof")` accepts `:::proofread`
  as the proof. An empty `:::now` passes. A read section containing nothing but
  `:::now` passes a schema that requires `.min(1)`.
- **Proof criteria are searched across the whole proof section** instead of
  after the directive, so a criterion placed before it satisfies a proof that
  has none.
- **Early returns hide defects.** Lines 73-74 return before the general checks
  when any section is missing, so the most broken file reports the fewest
  errors: a file missing «تحقّق», with a `utm_source` link and the word
  «مذهل», reports one error and neither of those.
- **An empty step heading (`### `) throws IndexError** with no report line, and
  in a batch run it kills the loop: one broken file and the healthy file after
  it is never checked. Reference 05 requires a pass/fail line per file.
- **It is stricter than the document** in four places it never mentions: an
  access enum, nine required frontmatter fields, section presence and section
  order. A lesson written from 05 alone can be rejected by it.

What replaces it (phase 1): `lintLesson(lesson)` as a pure function over the
parsed lesson, building on the Zod schema rather than beside it. Unknown block
types rejected by the registry, every check proven able to fail by a fixture,
no early return that skips the general checks, one bad file never stopping the
batch, and this CLI reduced to a thin wrapper over the function.
