# How the font files in `src/fonts` were made smaller

Five files carried 262KB of the page: Amiri at two weights for headings, IBM Plex Sans Arabic at three for body text.
They are now 229KB, and the pages they render are **pixel-identical** - checked by screenshotting the home page and a
lesson page at 390x844 before and after and comparing them with ImageMagick: 0 pixels different on both.

The cut is the Arabic Presentation Forms block (`U+FB50`-`U+FEFF`). Those codepoints are aliases for shapes the
shaping engine builds from the base letters; a browser never asks for them. Everything the original font could render
is still there - 180 codepoints in each Amiri file, 345 in each Plex file, exactly the set the originals carried minus
the presentation forms.

```bash
cd src/fonts
python3 - <<'PY'
import subprocess, glob, os
from fontTools.ttLib import TTFont
for path in sorted(glob.glob('*.woff2')):
    if '-subset' in path: continue
    codes = sorted(set(TTFont(path).getBestCmap()) - set(range(0xFB50, 0xFF00)))
    unicodes = ','.join(f"{c:04X}" for c in codes)
    subprocess.run(['pyftsubset', path, f"--output-file={path.replace('.woff2','-subset.woff2')}",
                    f'--unicodes={unicodes}', '--layout-features=*', '--flavor=woff2'], check=True)
PY
```

Needs `fonttools` and `brotli` (`pip install brotli`).

**Why not a corpus subset.** Cutting the files down to the characters in today's messages and lessons would take
another 25KB and would be wrong: a lesson the owner writes tomorrow, or a learner's question, would fall back to a
system font mid-sentence - a broken word that no byte count shows. The Arabic block stays whole for that reason.

**Why `--layout-features=*`.** Arabic is shaped by the layout engine: the initial, medial, final and ligature features
are what turn letters into a word. Dropping them saves a few kilobytes and breaks every sentence in a way that looks
like a font never loaded. If this recipe is ever changed, screenshot a real page and compare it before believing the
smaller number.

**What is left.** Amiri is 125KB of the 229KB and it is a calligraphic face used only for headings; the body face is
104KB across three weights. Dropping a weight or a family is a design decision, not a subsetting one, and it is worth
asking before doing.
