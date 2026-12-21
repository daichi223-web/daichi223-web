"""賜り物の絵：原本（assets-src/tamawari/<id>.webp・1024px）→ public/tamawari/<id>.webp（384px）。

原本は Codex の納品 PNG（codex-inbox/2026-12-21_tamawari/<id>.png）を劣化の無い webp にしたもの。
  python -X utf8 assets-src/tamawari/build.py            # 原本から public を作る
  python -X utf8 assets-src/tamawari/build.py --import DIR  # DIR の <id>.png を原本に取り込んでから作る
"""
import sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "public" / "tamawari"
SIZE = 384

def main() -> None:
    args = sys.argv[1:]
    if args[:1] == ["--import"]:
        src = Path(args[1])
        for p in sorted(src.glob("*.png")):
            im = Image.open(p).convert("RGBA")
            assert im.size == (1024, 1024), (p.name, im.size)
            im.save(HERE / f"{p.stem}.webp", "WEBP", lossless=True, method=6)
            print("import", p.stem)
    OUT.mkdir(parents=True, exist_ok=True)
    for p in sorted(HERE.glob("*.webp")):
        im = Image.open(p).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        im.save(OUT / p.name, "WEBP", quality=88, method=6)
        print("build", p.name, (OUT / p.name).stat().st_size)

if __name__ == "__main__":
    main()
