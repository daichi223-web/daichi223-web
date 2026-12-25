# 2つのビルドで同じ場面を流し、画面・文字・通信・端末の保存が同じかを比べる
#   python -X utf8 onaji.py toru <ビルドのフォルダー> <控えの名前> [--only 文字] [--jobs 3]
#   python -X utf8 onaji.py kuraberu <控えA> <控えB> --mata <Aと同じ版をもう1回撮った控え>
# 控えは $KURABE_OUT（無ければ ~/kurabe）の onaji/<名前>/<場面>/ に入る。
# 画面の部品を読み込めずにアプリが読み直した場面と、時計を止められなかった場面は、版の違いではないので、2回まで撮り直す。撮り直した数は必ず出す。
import argparse, json, multiprocessing as mp, re, sys, time, traceback
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bamen, kiban
OUT = kiban.OUT / 'onaji'

def worker(args):
    base, name, names = args
    from playwright.sync_api import sync_playwright
    all_ = bamen.scenes(); res = []
    with sync_playwright() as p:
        br = kiban.launch(p)
        for n in names:
            fn, o = all_[n]; t = time.time()
            for again in range(3):
                S = None; err = None
                for c in br.contexts: c.close()
                try:
                    S = kiban.Scene(br, base, OUT / name / n, store=o['store'], db=bamen.DB[o['db']](), api=o.get('api'), anon=o.get('anon', False))
                    fn(S)
                except Exception as e: err = ''.join(traceback.format_exception_only(type(e), e)).strip().split('\n')[0][:300]
                try:
                    if S: S.close(err)
                except Exception as e: err = (err or '') + ' / 控え: ' + str(e).split('\n')[0][:160]
                if S is None and err and 'Cannot fast-forward' in err: continue   # 重いとき、時計を止める前に時間が進むことがある
                if not (S and S.reloaded): break
            down = bool(S and S.reloaded); stuck = len(S.stuck) if S else 0
            res.append((n, round(time.time() - t, 1), len(S.texts) if S else 0, len(S.net) if S else 0, len(S.errors) if S else 0, err, again, down, stuck))
            print(f'{n:44} {res[-1][1]:5.1f}秒 画面{res[-1][2]:3} 通信{res[-1][3]:3} 例外{res[-1][4]} 待ちきれない通信{stuck} {f"撮り直し{again}回 " if again else ""}{"部品を読み込めないまま " if down else ""}{err or ""}', flush=True)
        br.close()
    return res

def toru(a):
    base = kiban.serve(a.dist, a.port); names = [n for n in bamen.scenes() if not a.only or any(x in n for x in a.only.split(','))]
    (OUT / a.name).mkdir(parents=True, exist_ok=True); t = time.time()
    jobs = [(base, a.name, names[i::a.jobs]) for i in range(a.jobs)]
    with mp.get_context('spawn').Pool(a.jobs) as pool: res = [x for r in pool.map(worker, jobs) for x in r]
    ng = [r[0] for r in res if r[5]]; again = [r[0] for r in res if r[6]]; down = [r[0] for r in res if r[7]]; stuck = [r[0] for r in res if r[8]]
    print(f'場面 {len(res)}、画面 {sum(r[2] for r in res)}、{time.time() - t:.0f}秒、途中で止まった場面 {len(ng)} {ng}')
    print(f'撮り直した場面 {len(again)} {again}、部品を読み込めないまま終わった場面 {len(down)} {down}、待ちきれない通信のあった場面 {len(stuck)} {stuck}')

def pix(a, b):
    import numpy as np
    from PIL import Image
    x, y = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if x.size != y.size: return -1
    e = np.abs(np.asarray(x).astype(int) - np.asarray(y).astype(int)).max(axis=2); n = int((e > 2).sum())
    # 描き方のぶれ（顔の絵の縁など）は、狭くて弱い。広い（200画素以上）か、強い（40段階を超える所が5画素以上）ときだけ違いとする
    return n if n >= 200 or int((e > 40).sum()) >= 5 else 0

def nets(v):
    """読むだけの通信は中身の順に並べ、書き込みは行き先ごとに、出た順のまま並べる"""
    J = lambda r: json.dumps(r, ensure_ascii=False, sort_keys=True)
    yomu = sorted((r for r in v if r['method'] in ('GET', 'HEAD', 'OPTIONS')), key=J)
    kaku = sorted((r for r in v if r['method'] not in ('GET', 'HEAD', 'OPTIONS')), key=lambda r: (r['path'], r['method'], J(r['query'])))
    iso = lambda t: re.sub(r'(T\d\d:\d\d:\d)\d(\.\d+)?', r'\g<1>0', t)
    return [json.loads(toki(iso(J(r)))) for r in kaku + yomu]

def toki(v):
    """端末の保存に入る時刻（ミリ秒）は、10秒きざみにそろえる（通信が終わる早さで 0.1 秒ずれる）"""
    return re.sub(r'\b17\d{7}\d{4}\b', lambda m: m[0][:9] + '0000', v) if isinstance(v, str) else v

def kuraberu(a):
    A, B = OUT / a.a, OUT / a.b; names = sorted({p.name for p in A.iterdir() if p.is_dir()} & {p.name for p in B.iterdir() if p.is_dir()}); same = shots = 0; rep = []
    for n in names:
        nashi = [r.name for r in (A, B) if not (r / n / 'kiroku.json').exists()]
        if nashi: rep.append((n, ['比べていない'])); print('×', n, f'控えが無いので比べていない（途中で止まった）：{nashi}', sep='\n    '); continue
        x, y = (json.loads((r / n / 'kiroku.json').read_text(encoding='utf-8')) for r in (A, B)); d = []
        if [t['step'] for t in x['texts']] != [t['step'] for t in y['texts']]: d.append(f"場面の進みが違う {len(x['texts'])}・{len(y['texts'])}")
        for p, q in zip(x['texts'], y['texts']):
            if p['text'] != q['text'] or p['url'] != q['url']: d.append(f"文字が違う {p['step']}")
            f, g = A / n / (p['step'] + '.png'), B / n / (q['step'] + '.png')
            if f.exists() and g.exists():
                k = pix(f, g); shots += 1
                h = OUT / a.mata / n / (p['step'] + '.png') if a.mata else None
                if k and h and h.exists() and not pix(h, g): k = 0
                if k: d.append(f"画素が違う {p['step']} {'大きさ' if k < 0 else k}")
        x['net'], y['net'] = nets(x['net']), nets(y['net'])
        if x['net'] != y['net']:
            i = next((i for i, (p, q) in enumerate(zip(x['net'], y['net'])) if p != q), min(len(x['net']), len(y['net'])))
            d.append(f"通信が違う {len(x['net'])}・{len(y['net'])}件、{i}件目 {json.dumps(x['net'][i], ensure_ascii=False)[:160] if i < len(x['net']) else '無し'} ／ {json.dumps(y['net'][i], ensure_ascii=False)[:160] if i < len(y['net']) else '無し'}")
        for w in ('local', 'session'):
            ks = [k for k in sorted(set(x['store'][w]) | set(y['store'][w])) if toki(x['store'][w].get(k)) != toki(y['store'][w].get(k))]
            if ks: d.append(f'端末の保存が違う {w} {ks[:6]}')
        if x['errors'] != y['errors']: d.append(f"例外が違う {x['errors'][:2]} ／ {y['errors'][:2]}")
        same += not d; rep.append((n, d))
        if d: print('×', n, *d[:6], sep='\n    ')
    ev = sum(len([1 for r in json.loads((A / n / 'kiroku.json').read_text(encoding='utf-8'))['net'] if 'learning_events' in r['path']]) for n in names if (A / n / 'kiroku.json').exists())
    print(f'場面 {len(names)} のうち {same} が同じ。比べた画面 {shots}枚、学習の記録の送信 {ev}回')
    (OUT / f'kuraberu-{a.a}-{a.b}.json').write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding='utf-8')

if __name__ == '__main__':
    p = argparse.ArgumentParser(); s = p.add_subparsers(dest='cmd', required=True)
    t = s.add_parser('toru'); t.add_argument('dist'); t.add_argument('name'); t.add_argument('--only'); t.add_argument('--jobs', type=int, default=3); t.add_argument('--port', type=int, default=5311)
    k = s.add_parser('kuraberu'); k.add_argument('a'); k.add_argument('b'); k.add_argument('--mata', help='もう1つの前の控え')
    a = p.parse_args()
    if a.cmd == 'toru' and not (Path(a.dist) / 'index.html').exists(): sys.exit(f'ビルドが見つからない: {Path(a.dist).resolve()}（index.html のあるフォルダーを渡す）')
    {'toru': toru, 'kuraberu': kuraberu}[a.cmd](a)
