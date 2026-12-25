# 「同じか」を確かめる道具の土台。
#   静的サーバー（本番の rewrites と同じ見せ方）・偽の Supabase と API・時計と乱数の固定・画面の記録
# 手元のサーバー以外への通信は、すべてここで受けるか止める。本番には何も送らない。
import base64, json, mimetypes, os, re, shutil, threading, time, urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]   # このブランチを取り出したフォルダー。偽の DB に入れる問題などを、ここから読む
OUT = Path(os.environ.get('KURABE_OUT') or Path.home() / 'kurabe')   # ビルドと画面の控えの置き場（リポジトリの外）
NOW = '2026-12-10T19:30:00+09:00'   # どの場面も、この時刻から始める（木曜の夜）
SB = 'http://127.0.0.1:9'
USER = {'id': '00000000-0000-4000-8000-000000000001', 'aud': 'authenticated', 'role': 'authenticated', 'email': 'seito@example.invalid',
        'is_anonymous': False, 'app_metadata': {'provider': 'email'}, 'user_metadata': {}, 'created_at': '2026-04-10T00:00:00Z', 'identities': []}


def launch(p):
    """Chrome を起動する。Playwright 用の Chromium が無い所では、入っている Chrome（CHROME_PATH か google-chrome）を使う"""
    exe = os.environ.get('CHROME_PATH') or shutil.which('google-chrome')
    for i in range(4):   # 同時に起動すると、OS に1度だけ断られることがある
        try: return p.chromium.launch(executable_path=exe or None, headless=True, args=['--disable-gpu', '--force-color-profile=srgb', '--font-render-hinting=none'])
        except Exception as e:
            if i == 3: raise
            print('起動のやり直し', str(e).split('\n')[0][:100], flush=True); time.sleep(2 * (i + 1))


# ---- 静的サーバー ----
class Spa(SimpleHTTPRequestHandler):
    def translate_path(self, p):
        q = urllib.parse.unquote(p.split('?')[0].split('#')[0])
        f = Path(self.directory) / q.lstrip('/')
        if f.is_file(): return str(f)
        if '.' not in q: return str(Path(self.directory) / 'index.html')   # vercel.json の rewrites と同じ（点の無い道筋だけ）
        return str(f)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()

class Server(ThreadingHTTPServer):
    request_queue_size = 256   # 部品の読み込みが重なっても、接続を断らない

def serve(dist, port):
    mimetypes.add_type('text/javascript', '.js'); mimetypes.add_type('application/json', '.json'); mimetypes.add_type('image/webp', '.webp')
    s = Server(('127.0.0.1', port), lambda *a, **k: Spa(*a, directory=str(dist), **k))
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{port}'


# ---- 偽の DB（PostgREST の一部だけ） ----
def _val(s): return {'null': None, 'true': True, 'false': False}.get(s, s)
def _cmp(a, op, b):
    if a is None: return False
    if isinstance(a, bool): a = str(a).lower()
    if isinstance(a, (int, float)):
        try: b = float(b)
        except ValueError: return False
    else: a = str(a)
    return {'eq': a == b, 'neq': a != b, 'gt': a > b, 'gte': a >= b, 'lt': a < b, 'lte': a <= b}[op]
def _match(row, col, cond):
    neg = cond.startswith('not.'); cond = cond[4:] if neg else cond
    op, _, v = cond.partition('.')
    if op == 'in':
        vals = [x.strip('"') for x in re.findall(r'"[^"]*"|[^,()]+', v)]; r = str(row.get(col)) in vals
    elif op == 'is': r = row.get(col) is _val(v)
    elif op in ('eq', 'neq', 'gt', 'gte', 'lt', 'lte'): r = _cmp(row.get(col), op, v)
    else: r = True
    return r != neg

class FakeDb:
    def __init__(self, tables): self.t = {k: [dict(x) for x in v] for k, v in tables.items()}
    def get(self, table, params, headers):
        rows = list(self.t.get(table, [])); order = None; off = 0; lim = None; sel = None
        for k, v in params:
            if k == 'select': sel = [c.strip().split(':')[-1] for c in v.split(',')]
            elif k == 'order': order = v
            elif k == 'offset': off = int(v)
            elif k == 'limit': lim = int(v)
            elif k in ('or', 'and', 'on_conflict', 'columns'): pass
            else: rows = [r for r in rows if _match(r, k, v)]
        if order:
            for part in reversed(order.split(',')):
                c, *d = part.split('.'); rows.sort(key=lambda r: (r.get(c) is None, r.get(c) if r.get(c) is not None else 0), reverse='desc' in d)
        total = len(rows)
        rg = headers.get('range')
        if rg and re.match(r'^\d+-\d+$', rg): a, b = map(int, rg.split('-')); off, lim = a, b - a + 1
        rows = rows[off:off + min(lim if lim is not None else 1000, 1000)]
        if sel and sel != ['*']: rows = [{c: r.get(c) for c in sel if '(' not in c} for r in rows]
        return rows, total, off


def fake_jwt(u=None):
    u = u or USER
    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    return f"{enc({'alg': 'HS256', 'typ': 'JWT'})}.{enc({'sub': u['id'], 'exp': 4102444800, 'role': 'authenticated', 'email': u['email'], 'is_anonymous': u['is_anonymous']})}.{'x' * 43}"
# まだ登録していない端末（匿名のまま）
ANON = {**USER, 'email': '', 'is_anonymous': True, 'app_metadata': {}, 'user_metadata': {}, 'identities': []}
def session(u=None): u = u or USER; return {'access_token': fake_jwt(u), 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 3600 * 24 * 365, 'expires_at': 4102444800, 'user': u}

# ---- 写す前にそろえる：スクロールの端数（8画素きざみに切り下げる）と、絵の展開 ----
SOROE = r"""async () => {
  for (const e of [document.scrollingElement, ...document.querySelectorAll('*')]) if (e && e.scrollTop > 0) { const v = Math.floor(e.scrollTop / 8) * 8; if (v !== e.scrollTop) e.scrollTop = v }
  await Promise.all([...document.images].filter((i) => i.complete && i.naturalWidth).map((i) => i.decode().catch(() => 0)))
}"""

# ---- 時計・乱数・UUID の固定（ページの最初に入る） ----
FIX = r'''(() => {
  let s = 20261210; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  let n = 0; const id = () => { n++; return '00000000-0000-4000-9000-' + String(n).padStart(12, '0') };
  try { Object.defineProperty(crypto, 'randomUUID', { value: id, configurable: true }) } catch (e) {}
  const g = crypto.getRandomValues.bind(crypto); try { Object.defineProperty(crypto, 'getRandomValues', { value: (a) => { for (let i = 0; i < a.length; i++) a[i] = (i * 37 + n * 101 + 11) & 255; n++; return a }, configurable: true }) } catch (e) {}
  if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); const st = __STORE__; for (const k in st) localStorage.setItem(k, st[k]) }
})()'''


def bond_n(local):
    """端末が数えた答えの数（先生との親しさの日数の元。お試しでも、読解テストでも1つずつ足される）"""
    try: o = json.loads(local.get('kobun.teacher.bond') or '{}')
    except ValueError: return 0
    return sum(v.get('n', 0) for v in o.values() if isinstance(v, dict))


class Scene:
    """1つの場面。go・tap・snap を呼ぶと、画面・文字・通信・端末の保存を順に控える"""
    def __init__(self, browser, base, out, store=None, db=None, api=None, login=True, width=390, height=844, anon=False):
        self.user = ANON if anon else USER
        self.base = base; self.out = Path(out); self.out.mkdir(parents=True, exist_ok=True)
        for f in self.out.iterdir(): f.unlink()   # 前の控えを残さない
        self.net = []; self.texts = []; self.errors = []; self.n = 0; self.pend = {}; self.stuck = []; self.db = FakeDb(db or {}); self.api = api or {}; self.reloaded = False
        st = {**(store or {})}
        if login: st['sb-127-auth-token'] = json.dumps(session(self.user))
        self.ctx = browser.new_context(viewport={'width': width, 'height': height}, is_mobile=True, has_touch=True, locale='ja-JP', timezone_id='Asia/Tokyo', service_workers='block', reduced_motion='reduce')
        self.ctx.add_init_script(FIX.replace('__STORE__', json.dumps(st, ensure_ascii=False)))
        self.ctx.route('**/*', self._gate)
        self.pg = self.ctx.new_page()
        self.pg.on('pageerror', lambda e: self.errors.append(str(e).split('\n')[0][:300]))
        self.pg.on('request', lambda r: self.pend.__setitem__(id(r), r)); self.pg.on('requestfinished', lambda r: self.pend.pop(id(r), None)); self.pg.on('requestfailed', lambda r: self.pend.pop(id(r), None))
        # 404 などは、画面が中身を読まないと「終わり」の合図が来ないので、応答が来た時点で終わりとみなす
        self.pg.on('response', lambda r: self.pend.pop(id(r.request), None) if r.status >= 400 else None)
        self.pg.on('dialog', lambda d: d.accept())
        self.pg.clock.install(time=NOW); self.pg.clock.pause_at(NOW)

    # ---- 通信の受け方 ----
    def _gate(self, route):
        r = route.request; u = r.url
        if u.startswith(self.base + '/') and not u.startswith(self.base + '/api/'): return route.continue_()
        if u.startswith(('data:', 'blob:')): return route.continue_()
        p = urllib.parse.urlsplit(u); q = urllib.parse.parse_qsl(p.query, keep_blank_values=True)
        body = r.post_data or ''
        if u.startswith(self.base + '/api/') or u.startswith(SB):
            try: b = json.loads(body) if body else None
            except ValueError: b = body
            self.net.append({'method': r.method, 'path': p.path, 'query': sorted(q), 'body': b})
        if u.startswith(self.base + '/api/'):
            key = p.path[5:] + ''.join(f'?{v}' for k, v in q if k == 'action')
            if isinstance(self.api, dict): hit = self.api[key] if key in self.api else self.api.get(p.path[5:])
            else: hit = self.api(key, q, body)
            if hit is None: return route.fulfill(status=503, content_type='application/json', body='{"error":"fake"}')
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(hit, ensure_ascii=False))
        if u.startswith(SB): return self._supabase(route, r, p, q)
        return route.abort()
    def _supabase(self, route, r, p, q):
        cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*'}
        J = lambda o, st=200, h=None: route.fulfill(status=st, headers={**cors, 'content-type': 'application/json', **(h or {})}, body=json.dumps(o, ensure_ascii=False))
        if r.method == 'OPTIONS': return route.fulfill(status=204, headers=cors)
        if p.path.startswith('/auth/v1/'):
            if p.path.endswith('/user'): return J(self.user)
            if p.path.endswith('/logout'): return route.fulfill(status=204, headers=cors)
            return J(session(self.user))
        m = re.match(r'^/rest/v1/(rpc/)?(\w+)$', p.path)
        if not m: return J({'message': 'fake'}, 404)
        if m[1]: return J(self.db.t.get('rpc:' + m[2], []))
        h = {k.lower(): v for k, v in r.headers.items()}
        if r.method in ('GET', 'HEAD'):
            rows, total, off = self.db.get(m[2], q, h)
            extra = {'content-range': f'{off}-{off + len(rows) - 1}/{total}' if rows else f'*/{total}'}
            if r.method == 'HEAD': return route.fulfill(status=200, headers={**cors, **extra})
            if 'vnd.pgrst.object' in h.get('accept', ''):
                return J(rows[0], 200, extra) if len(rows) == 1 else J({'code': 'PGRST116', 'message': 'no rows', 'details': f'{len(rows)} rows'}, 406)
            return J(rows, 200, extra)
        return J([], 201)

    # ---- 進め方 ----
    def _quiet(self, limit=4.0):
        """通信が終わり、画面の処理が一段落するまで、本当の時間で待つ（ページの時計は止まったまま）。
        終わらない通信があれば、道筋を控えて、その先は待たない"""
        t0 = time.time(); calm = 0
        while time.time() - t0 < limit:
            self.pg.wait_for_timeout(12)
            calm = calm + 1 if not self.pend else 0
            if calm >= 3: return
        for k, r in list(self.pend.items()):
            self.stuck.append(r.url.replace(self.base, '')[:120]); self.pend.pop(k, None)
    def settle(self, ms=600, step=100):
        """ページの時計を、通信が終わるたびに少しずつ進める"""
        self.away(); self._quiet()
        for _ in range(max(1, ms // step)):
            self.pg.clock.run_for(step); self._quiet()
    def go(self, path, ms=800):
        if self.n: self.flush()   # 移る瞬間に送る分（keepalive）は、この道具では受け取れないことがある
        self.pend.clear(); self.pg.goto(self.base + path, wait_until='commit', timeout=60000); self.pg.wait_for_load_state('load', timeout=60000); self.settle(ms)
    def loc(self, what):
        if not isinstance(what, str): return what
        b = self.pg.get_by_role('button', name=what).or_(self.pg.get_by_role('link', name=what)).or_(self.pg.get_by_role('tab', name=what))
        return b if b.count() else self.pg.get_by_text(what)
    def seen(self, what):
        l = self.loc(what); return l.count() > 0 and l.first.is_visible()
    def tap(self, what, ms=600, nth=0, last=False):
        l = self.loc(what); l = l.last if last else l.nth(nth)
        l.click(timeout=8000); self.settle(ms)
    def away(self): self.pg.mouse.move(0, 0)
    def tap_if(self, what, ms=600, **k):
        if self.seen(what): self.tap(what, ms, **k); return True
        return False
    def text(self): return self.pg.evaluate("() => document.body.innerText")
    def snap(self, name, full=False):
        self.n += 1; tag = f'{self.n:02d}-{name}'
        self.away(); self.pg.evaluate(SOROE); self._quiet()
        self.pg.screenshot(path=str(self.out / f'{tag}.png'), animations='disabled', caret='hide', full_page=full)
        t = self.text(); url = self.pg.evaluate("() => location.pathname + location.search + location.hash")
        self.texts.append({'step': tag, 'url': url, 'text': t, 'net': len(self.net)})
    def flush(self):
        """たまっている学習の記録を送り切らせる（アプリは 10 件か 5 秒ごとに送る）。送った答えの数も数える"""
        for _ in range(2): self.pg.clock.run_for(5200); self._quiet()
    def answers(self):
        out = []
        for r in self.net:
            if r['method'] == 'POST' and r['path'].endswith('/learning_events'): out += r['body'] if isinstance(r['body'], list) else [r['body']]
        return [x for x in out if x and x.get('action') == 'answer']
    def close(self, note=None):
        if not note: self.flush()
        store = self.pg.evaluate("() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k) } const s = {}; for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); s[k] = sessionStorage.getItem(k) } return { local: o, session: s } }")
        self.reloaded = 'kobun.chunkReloadAt' in store['session']
        (self.out / 'kiroku.json').write_text(json.dumps({'texts': self.texts, 'net': self.net, 'store': store, 'errors': self.errors, 'stuck': self.stuck, 'note': note, 'kotae': len(self.answers()), 'kotae_tanmatsu': bond_n(store['local'])}, ensure_ascii=False, indent=1, sort_keys=True), encoding='utf-8')
        self.ctx.close()
