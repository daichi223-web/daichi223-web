"""宮仕えの道（女性版）の肖像（24枚×4画風）を、もとの絵から配信用の絵まで1度に作る。

  もとの絵   : このリポジトリの隣の _work/kobun-josei-shusse/portraits/（リポジトリには入れない。置き場所は環境変数 JOSEI_PORTRAITS でも渡せる）
               ゆるり＝stage-01〜21.jpg・koui.jpg・nyogo.jpg・chugu.jpg、ほかの画風＝tones/<画風>/ に同じ名前の .png（pop・sharp・miyabi）
  1. 原画     : assets-src/portraits/josei-<画風>-stage-NN.webp・josei-<画風>-koui.webp など
  2. 縮小版   : public/portraits/…-w1200.webp・-w480.webp（scripts/build-portraits.py）
  3. 丸い顔   : public/portraits/face/josei-NN.webp（ゆるり）・josei-<画風>-NN.webp（scripts/build-portrait-faces.py。顔の位置は src/lib/portraitFaces.ts の JOSEI_PORTRAIT_FACES）

  python -X utf8 scripts/build-josei-portraits.py                       まだ無いものだけ作る
  python -X utf8 scripts/build-josei-portraits.py 10 pop:18 miyabi:koui  もとの絵を差し替えた分を作り直す（画風なしは ゆるり。顔の位置が変わったら、先に表を直す）

作り直すのは josei- で始まるファイルだけ。殿上の道の絵には触らない。
"""
import os
import subprocess
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JPG_DIR = os.environ.get("JOSEI_PORTRAITS") or os.path.join(ROOT, "..", "_work", "kobun-josei-shusse", "portraits")
SRC_DIR = os.path.join(ROOT, "assets-src", "portraits")
OUT_DIR = os.path.join(ROOT, "public", "portraits")
QUALITY = 85
KEYS = [f"{n:02d}" for n in range(1, 22)] + ["koui", "nyogo", "chugu"]
TONES = ["yuru", "pop", "sharp", "miyabi"]


def stem(key):
    return f"stage-{key}" if key.isdigit() else key


def parse(arg):
    tone, _, key = arg.rpartition(":")
    return tone or "yuru", key.zfill(2) if key.isdigit() else key


def main():
    redo = [parse(a) for a in sys.argv[1:]]
    unknown = [r for r in redo if r[0] not in TONES or r[1] not in KEYS]
    if unknown:
        sys.exit(f"知らない名前：{unknown}（画風は {TONES}、名前は {KEYS}）")
    made = 0
    for tone in TONES:
        for key in KEYS:
            name = f"josei-{tone}-{stem(key)}"
            src = os.path.join(SRC_DIR, f"{name}.webp")
            if os.path.exists(src) and (tone, key) not in redo:
                continue
            original = f"{stem(key)}.jpg" if tone == "yuru" else os.path.join("tones", tone, f"{stem(key)}.png")
            with Image.open(os.path.join(JPG_DIR, original)) as im:
                assert im.width * 3 == im.height * 4, (tone, key, im.size)  # 顔の表は 4:3 が前提
                im = im.convert("RGB")
                if im.width > 1456:  # ゆるりの原画と同じ大きさにそろえる
                    im = im.resize((1456, 1092), Image.LANCZOS)
                im.save(src, "WEBP", quality=QUALITY, method=6)
            for w in (1200, 480):  # build-portraits.py は既にある縮小版を飛ばすので、古い版を先に消す
                old = os.path.join(OUT_DIR, f"{name}-w{w}.webp")
                if os.path.exists(old):
                    os.remove(old)
            made += 1
            print(f"原画 {name}.webp  {os.path.getsize(src)//1024}KB")
    print(f"原画を {made} 枚作った")
    run = lambda *a: subprocess.run([sys.executable, "-X", "utf8", *a], cwd=ROOT, check=True)
    run("scripts/build-portraits.py")
    run("scripts/build-portrait-faces.py", *[f"--redo=josei-{'' if t == 'yuru' else t + '-'}{k}" for t, k in redo])


if __name__ == "__main__":
    main()
