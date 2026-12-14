#!/usr/bin/env python3
"""Lint a lesson written in LMD (Lesson Markdown).

Usage: python lint_lesson_md.py lesson.md [more.md ...]
Exit code: 0 = no errors (warnings allowed), 1 = at least one error.
Rules mirror references/05-lesson-content-system.md; keep both in sync.
"""
import re
import sys

REQUIRED_META = ["id", "title", "track", "chapter", "order", "minutes", "access", "skills", "summary"]
SECTIONS = ["اقرا", "نفذ", "اثبت", "تحقق"]  # normalized names, in order
PROOF_KINDS = {"file", "setting", "message", "recording", "classification", "screenshot", "link", "text"}
HYPE = ["مذهل", "خارق", "سر ", "حصريا", "حصريًا", "لا يصدق", "ثورة"]
WORDS_PER_MIN = 190
DIAC = re.compile(r"[\u064B-\u0652\u0670\u0640]")


def norm(s: str) -> str:
    s = DIAC.sub("", s).strip()
    return re.sub("[أإآ]", "ا", s)


def words(text: str) -> int:
    return len([w for w in re.split(r"\s+", text) if w and not w.startswith(":::")])


def lint(path: str):
    issues = []

    def add(level, line, msg):
        issues.append((level, line, msg))

    raw = open(path, encoding="utf-8").read()
    lines = raw.splitlines()

    # frontmatter
    meta = {}
    body_start = 0
    if lines and lines[0].strip() == "---":
        for i in range(1, len(lines)):
            if lines[i].strip() == "---":
                body_start = i + 1
                break
            m = re.match(r"^([A-Za-z_]+):\s*(.*)$", lines[i])
            if m:
                meta[m.group(1)] = m.group(2).split("#")[0].strip()
        else:
            add("error", 1, "frontmatter غير مغلق")
    else:
        add("error", 1, "الملف لا يبدأ بـ frontmatter (---)")
    for k in REQUIRED_META:
        if not meta.get(k):
            add("error", 1, f"الحقل المطلوب مفقود في frontmatter: {k}")
    if meta.get("access") and meta["access"] not in ("free", "paid"):
        add("error", 1, "access يجب أن يكون free أو paid")
    if meta.get("summary") and len(meta["summary"]) > 300:
        add("error", 1, "summary أطول من 300 حرف")

    # sections
    sec_idx = {}
    for i, ln in enumerate(lines[body_start:], start=body_start):
        m = re.match(r"^##\s+(.+)$", ln)
        if m:
            sec_idx.setdefault(norm(m.group(1)), i)
    for name in SECTIONS:
        if name not in sec_idx:
            add("error", 1, f"قسم مفقود: «{name}»")
    if all(n in sec_idx for n in SECTIONS):
        order = [sec_idx[n] for n in SECTIONS]
        if order != sorted(order):
            add("error", order[0] + 1, "ترتيب الأقسام يجب أن يكون: اقرأ، نفّذ، أثبت، تحقّق")
    if len(sec_idx) < 4:
        return issues

    def section(name):
        start = sec_idx[name] + 1
        later = [v for v in sec_idx.values() if v > sec_idx[name]]
        end = min(later) if later else len(lines)
        return start, lines[start:end]

    # read
    r_start, r_lines = section("اقرا")
    r_text = "\n".join(r_lines)
    total = words(r_text)
    if total > WORDS_PER_MIN * 8:
        add("error", r_start, f"القراءة {total} كلمة (> {WORDS_PER_MIN * 8}، أي أكثر من 8 دقائق)")
    elif total > 1200:
        add("warning", r_start, f"القراءة {total} كلمة؛ يُفضَّل ألا تتجاوز 1200")
    now_at = next((i for i, l in enumerate(r_lines) if l.startswith(":::now")), None)
    if now_at is None:
        add("error", r_start, "كتلة :::now («افعل الآن») مفقودة في قسم اقرأ")
    else:
        before = words("\n".join(r_lines[:now_at]))
        if before > 200:
            add("warning", r_start + now_at + 1, f"كتلة now تأتي بعد {before} كلمة؛ الأفضل ضمن أول 200")
    for i, l in enumerate(r_lines):
        m = re.search(r"!\[(.*?)\]\(", l)
        if m and not m.group(1).strip():
            add("error", r_start + i + 1, "صورة بلا نص بديل (alt)")

    # steps
    s_start, s_lines = section("نفذ")
    steps = [(i, l[4:].strip()) for i, l in enumerate(s_lines) if l.startswith("### ")]
    if not 1 <= len(steps) <= 4:
        add("error", s_start, f"عدد الخطوات {len(steps)}؛ المطلوب من 1 إلى 4")
    for i, t in steps:
        if len(t) > 80:
            add("error", s_start + i + 1, "عنوان الخطوة أطول من 80 حرفًا")
        if norm(t.split()[0]).startswith("ال"):
            add("warning", s_start + i + 1, "عنوان الخطوة يبدو اسمًا؛ ابدأ بفعل أمر")

    # proof
    p_start, p_lines = section("اثبت")
    proofs = [(i, l) for i, l in enumerate(p_lines) if l.startswith(":::proof")]
    if len(proofs) != 1:
        add("error", p_start, f"المطلوب إثبات واحد بالضبط، وُجد {len(proofs)}")
    else:
        i, l = proofs[0]
        m = re.search(r"kind=(\w+)", l)
        if not m or m.group(1) not in PROOF_KINDS:
            add("error", p_start + i + 1, "kind غير صالح أو مفقود في :::proof")
        if not any(x.startswith("- [ ]") for x in p_lines):
            add("error", p_start + i + 1, "قائمة معايير الإثبات (- [ ]) مفقودة")

    # check
    c_start, c_lines = section("تحقق")
    crit = [(i, l[2:].strip()) for i, l in enumerate(c_lines) if l.startswith("- ")]
    if len(crit) != 3:
        add("error", c_start, f"المعايير {len(crit)}؛ المطلوب ثلاثة بالضبط")
    for i, t in crit:
        if not norm(t).startswith(norm("أنجزتها إذا")):
            add("error", c_start + i + 1, "المعيار يجب أن يبدأ بـ «أنجزتها إذا»")
        if len(t) > 160:
            add("error", c_start + i + 1, "المعيار أطول من 160 حرفًا")

    # global
    for i, l in enumerate(lines):
        if re.search(r"(utm_|fbclid)", l):
            add("error", i + 1, "رابط تتبّع (utm_/fbclid) غير مسموح")
        for h in HYPE:
            if h in l:
                add("warning", i + 1, f"مفردة تهويل/مديح: «{h.strip()}»")
    return issues


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    failed = False
    for p in argv:
        issues = lint(p)
        errs = [x for x in issues if x[0] == "error"]
        print(f"\n{p}: {len(errs)} أخطاء، {len(issues) - len(errs)} تحذيرات")
        for level, line, msg in sorted(issues, key=lambda x: x[1]):
            print(f"  [{level}] السطر {line}: {msg}")
        failed = failed or bool(errs)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
