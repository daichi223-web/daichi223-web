"""読解の庭の見出しの後ろに敷く帯（Codex の依頼C、2026-12-16）をアプリ用の WebP にする。

  python -I make_banner.py [原本の banner.png]
  原本は 1600×400。1200×300 に縮めて public/garden/banner.webp に書く。薄さと下のぼかしは GardenPage の CSS で付ける。
"""
import os
import sys

from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'E:/A2A/_work/kobun-garden/codex-inbox/2026-12-16_garden/banner.png'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'garden', 'banner.webp')

im = Image.open(SRC).convert('RGB')
assert im.size == (1600, 400), im.size
im.resize((1200, 300), Image.LANCZOS).save(OUT, 'WEBP', quality=80, method=6)
print(round(os.path.getsize(OUT) / 1024), 'KB')
