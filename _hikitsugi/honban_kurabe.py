# 本番に出ている部品（JS・CSS）が、手元のビルドと同じ版かを確かめる。公開されているファイルを読むだけで、ログインも書き込みもしない
#   python3 -X utf8 honban_kurabe.py <手元のビルドのフォルダー>
# 手元のビルドは、本番と同じ「登録必須」の設定で作る：node _hikitsugi/build.mjs <作業ツリー> <出力名> touroku
# 名前のハッシュと、つなぎ先（Supabase の URL と公開の鍵）は、同じ印に置き換えて比べる。値は画面に出さない
import concurrent.futures as cf, re, sys, time, urllib.error, urllib.request
from pathlib import Path

SITE = 'https://kobun-tan-delta.vercel.app'
L = Path(sys.argv[1])
if not (L / 'assets').is_dir(): sys.exit(f'✘ 手元のビルドが無い: {L}')


def get(p):
    for i in range(3):
        try:
            r = urllib.request.urlopen(urllib.request.Request(SITE + p, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'}), timeout=30)
            return r.read().decode('utf-8')
        except (urllib.error.URLError, TimeoutError) as e:
            if i == 2: sys.exit(f'✘ 本番につながらない（{p}）: {e}\n   クラウドでは、環境の設定で kobun-tan-delta.vercel.app への通信を許可してもらう必要がある。判定はしていない')
            time.sleep(1 + i)


REF = re.compile(r'[A-Za-z0-9_.\-]+-[A-Za-z0-9_\-]{8}\.(?:js|css)(?![A-Za-z0-9.])')
H = re.compile(r'-[A-Za-z0-9_\-]{8}\.(js|css)')


def norm(s):
    s = H.sub(r'.\1', s)
    s = re.sub(r'https://[a-z0-9]{20}\.supabase\.co|http://127\.0\.0\.1:9(?![0-9])', '<URL>', s)
    s = re.sub(r'eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+|sb_publishable_[A-Za-z0-9_\-]+|dummy-key-for-test', '<KEY>', s)
    return re.sub(r'\n?//# sourceMappingURL=\S+', '', s)


def flat(t):
    """縮めた変数の名前（1〜3文字）を、同じ印にならす。つなぎ先の文字が違うと、名前の付き方が変わるため。
    書き出しの一覧では、付いた名前がたまたま外向きの名前と同じになると「x as x」が「x」に縮むので、それもそろえる"""
    t = re.sub(r'(?<![A-Za-z0-9_$.])(?!URL>|KEY>)[A-Za-z_$][A-Za-z0-9_$]{0,2}(?![A-Za-z0-9_$])', lambda m: 'as' if m[0] == 'as' else '_', t)
    return re.sub(r'\b_ as _\b', '_', t)


html = get('/'); seen = {}; todo = set(REF.findall(html))
if not todo: sys.exit('✘ 本番の index.html に部品が無い（認証の画面に飛ばされたかもしれない）')
with cf.ThreadPoolExecutor(6) as ex:
    while todo:
        ns = sorted(todo); todo = set()
        for n, t in zip(ns, ex.map(lambda n: get('/assets/' + n), ns)):
            seen[n] = t; todo |= set(REF.findall(t))
        todo -= set(seen)
loc = {p.name: p.read_text(encoding='utf-8') for p in (L / 'assets').iterdir() if p.suffix in ('.js', '.css')}


def group(d):
    o = {}
    for n, t in d.items(): o.setdefault(H.sub(r'.\1', n), []).append(norm(t))
    return {k: sorted(v) for k, v in o.items()}


a, b = group(seen), group(loc)
diff = [k for k in sorted(set(a) & set(b)) if a[k] != b[k]]
real = [k for k in diff if len(a[k]) != len(b[k]) or any(flat(x) != flat(y) for x, y in zip(a[k], b[k]))]
print('本番の部品', len(seen), '手元の部品', len(loc))
print('本番だけにある', sorted(set(a) - set(b)), '手元だけにある', sorted(set(b) - set(a)))
print('中身が違う', len(diff), '、変数の名前をならしても違う', len(real), real[:30])
for k in real[:5]:
    s, t = flat(a[k][0]), flat(b[k][0]); i = next((i for i, (c, d) in enumerate(zip(s, t)) if c != d), min(len(s), len(t)))
    hide = lambda x: re.sub(r'[A-Za-z0-9_\-]{24,}', '<長い値>', x)
    print('  ==', k, len(s), len(t)); print('    本番', repr(hide(s[max(0, i - 60):i + 60]))); print('    手元', repr(hide(t[max(0, i - 60):i + 60])))
ok = not real and set(a) == set(b)
print('✔ 同じ版' if ok else '✘ 違う版')
sys.exit(0 if ok else 1)
