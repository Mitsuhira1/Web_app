#!/usr/bin/env python3
"""モニター(表示器)の字 "PP Screen" を作る。
もと: BIZ UDGothic(SIL OFL 1.1。https://github.com/googlefonts/morisawa-biz-ud-gothic)。
使い方: python3 tools/font/build_screen_font.py BIZUDGothic-Regular.ttf   (要 fonttools・brotli)
シミュレータの画面に出る字(js・css・html・json にある字)だけを残す。文を足して字が増えたら作り直す。
ロシア文字は全角の幅しか無いので入れない(次の書体で出る)。"""
import glob, os, subprocess, sys
R = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ch = set(map(chr, range(0x20, 0x7F)))
for p in ("*.html", "js/**/*.js", "scenarios/*.json", "*/index.html", "*/*.js"):
    for f in glob.glob(os.path.join(R, p), recursive=True):
        if os.sep + "docs" + os.sep in f or os.sep + "tools" + os.sep in f:
            continue
        ch |= set(open(f, encoding="utf-8", errors="ignore").read())
keep = sorted(ord(c) for c in ch if 0x20 <= ord(c) < 0x7F or 0x3000 <= ord(c) <= 0x9FFF or 0xFF00 <= ord(c) <= 0xFFEF)
out = os.path.join(R, "fonts", "PPScreen-Regular-v1.woff2")
subprocess.check_call([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--unicodes=" + ",".join("%X" % c for c in keep), "--flavor=woff2", "--layout-features=", "--output-file=" + out])
print(len(keep), "字", os.path.getsize(out) // 1024, "KB")
