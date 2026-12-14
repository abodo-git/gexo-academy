#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Corpus runner for lint_lesson_md.py.

Every case in cases/ was built by trying to break the linter, not by reading the
document. Each one declares two verdicts:

  expect_current  what the shipped linter does today
  expect_target   what references/05 says it must do

Default mode asserts expect_current, so the corpus works as a regression suite
the moment it is added to the app: it goes red if the linter starts accepting
something it used to reject, or starts rejecting something it used to accept.
--target mode asserts expect_target and prints the fix checklist.

Verdict vocabulary: pass | warning | error | crash | crash-aborts | both-reported

Usage:
  python3 run_corpus.py                       # regression mode (green today)
  python3 run_corpus.py --target              # spec mode (red today, by design)
  python3 run_corpus.py --linter ../spec/scripts/lint_lesson_md.py
  python3 run_corpus.py --status gap,bypass   # only show cases in those states
Exit code: 0 = every case matched, 1 = at least one mismatch.
"""
import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CASES = os.path.join(HERE, "cases")


def run_one(linter, path, extra=None):
    r = subprocess.run([sys.executable, linter, path] + (extra or []),
                       capture_output=True, text=True)
    out = r.stdout or ""
    crash = "Traceback" in (r.stderr or "")
    errs = out.count("[error]")
    warns = out.count("[warning]")
    if crash:
        verdict = "no-config-support" if extra else "crash"
    elif errs:
        verdict = "error"
    elif warns:
        verdict = "warning"
    else:
        verdict = "pass"
    return verdict, errs, warns, [l.strip() for l in out.splitlines()
                                  if "[error]" in l or "[warning]" in l], (r.stderr or "")


def run_batch(linter, files):
    """The bulk-import case: one crashing file, then a healthy one."""
    paths = [os.path.join(CASES, f) for f in files]
    r = subprocess.run([sys.executable, linter] + paths, capture_output=True, text=True)
    out = r.stdout or ""
    if "Traceback" in (r.stderr or ""):
        return "crash-aborts", out, r.stderr or ""
    reported = [f for f in files if f in out]
    if len(reported) == len(files):
        return "both-reported", out, ""
    return "partial-report", out, ""


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--linter", default=os.path.join(HERE, "linter", "lint_lesson_md.py"))
    ap.add_argument("--manifest", default=os.path.join(HERE, "manifest.json"))
    ap.add_argument("--target", action="store_true",
                    help="assert what 05 requires instead of what the linter does today")
    ap.add_argument("--status", default="",
                    help="comma-separated statuses to include (gap,bypass,crash,ok,...)")
    ap.add_argument("--verbose", action="store_true")
    a = ap.parse_args(argv)

    manifest = json.load(open(a.manifest, encoding="utf-8"))
    only = {s.strip() for s in a.status.split(",") if s.strip()}
    key = "expect_target" if a.target else "expect_current"

    fails, total, shown = [], 0, 0
    for c in manifest["cases"]:
        if only and c["status"] not in only:
            continue
        total += 1
        path = os.path.join(CASES, c["file"])
        extra = c.get("config", {}).get("argv", []) if a.target else []
        got, errs, warns, msgs, err = run_one(a.linter, path, extra)
        want = c[key]
        ok = got == want
        missing = []
        if a.target and c.get("must_mention"):
            blob = " ".join(msgs)
            missing = [m for m in c["must_mention"] if m not in blob]
            ok = ok and not missing
        if not ok:
            fails.append((c, want, got, msgs, err))
        if not ok or a.verbose:
            shown += 1
            print("%-4s %-34s want=%-8s got=%-8s  %s%s%s" %
                  ("ok" if ok else "FAIL", c["id"], want, got, c["attacks"],
                   "  [config applied]" if extra else "",
                   "  [missing findings]" if missing else ""))
            for m in msgs[:4]:
                print("        " + m)
            if missing:
                print("        missing findings: " + ", ".join(missing))
            if err.strip():
                print("        " + err.strip().splitlines()[-1])

    b = manifest["batch"]
    if not only or b["status"] in only:
        total += 1
        got, out, err = run_batch(a.linter, b["files"])
        want = b[key]
        ok = got == want
        if not ok:
            fails.append((b, want, got, [], err))
        if not ok or a.verbose:
            shown += 1
            print("%-4s %-34s want=%-14s got=%-14s  %s" %
                  ("ok" if ok else "FAIL", b["id"], want, got, b["attacks"]))
            if err.strip():
                print("        " + err.strip().splitlines()[-1])

    mode = "TARGET (what 05 requires)" if a.target else "CURRENT (regression)"
    print("\n%s: %d cases, %d mismatches" % (mode, total, len(fails)))
    if fails and a.target:
        from collections import Counter
        print("by status:", dict(Counter(c["status"] for c, *_ in fails)))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
