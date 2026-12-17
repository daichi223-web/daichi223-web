"""先生の絵「みやび」（ファイル名は <id>-anime）の原本から、200px 正方形のアイコン用の絵を切り出す。

アプリは先生の絵を丸く切って出す（FaceAvatar。36〜40px）。丸の中で顔が真ん中に来て、顔が丸の6割ほどを占めるように、
原本ごとに測った顔の位置（FACES）を中心に正方形を切る。

FACES の値は、原本を幅 400px に縮めて 10% 刻みの格子を引いた図で目で測ったもの（2026-11-13）。
  cx, cy = 顔の中心（目と鼻のあいだ）の位置。原本の幅に対する比（cy も幅に対する比）。
  side   = 切り出す正方形の一辺。原本の幅に対する比。
新しい絵を足したら、同じやり方で測って FACES に1行足す（測っていない絵は切り出さず、止めて知らせる）。

  python -I crop_anime.py <原本のフォルダ> <出力先>
  原本のフォルダには <id>-anime-full.png か <id>.png を置く。出力は <id>-anime.webp（アプリ用）と <id>-anime.png（下見）と _sheet.png（丸く切った一覧）。
"""
import os
import sys

from PIL import Image, ImageDraw

FACES = {
    #            cx      cy      side
    'sei':       (0.565, 0.255, 0.42),
    'murasaki':  (0.555, 0.230, 0.42),
    'komachi':   (0.540, 0.255, 0.42),
    'izumi':     (0.490, 0.245, 0.42),
    'koshikibu': (0.535, 0.245, 0.42),
    'ukyo':      (0.560, 0.265, 0.42),
    # 男性4人（Codex の依頼2、2026-11-13）。烏帽子が高いぶん顔が下にあり、顔も小さめなので一辺を詰める（烏帽子の上は切れる）
    # 道真・貫之：2026-11-13 夜にイケオジへ描き直し（Codex の依頼5。前の絵は codex-inbox の 2026-11-13_men に控え）
    'michizane': (0.506, 0.344, 0.36),
    'tsurayuki': (0.494, 0.356, 0.37),
    'teika':     (0.520, 0.438, 0.36),
    # 業平：2026-11-13 ユーザー指示で、貫之として届いた絵（浅葱の衣・冊子）を業平に回した。元の業平の絵は codex-inbox に控え
    'narihira':  (0.520, 0.444, 0.38),
    # かぐや姫（教材の先生。Codex の依頼7、2026-11-17）
    'kaguya':    (0.595, 0.262, 0.40),
    # 教材の先生13人（Codex の依頼11・12、2026-11-18）。原本を幅 300px に縮めた格子で測り、丸く切った一覧で見て横の位置を直した
    'nukata':          (0.54, 0.27, 0.40),
    'yotsugi':         (0.52, 0.30, 0.40),
    'kazan':           (0.50, 0.35, 0.38),
    'yoshihide':       (0.51, 0.26, 0.40),
    'kenko':           (0.49, 0.27, 0.40),
    'takasuenomusume': (0.48, 0.29, 0.40),
    'taketorinookina': (0.47, 0.27, 0.40),
    'mikado':          (0.55, 0.30, 0.38),
    'ishitsukuri':     (0.51, 0.34, 0.38),
    # 庫持の皇子だけ原本が縦長（1070×1470）で、冠の先が上端に接している
    'kuramochi':       (0.49, 0.37, 0.38),
    'abenomiushi':     (0.50, 0.30, 0.38),
    'otomonomiyuki':   (0.49, 0.28, 0.38),
    'isonokami':       (0.51, 0.41, 0.36),
    # 源氏の8人（Codex の依頼13、2026-11-18）と新しい先生5人（依頼16、2026-11-20）。
    # 格子で測ったあと、丸く切った一覧を既存の murasaki・kaguya と並べて、顔の位置と大きさをそろえた（2026-11-20）
    'kiritsubo':       (0.57, 0.27, 0.40),
    'murasakinoue':    (0.56, 0.27, 0.40),
    'onnasannomiya':   (0.56, 0.27, 0.40),
    'hikaru':          (0.50, 0.33, 0.38),
    'akashi':          (0.56, 0.26, 0.40),
    'aoi':             (0.55, 0.28, 0.40),
    'kaoru':           (0.52, 0.41, 0.38),
    'oigimi':          (0.55, 0.27, 0.40),
    'wakamurasaki':    (0.44, 0.37, 0.42),
    'nakanokimi':      (0.56, 0.32, 0.40),
    'kinto':           (0.50, 0.38, 0.38),
    'yukinari':        (0.53, 0.35, 0.40),  # 依頼17で描き直した絵（2026-11-21）。前の絵は codex-inbox の 2026-11-19_new5 に控え
    'norinaga':        (0.52, 0.32, 0.38),
    # 「木曾の最期」の3人（Codex の依頼18、2026-12-16）
    'yoshinaka':       (0.545, 0.34, 0.42),
    'kanehira':        (0.545, 0.32, 0.38),
    'tomoe':           (0.535, 0.275, 0.40),
}

SIZE = 200


def find_src(src_dir, tid):
    for name in (f'{tid}-anime-full.png', f'{tid}.png'):
        p = os.path.join(src_dir, name)
        if os.path.exists(p):
            return p
    return None


def crop(path, face):
    im = Image.open(path).convert('RGBA')
    W, H = im.size
    cx, cy, side = face
    s = round(W * side)
    left = round(W * cx - s / 2)
    top = round(W * cy - s / 2)
    # はみ出す分は透明で埋める（顔を真ん中に保つため、端に寄せて詰めない）
    canvas = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    canvas.alpha_composite(im.crop((max(0, left), max(0, top), min(W, left + s), min(H, top + s))),
                           (max(0, -left), max(0, -top)))
    return canvas.resize((SIZE, SIZE), Image.LANCZOS), (left, top, s)


def main(src_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    done = []
    for tid, face in FACES.items():
        p = find_src(src_dir, tid)
        if not p:
            continue
        sq, box = crop(p, face)
        sq.save(os.path.join(out_dir, f'{tid}-anime.webp'), 'WEBP', quality=88, method=6)
        sq.save(os.path.join(out_dir, f'{tid}-anime.png'))
        done.append((tid, sq))
        print(tid, 'box', box)
    # 原本らしいファイル（<id>-anime-full.png）で FACES に無いもの
    unknown = [f for f in os.listdir(src_dir) if f.endswith('-anime-full.png') and f[:-len('-anime-full.png')] not in FACES]
    if unknown:
        print('FACES に無い絵（測ってから足す）:', unknown)
    # 丸く切った一覧（72px と 40px）
    sheet = Image.new('RGB', (max(1, len(done)) * 90, 180), (245, 240, 230))
    for i, (tid, sq) in enumerate(done):
        for j, size in enumerate((72, 40)):
            a = sq.resize((size, size), Image.LANCZOS)
            m = Image.new('L', (size, size), 0)
            ImageDraw.Draw(m).ellipse((0, 0, size - 1, size - 1), fill=255)
            bg = Image.new('RGBA', (size, size), (245, 240, 230, 255))
            bg.alpha_composite(a)
            sheet.paste(bg, (i * 90 + 9 + (72 - size) // 2, 10 + j * 90), m)
    sheet.save(os.path.join(out_dir, '_sheet.png'))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
