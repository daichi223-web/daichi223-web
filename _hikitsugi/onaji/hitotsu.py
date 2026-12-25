# 場面を1つだけ流して、つまずいた所を見る：python -X utf8 hitotsu.py <ビルド> <場面> [控えの名前]
import sys, time, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bamen, kiban
from playwright.sync_api import sync_playwright
if __name__ == '__main__':
    dist, n = sys.argv[1:3]; out = kiban.OUT / 'onaji' / (sys.argv[3] if len(sys.argv) > 3 else 'shiken') / n
    base = kiban.serve(dist, 5399); fn, o = bamen.scenes()[n]; t = time.time()
    with sync_playwright() as p:
        br = kiban.launch(p)
        S = kiban.Scene(br, base, out, store=o['store'], db=bamen.DB[o['db']](), api=o.get('api'))
        try: fn(S)
        except Exception as e: print('止まった所:', type(e).__name__, str(e)[:400])
        print(f'{time.time() - t:.1f}秒 画面{len(S.texts)} 通信{len(S.net)} 例外{S.errors[:3]} 終わらない通信{S.stuck[:8]}')
        for x in S.texts: print(' ', x['step'], x['url'], repr(x['text'][:90]))
        S.close(); br.close()
