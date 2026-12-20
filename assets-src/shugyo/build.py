"""修行の道の絵：原本（このフォルダ）→ public/shugyo/*.webp

  python -X utf8 assets-src/shugyo/build.py          作り直す（足りない原本は名前を出して終了コード1）
原本の名前 = so-1〜5（僧の肖像・正方形）、gyo-ango/ryugi/dokkyo/shakyo（16:9）、yama-hiru/yama-yoru（4:5）。png・jpg・webp のどれでもよい。
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parents[1] / "public" / "shugyo"
# 名前 → (最大の幅, 高さ)。画面の大きさの2〜3倍。原本が小さいときは拡大しない
SIZES = {**{f"so-{i}": (336, 336) for i in range(1, 6)},
         **{f"gyo-{k}": (480, 270) for k in ("ango", "ryugi", "dokkyo", "shakyo")},
         "yama-hiru": (960, 1200), "yama-yoru": (960, 1200)}

OUT.mkdir(parents=True, exist_ok=True)
missing = []
for name, (w, h) in SIZES.items():
    src = next((p for e in ("png", "jpg", "jpeg", "webp") if (p := HERE / f"{name}.{e}").exists()), None)
    if not src:
        missing.append(name)
        continue
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    scale = min(1, max(im.width / w, im.height / h), im.width / w, im.height / h)
    im = ImageOps.fit(im, (round(w * scale), round(h * scale)), Image.LANCZOS)
    im.save(OUT / f"{name}.webp", quality=84, method=6)
    print(name, im.size, (OUT / f"{name}.webp").stat().st_size)
if missing:
    print("原本が無い:", ", ".join(missing))
    sys.exit(1)
