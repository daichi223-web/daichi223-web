"""襲の衣箱の絵：原本（assets-src/kasane/<名>.webp・1024px）→ public/kasane/<名>.webp（SIZE px）。

Codex の依頼23（2026-12-23）の納品。色の無い（白〜灰の濃淡だけの）絵で、アプリが色を乗算で付けて重ねる。
  kasane-1〜kasane-6 … 折りたたんだ襲を衣1枚ごとに分けた絵（1＝いちばん外の衣、6＝単）。同じ原点で 6→1 の順に重ねると1つの絵になる
  kinu              … 絹1疋（巻いた反物）
  python -X utf8 assets-src/kasane/build.py               # 原本から public を作る
  python -X utf8 assets-src/kasane/build.py --import DIR  # DIR の上の名前の PNG を原本に取り込んでから作る
"""
import sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "public" / "kasane"
NAMES = [f"kasane-{i}" for i in range(1, 7)] + ["kinu"]
SIZE = 320


def main() -> None:
    args = sys.argv[1:]
    if args[:1] == ["--import"]:
        src = Path(args[1])
        for n in NAMES:
            im = Image.open(src / f"{n}.png").convert("RGBA")
            assert im.size == (1024, 1024), (n, im.size)
            im.save(HERE / f"{n}.webp", "WEBP", lossless=True, method=6)
            print("import", n)
    OUT.mkdir(parents=True, exist_ok=True)
    for n in NAMES:
        im = Image.open(HERE / f"{n}.webp").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        im.save(OUT / f"{n}.webp", "WEBP", quality=90, method=6)
        print("build", n, (OUT / f"{n}.webp").stat().st_size)


if __name__ == "__main__":
    main()
