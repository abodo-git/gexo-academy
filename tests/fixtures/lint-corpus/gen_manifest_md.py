# -*- coding: utf-8 -*-
import json
m = json.load(open("manifest.json", encoding="utf-8"))
G = {"base": "0. Baseline", "A": "A. Rules 05 says the linter enforces",
     "B": "B. Rules 05 states that the linter does not check",
     "C": "C. Checks that cannot fail (bypasses)",
     "D": "D. Checks the linter runs that 05 does not describe",
     "E": "E. Robustness", "F": "F. Mixed / structural",
     "G": "G. Hype matcher precision", "H": "H. Decision tests", "T": "T. Open-test cases (T-02, T-03)"}
S = {"ok": "ok", "gap": "gap", "bypass": "bypass", "doc": "undocumented", "crash": "crash",
     "baseline": "baseline", "false-positive": "false positive", "config": "config", "guard": "guard"}
L = ["# Manifest — linter corpus", "",
     "%d cases. Every file was built by trying to break `lint_lesson_md.py`, then run against it." % m["count"],
     "`observed` is what the shipped script does; `want (05)` is what the rule requires.", "",
     "Verdicts: `pass` | `warning` | `error` | `crash` | `crash-aborts` | `both-reported` | `no-config-support`.", "",
     "Run: `python3 run_corpus.py` (regression, green today) · `python3 run_corpus.py --target` (spec, red today).", ""]
if m.get("decisions"):
    L += ["## Decisions this corpus is built against", "",
          "| id | date | decision | source | effect on the corpus |", "|---|---|---|---|---|"]
    for d in m["decisions"]:
        L.append("| %s | %s | %s | %s | %s |" % (d["id"], d["date"], d["decision"], d["source"], d["effect"]))
    L.append("")
for g in ["base", "A", "B", "C", "D", "E", "F", "G", "H", "T"]:
    rows = [c for c in m["cases"] if c["group"] == g]
    if not rows: continue
    L += ["## " + G[g], "", "| file | attacks | rule | source | want | observed | status |", "|---|---|---|---|---|---|---|"]
    for c in rows:
        L.append("| `%s` | %s | %s | %s | %s | %s | %s |" % (
            c["file"], c["attacks"], c["rule"], c["source"], c["expect_target"], c["expect_current"], S[c["status"]]))
        if c.get("must_mention"):
            L.append("| | *target mode also requires:* %s | | | | | |" % ", ".join("«%s»" % m for m in c["must_mention"]))
    L.append("")
b = m["batch"]
L += ["## Batch case (not a single file)", "",
      "| case | files | rule | want | observed | status |", "|---|---|---|---|---|---|",
      "| `%s` | `%s` + `%s` | %s | %s | %s | %s |" % (b["id"], b["files"][0], b["files"][1], b["rule"],
                                                    b["expect_target"], b["expect_current"], S[b["status"]]), "",
      "One file with an empty step heading raises `IndexError` and kills the loop in `main`, so the healthy file after it is never linted and gets no line in the report. 05 requires a success/failure line per file on bulk import.", ""]
if m.get("open_tests"):
    L += ["## Tests that do not exist yet", "", "| id | needs | how | status |", "|---|---|---|---|"]
    for t in m["open_tests"]:
        L.append("| %s | %s | %s | %s |" % (t["id"], t["needs"], t["how"], t["status"]))
    L.append("")
lp = m.get("label_policy")
if lp:
    L += ["## Which label wins", "", lp["rule"] + ".", "", "Ask: " + lp["question"], "",
          "- " + lp["legal_and_rejected"] + ".", "- " + lp["illegal_because_a_decision_changed"] + ".",
          "- Never: " + lp["never"] + ".", "",
          "Worked example: " + ", ".join("`%s`" % x for x in lp["examples"]["stale_not_rejected"]) +
          " are threshold cases that must stay clean. Under D-01 their content stopped being legal, so they are stale, not evidence of a linter that rejects valid content.", ""]
sw = m.get("stale_watch")
if sw:
    L += ["## Stale watch", "", sw["question"], "",
          "Cases whose verdict would flip under D-01 (%d):" % len(sw["expected_pass_after_change"]), "",
          ", ".join("`%s`" % x for x in sw["expected_pass_after_change"]), "",
          "Reported under another label: " + ", ".join("`%s` (%s)" % (k, v) for k, v in sw["labelled_elsewhere"].items()), "",
          sw["note"], ""]
rt = m.get("resolved_tests")
if rt:
    L += ["## Tests that were open and now exist", "", "| id | needs | how | status |", "|---|---|---|---|"]
    for x in rt:
        L.append("| %s | %s | %s | %s |" % (x["id"], x["needs"], x["how"], x["status"]))
    L.append("")
hist = [c for c in m["cases"] if c.get("history")]
if hist:
    L += ["## Change log", "", "Every case whose content or verdicts changed after the corpus was first built. `expect_current` has never been changed.", ""]
    for c in hist:
        for h in c["history"]:
            L += ["**%s** — %s · %s" % (c["id"], h["date"], h["decision"]), "",
                  "- was: %s" % h.get("was", ""), "- now: %s" % h.get("now", h.get("change", "")),
                  "- why: %s" % h.get("why", h.get("change", "")), "- effect: %s" % h.get("effect", ""), ""]
L += ["## What each status means", "",
      "- **ok** — the linter does what the rule says.",
      "- **gap** — the rule requires a verdict, the linter is silent.",
      "- **bypass** — a check exists but malformed input defeats it.",
      "- **crash** — the script raises instead of reporting.",
      "- **false positive** — the linter rejects content the rule allows.",
      "- **undocumented** — the check works but 05's rule table does not mention it.",
      "- **config** — the case supplies a configuration; the runner applies it only in `--target` mode.",
      "- **guard** — legal under a decision and must stay clean; it exists so a later tightening cannot reject what the decision allows.",
      "- **baseline** — must stay clean.", ""]
open("manifest.md", "w", encoding="utf-8").write("\n".join(L))
print("manifest.md", len("\n".join(L)))
