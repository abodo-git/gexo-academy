# -*- coding: utf-8 -*-
import json, os, subprocess, sys

LINT = "/downloads/spec/scripts/lint_lesson_md.py"
CASES = "/downloads/lint-corpus/cases"

# id: (group, attacks, rule, source, expect_current, expect_target, status)
M = {
"00-baseline": ("base","the clean baseline","none - must stay clean","-","pass","pass","baseline"),
"A1-summary-301": ("A","summary of 301 chars","summary exists and <=300 chars","05 rule 1","error","error","ok"),
"A2-summary-300": ("A","summary of exactly 300 chars","boundary: 300 is legal","05 rule 1","pass","pass","ok"),
"A3-now-missing": ("A","no :::now block in read","now block required in read","05 rule 2","error","error","ok"),
"A4-now-late": ("A",":::now after 250 words","now within first ~200 words","05 rule 2","warning","warning","ok"),
"A5-read-1300": ("A","read section 1303 words","read >1200 words warns","05 rule 3","warning","warning","ok"),
"A6-read-1600": ("A","read section 1603 words","read >8 min errors","05 rule 3","error","error","ok"),
"A7-five-steps": ("A","five steps","1-4 steps","05 rule 4","error","error","ok"),
"A8-step-title-90": ("A","step title 90 chars","step title <=80 chars","05 rule 4","error","error","ok"),
"A9-no-proof": ("A","no proof block","exactly one proof","05 rule 5","error","error","ok"),
"A10-two-proofs": ("A","a second '## أثبت' section","duplicate section must not be silently merged","05 rule 5","error","error","ok"),
"A11-proof-kind-bogus": ("A","kind=pdf","kind from the enum","05 rule 5","error","error","ok"),
"A12-img-no-alt-read": ("A","image without alt in read","alt non-empty","05 rule 7","error","error","ok"),
"A13-utm": ("A","utm_source link","no tracking links","05 rule 8","error","error","ok"),
"A14-hype": ("A","word مذهل","hype vocabulary warns","05 rule 9","warning","warning","ok"),
"A15-crit-wrong-prefix": ("A","criterion without أنجزتها إذا","prefix required","05 rule 6","error","error","ok"),
"A16-crit-count-4": ("A","four criteria","exactly three","05 rule 6","error","error","ok"),
"A17-crit-170": ("A","criterion 170 chars","criterion <=160 chars","05 rule 6","error","error","ok"),
"A18-embed-evil-domain": ("A","embed-sim from evil.example","domain allowlist enforced","05 rule 8","pass","error","gap"),
"A19-video-no-captions": ("A","video with no captions","video needs captions or text alternative","05 rule 7","pass","error","gap"),
"B1-step-title-noun": ("B","step title starts with a noun","step title starts with an imperative","05 rule 4","pass","warning","gap"),
"B2-step-title-past-verb": ("B","step title starts with a past-tense verb","step title starts with an imperative","05 rule 4","pass","warning","gap"),
"B3-proof-empty-prompt": ("B","proof with no prompt text","proof = kind + text + checklist","05 rule 5","pass","error","gap"),
"B4-proof-review-bogus": ("B","review=مراجع","review from the enum","05 rule 5","pass","error","gap"),
"B5-img-no-alt-do": ("B","image without alt in do","alt non-empty anywhere","05 rule 7","pass","error","gap"),
"B6-img-no-alt-prove": ("B","image without alt in prove","alt non-empty anywhere","05 rule 7","pass","error","gap"),
"B7-hype-secret": ("B","word السر","hype vocabulary warns","05 rule 9","warning","warning","ok"),
"B8-hype-config": ("B","wording outside the hardcoded list","hype list is configurable","05 rule 9","pass","warning","gap"),
"C1-proof-kind-suffix": ("C","kind=screenshot-bogus","kind matched exactly","05 rule 5","pass","error","bypass"),
"C2-now-prefix": ("C",":::nowhere instead of :::now","now block detected exactly","05 rule 2","pass","error","bypass"),
"C3-now-empty": ("C",":::now with no content","now must contain a block","05 rule 2","pass","error","bypass"),
"C4-proof-prefix": ("C",":::proofread instead of :::proof","proof detected exactly","05 rule 5","pass","error","bypass"),
"C5-unknown-block": ("C",":::evil-widget","only registered blocks allowed","05 block registry","pass","error","bypass"),
"C6-checklist-over-6": ("C","nine proof criteria","checklist <=6 items","05 rule 5","pass","error","gap"),
"C7-checklist-item-200": ("C","one 200-char criterion","checklist item <=140 chars","05 rule 5","pass","error","gap"),
"C8-missing-section-suppresses-global": ("C","no تحقق section plus utm link plus hype word","global checks run before any early return","05 rules 8-9","error","error","gap"),
"C9-html-img-no-alt": ("C","<img> tag without alt","alt non-empty","05 rule 7","pass","error","gap"),
"D1-access-bogus": ("D","access=premium","access enum","not in 05 table","error","error","doc"),
"D2-missing-field": ("D","frontmatter missing order","required frontmatter fields","not in 05 table","error","error","doc"),
"D3-sections-out-of-order": ("D","do before read","section order","not in 05 table","error","error","doc"),
"D4-missing-section": ("D","no تحقق section","all four sections present","not in 05 table","error","error","doc"),
"D5-no-frontmatter": ("D","no frontmatter","frontmatter required and closed","not in 05 table","error","error","doc"),
"E1-empty-step-title": ("E","step heading with no text","must report an error","-","crash","error","crash"),
"E2-types-not-validated": ("E","minutes: ست and skills as a bare value","frontmatter types validated","-","pass","error","gap"),
"F1-two-proofs-same-section": ("F","two proofs in one أثبت section","exactly one proof","05 rule 5","error","error","ok"),
"F2-empty-step-title": ("F","step heading with no text (isolated)","must report an error","-","crash","error","crash"),
"F3-step-title-with-al": ("F","step title starts with ال","imperative heuristic can fire","05 rule 4","warning","warning","ok"),
"F4-checklist-before-directive": ("F","proof criterion placed before the directive","criteria belong to the proof","05 rule 5","pass","error","bypass"),
"F5-proof-minimal": ("F","proof with kind only","proof = kind + text + checklist + review","05 rule 5","pass","error","gap"),
"F6-summary-arabic-300": ("F","300 Arabic chars in summary","boundary: 300 is legal","05 rule 1","pass","pass","ok"),
"F7-read-only-now": ("F","read section containing only :::now","read.blocks min(1)","05 schema","pass","error","gap"),
"F8a-crash": ("F","crash case used in the batch test","-","-","crash","error","crash"),
"F8b-good": ("F","healthy file used in the batch test","-","-","pass","pass","baseline"),
"F9-checkbox-x": ("F","all proof criteria written as - [x]","proof checklist must be - [ ]","05 rule 5","error","error","ok"),
"G1-hype-end-of-line": ("G","hype word at end of line","hype matched on word boundaries","05 rule 9","pass","warning","bypass"),
"G2-hype-false-positive": ("G","the innocent word تكسر","must not warn","05 rule 9","warning","pass","false-positive"),
}

def observe(path):
    r = subprocess.run([sys.executable, LINT, path], capture_output=True, text=True)
    out = (r.stdout or "")
    msgs = [l.strip() for l in out.splitlines() if "[error]" in l or "[warning]" in l]
    errs = out.count("[error]"); warns = out.count("[warning]")
    crash = r.returncode not in (0, 1) or "Traceback" in (r.stderr or "")
    return {"exit_code": r.returncode, "errors": errs, "warnings": warns,
            "crashed": crash,
            "exception": (r.stderr.strip().splitlines() or [""])[-1] if crash else None,
            "messages": msgs}

cases = []
for name, (g, attacks, rule, source, cur, tgt, status) in M.items():
    f = name + ".md"
    p = os.path.join(CASES, f)
    if not os.path.exists(p):
        print("MISSING", f); continue
    cases.append({"id": name, "file": f, "group": g, "attacks": attacks, "rule": rule,
                  "source": source, "expect_current": cur, "expect_target": tgt,
                  "status": status, "observed": observe(p)})

batch = {"id": "BATCH-crash-aborts-run", "group": "F", "files": ["F8a-crash.md", "F8b-good.md"],
         "attacks": "a crashing file followed by a healthy one",
         "rule": "every file gets its own success/failure line (05: bulk import report)",
         "source": "05 import path", "expect_current": "crash-aborts", "expect_target": "both-reported",
         "status": "crash", "observed": None}

json.dump({"linter": "scripts/lint_lesson_md.py", "count": len(cases)+1,
           "cases": cases, "batch": batch}, open("manifest.json","w",encoding="utf-8"),
          ensure_ascii=False, indent=1)
from collections import Counter
print("cases:", len(cases)+1)
print(Counter(c["status"] for c in cases))
print("mismatch current vs observed:", [c["id"] for c in cases if c["expect_current"] not in
      ("pass" if not c["observed"]["errors"] and not c["observed"]["warnings"] and not c["observed"]["crashed"] else
       "warning" if not c["observed"]["errors"] and c["observed"]["warnings"] and not c["observed"]["crashed"] else
       "error" if c["observed"]["errors"] and not c["observed"]["crashed"] else "crash")])
