# 場面の一覧。1つの場面＝1つの関数。S（kiban.Scene）を動かして、要所で snap する
import glob, json, os, random, re, urllib.parse
import kiban
SRC = kiban.REPO.as_posix() + '/'
UID = '00000000-0000-4000-8000-000000000001'
T = {'chigo': 'chigo-no-sorane', 'akuta': '3d0d7bf6ee', 'kiso': 'b09dfcc20b', 'kado': 'b621d6ca53', 'waka': 'f0740d6350', 'kazan': 'f7aee682ff', 'hine': '5954a8d9eb', 'unrin': '61ad02e1df'}


# ---- 偽の DB ----
def drills():
    out, seen = [], set()
    for f in sorted(glob.glob(SRC + 'supabase/seeds/*.json')):
        for x in json.load(open(f, encoding='utf-8')):
            if x['id'] not in seen: seen.add(x['id']); out.append(x)
    return out
DRILLS = drills()
QIDS = [q['qid'] for w in json.load(open(SRC + 'src/data/kobunQ.v2.slim.json', encoding='utf-8')) for q in w.get('senses', []) if 'qid' in q] if False else None
def qids():
    global QIDS
    if QIDS is None:
        t = open(SRC + 'src/data/kobunQ.v2.slim.json', encoding='utf-8').read(); import re
        QIDS = list(dict.fromkeys(re.findall(r'"qid":\s*"([^"]+)"', t)))
    return QIDS

def sql_rows(table):
    """例文の投入用 SQL から、表の行を取り出す（値は文字列・数・真偽・null・jsonb だけ）"""
    import re
    t = open(SRC + 'supabase/seeds/grammar-reibun.sql', encoding='utf-8').read(); i = t.index('insert into ' + table)
    cols = [c.strip() for c in t[t.index('(', i) + 1:t.index(')', i)].split(',')]; j = t.index('values', i) + 6; out = []; row = None; n = len(t)
    while j < n:
        c = t[j]
        if row is None:
            if c == '(': row = []; j += 1
            elif c == ';': break
            else: j += 1
        elif c == "'":
            k = j + 1; b = []
            while True:
                if t[k] == "'" and t[k + 1] == "'": b.append("'"); k += 2
                elif t[k] == "'": break
                else: b.append(t[k]); k += 1
            v = ''.join(b); j = k + 1
            if t.startswith('::jsonb', j): v = json.loads(v); j += 7
            row.append(v)
        elif c == ')': out.append(dict(zip(cols, row))); row = None; j += 1
        elif c in ', \n\r\t': j += 1
        else:
            m = re.match(r'[A-Za-z0-9_.\-]+', t[j:]); w = m[0]; j += len(w)
            row.append({'null': None, 'true': True, 'false': False}[w] if w in ('null', 'true', 'false') else (float(w) if '.' in w else int(w)))
    return out
AUX_PREFIX = 'jm:'
AUX = ['keri-1', 'keri-2', 'mu-1', 'mu-2', 'ru-1', 'ru-3', 'su-1', 'mashi-1', 'ji-1', 'beshi-1']
def db_reibun(): return {**db_used(), 'grammar_reibun': sql_rows('grammar_reibun'), 'grammar_jodoshi_meanings': sql_rows('grammar_jodoshi_meanings')}
def db_fukushu():
    """今日が復習の日になっている、文法の問題 12 問と助動詞の意味 10 個がある"""
    d = db_used(); d['srs_state'] = [{**x, 'next_review': '2026-12-08T00:00:00+00:00' if i % 9 == 0 else '2027-01-20T00:00:00+00:00'} for i, x in enumerate(d['srs_state'])]
    d['srs_state'] += [{'id': 9000 + i, 'user_id': UID, 'qid': AUX_PREFIX + k, 'box': 1 + i % 4, 'next_review': '2026-12-07T00:00:00+00:00', 'last_review': '2026-12-04T00:00:00+00:00'} for i, k in enumerate(AUX)]
    return d

def db_new(): return {'grammar_drills': DRILLS, 'text_publications': [{'slug': v, 'cohort': 'default', 'published': True} for v in T.values()]}
def db_used():
    """使い込んだ生徒：単語 260 の意味と、文法の問題 200 問の記録がある"""
    r = random.Random(7); d = db_new(); ws, ss = [], []
    ids = [(q, 'w') for q in qids()[:260]] + [(x['id'], 'g') for x in DRILLS[:200]]
    for i, (q, k) in enumerate(ids):
        c, w = r.randint(0, 26), r.randint(0, 6); day = r.randint(1, 60)
        last = f'2026-{12 - day // 30:02d}-{max(1, 9 - day % 9):02d}T10:{i % 60:02d}:00+00:00'
        ws.append({'id': i + 1, 'user_id': UID, 'qid': q, 'correct': c, 'incorrect': w, 'last_seen': last})
        ss.append({'id': i + 1, 'user_id': UID, 'qid': q, 'box': r.randint(1, 5), 'next_review': f'2026-12-{r.randint(5, 25):02d}T00:00:00+00:00', 'last_review': last})
    d['word_stats'], d['srs_state'] = ws, ss
    d['grammar_topic_progress'] = [{'user_id': UID, 'topic_id': t, 'watched': True, 'drill_total': 8, 'drill_correct': 7, 'mastery_pct': 88} for t in ('doushi-yodan', 'jodoshi-keri', 'jodoshi-jisei')]
    d['quiz_ranges'] = [{'cohort': 'default', 'label': '小テスト', 'range_from': 1, 'range_to': 30, 'due_date': '2026-12-15', 'note': None}]
    return d

# ---- 偽の API ----
def tally(built):
    """built 段まで建った代の集計（登録者 100 人。次の段階の途中）"""
    avg = [5, 10, 25, 50, 65, 80, 100, 120, 150, 180, 260, 330, 420, 500, 600, 800, 1050, 1300, 1600, 1900, 2250, 2600, 2700, 2800, 2900, 3000, 3150, 3300, 3500, 4000, 4500, 5000]
    each = [5, 10, 20, 30, 50, 80, 100, 150, 200, 250, 350, 450, 550, 700, 800, 950, 1100, 1250, 1400, 1600, 1800, 2000]
    a = avg[built - 1] if built else 0; b = avg[built] if built < len(avg) else a
    return {'members': 100, 'total': int(100 * (a + (b - a) * 0.4)), 'atLeast': {str(k): (80 if k <= b else 10) for k in each}}
PROFILE = {'registered': True, 'cohort': 'default', 'grade': 1, 'class': 2, 'number': 3, 'role': 'student'}
def person(i, **k):
    return {'pid': f'p{i:03d}', 'nickname': f'匿名 {i}', 'stageN': 1 + (i * 5) % 20, 'score': (i * 137) % 3000, 'post': '', 'week': (i * 31) % 120, 'month': (i * 53) % 400, 'total': (i * 211) % 5000,
            'promotions': [[1 + (i * 5) % 20, f'2026-12-{1 + i % 9:02d}T03:00:00+00:00', '']], **k}
def board(shukke=False):
    ps = [person(i) for i in range(1, 41)]; me = {**person(7), 'named': False, 'visible': not shukke, 'hiddenByTeacher': False, 'shugyo': None}
    rec = [{'start': '2026-11-30', 'rows': [{'place': k, 'name': f'匿名 {k}', 'correct': 300 - k * 11, 'mine': k == 7} for k in range(1, 11)]}]
    return {'status': 'joined', 'me': me, 'weekStart': '2026-12-06T15:00:00.000Z', 'monthStart': '2026-11-30T15:00:00.000Z', 'records': {'week': rec, 'month': []}, 'people': [p for p in ps if not (shukke and p['pid'] == 'p007')]}
def student_api(built=20, shukke=False):
    return {'ranking?summary': {'status': 'joined', 'weekStart': '2026-12-06T15:00:00.000Z', 'entryYear': 2026, 'week': 34, 'kyoto': tally(built), 'shukke': shukke, 'shugyo': None},
            'ranking?board': board(shukke), 'ranking?bond': {'bonds': {}}, 'ranking': {'ok': True}, 'profile': PROFILE,
            'getAcceptedCandidates': {}, 'submitAnswer': {'ok': True, 'answerId': 'a1'}, 'userCorrectAnswer': {'ok': True}, 'feedback': {'ok': True}}
def viewer_api():
    ps = [person(i, cls=1 + i % 8, num=1 + i % 40) for i in range(1, 41)]
    return {**student_api(), 'profile': {**PROFILE, 'grade': None, 'class': None, 'number': None, 'role': 'teacher'},
            'ranking?summary': {'status': 'viewer', 'weekStart': '2026-12-06T15:00:00.000Z', 'myGrade': 1, 'cohorts': [{'entryYear': 2026 - g + 1, 'grade': g, 'kyoto': tally(6 + 7 * g)} for g in (1, 2, 3)]},
            'ranking?board': {'status': 'viewer', 'school': 'default', 'grade': 1, 'grades': [1, 2, 3], 'weekStart': '2026-12-06T15:00:00.000Z', 'monthStart': '2026-11-30T15:00:00.000Z', 'records': {'week': [], 'month': []}, 'people': ps}}

BASE_STORE = {'kobun.kyoto.seen': json.dumps('dairi'), 'kobun-wordNumQuestions': '5', 'kobun-polysemyNumQuestions': '4'}
def st(**k): return {**BASE_STORE, **{a: (b if isinstance(b, str) else json.dumps(b, ensure_ascii=False)) for a, b in k.items()}}
USED_STORE = {**BASE_STORE,
    'kobun.noble.peakTiers': json.dumps({str(i): (i * 7) % 13 for i in range(1, 181)}),
    'kobun.streak.lastActiveDate': '2026-12-09', 'kobun.tamawari.wordStreak': '12',
    'kobun.kyoto.home': json.dumps({}), 'kobun.chat.teacher': 'murasaki'}


# ---- 操作の部品 ----
OPT = 'button:has(span.w-7.h-7)'
def answer_choice(S, i, name):
    o = S.pg.locator(OPT); n = o.count()
    vis = [k for k in range(n) if o.nth(k).is_visible() and o.nth(k).is_enabled()]
    if not vis: return False
    o.nth(vis[i % len(vis)]).click(timeout=8000); S.settle(700); S.snap(name); return True
def next_button(S):
    for t in ('結果を見る', 'つぎへ', '採点する', '答え合わせ'):
        b = S.pg.get_by_role('button', name=t)
        for k in range(b.count()):
            if b.nth(k).is_visible() and b.nth(k).is_enabled(): return t, b.nth(k)
    return None, None
def done(S): return S.pg.get_by_text('クイズ終了').first.is_visible() if S.pg.get_by_text('クイズ終了').count() else False


# ---- 単語クイズ ----
def word_quiz(kind, n=5, db='used'):
    def f(S):
        S.go('/?mode=word', 1500); S.snap('start')
        for q in range(2 * n + 2):
            if done(S): break
            box = S.pg.locator('input[lang=ja]').filter(visible=True)
            if kind == 'meaning-writing' and box.count():
                box.first.fill(['分からない', 'とても', '来る', 'あ', '美しい'][q % 5]); S.settle(200)
                t, b = next_button(S)
                if b: b.click(); S.settle(800); S.snap(f'q{q + 1}-kakunin')
                for w in ('合っていた' if q % 2 else 'ちがった', '合っていた'):
                    if S.seen(w): S.tap(w, 400); S.snap(f'q{q + 1}-jiko'); break
            elif not answer_choice(S, q, f'q{q + 1}-kotae'):
                pass
            t, b = next_button(S)
            if b: b.click(); S.settle(900)
            if q == 1: S.snap('q3-start')
        S.settle(800); S.snap('kekka', full=True)
        S.tap_if('ホームに戻る', 900, last=True); S.snap('home')
    return f
def quiz_loop(S, n, tag='q'):
    """始まっている単語クイズ（どの形式でも）を、終わるまで答える"""
    for q in range(n):
        if done(S): break
        box = S.pg.locator('input[lang=ja]').filter(visible=True)
        if box.count() and not S.pg.locator(OPT).count():
            box.first.fill('来る'); S.settle(200); t, b = next_button(S)
            if b: b.click(); S.settle(700)
            S.tap_if('合っていた', 400)
        else: answer_choice(S, q, f'{tag}{q + 1}-kotae')
        t, b = next_button(S)
        if b: b.click(); S.settle(800)
def url_quiz(path):
    def f(S):
        S.go(path, 1600); S.snap('start'); quiz_loop(S, 8); S.snap('kekka', full=True); S.tap_if('ホームに戻る', 900, last=True); S.snap('home')
    return f
def weak_quiz(S):
    S.go('/', 1600); S.tap('苦手復習', 1500); S.snap('start'); quiz_loop(S, 8); S.snap('kekka', full=True)
def owatte_mata(S):
    """解き終える → 全部復習 → 終える → ホーム → 同じ入口をもう一度（組み直しで壊れやすい移り方）"""
    S.go('/?mode=word', 1500); quiz_loop(S, 8); S.snap('kekka1', full=True)
    if S.tap_if('全部復習', 1000): S.snap('fukushu'); quiz_loop(S, 8, 'f'); S.snap('kekka2', full=True)
    S.tap_if('ホームに戻る', 900, last=True); S.snap('home'); S.go('/?mode=word', 1500); S.snap('mou-ichido')
def tagi_mata(kind):
    def f(S):
        polysemy(kind)(S)
        if S.tap_if('全部復習', 1000): S.snap('fukushu'); quiz_loop(S, 6, 'f'); S.snap('fukushu-kekka', full=True)
    return f
def tagi_tsukurinaoshi(S):
    """○×の1問目を間違え、解説が出ている間に問題数を替える。新しい1問目は、答える前の状態から始まり、押せば答えになる"""
    marubatsu = lambda k: S.pg.get_by_role('button', name=('○ 正しい', '× 正しくない')[k])
    for k in (0, 1):   # 間違いになるほうを押す（1問目は毎回同じ）
        S.go('/?mode=polysemy', 1500); marubatsu(k).click(timeout=8000); S.settle(300)
        if S.seen('この例文での正しい意味'): break
    S.snap('q1-machigai')
    S.pg.get_by_placeholder('数', exact=True).first.fill('3'); S.settle(900); S.snap('kazu-kae')
    if marubatsu(0).is_enabled(): marubatsu(0).click(timeout=8000); S.settle(300)
    S.snap('q1-kotae')
def aux_loop(S, n):
    """文法の回（ドリルの段 → 助動詞カードの段）を、終わるまで答える"""
    for q in range(n):
        ok = answer_choice(S, q, f'q{q + 1}-kotae'); moved = False
        for t in ('結果を見る', 'けっか', 'つぎへ', '次へ', '確認の問題へ', '→'):
            b = S.pg.get_by_role('button', name=t)
            for k in range(b.count()):
                if b.nth(k).is_visible() and b.nth(k).is_enabled(): b.nth(k).click(); S.settle(700); moved = True; break
            if moved: break
        if not ok and not moved: break
def aux_page(path, n=24, hajime=None):
    def f(S):
        S.go(path, 2500); S.snap('start')
        if hajime: S.tap(hajime, 1200); S.snap('q1')
        aux_loop(S, n); S.snap('owari', full=True)
    return f
def reibun_quiz(S):
    S.go('/read/grammar/reibun/quiz?j=mix', 1800); S.snap('start')
    for q in range(14):
        o = S.pg.locator('button:not([disabled])').filter(visible=True); c = [k for k in range(o.count()) if (o.nth(k).inner_text() or '').strip() and not any(w in o.nth(k).inner_text() for w in ('要望', '次', 'つぎ', '結果', 'もう一度', '←', 'テーマ'))]
        if c: o.nth(c[q % len(c)]).click(); S.settle(500)
        if q < 3: S.snap(f'q{q + 1}-kotae')
        b = [x for t in ('次の例文', '次へ', 'つぎへ', '結果を見る', '次の問題') for x in [S.pg.get_by_role('button', name=t)] if x.count() and x.first.is_visible()]
        if not b: break
        b[0].first.click(); S.settle(500)
    S.snap('kekka', full=True)
def kyoto_fuda(S):
    """札を開いたまま、ほかの操作をする（札の閉じ忘れを見る）"""
    S.go('/kyoto', 3000)
    for t in ('寺に住む', '家を建てる'):
        if S.tap_if(t, 900):
            S.snap(t + '-hiraku')
            for u in ('わが家へ', 'あゆみを見る', '段階の一覧を開く'):
                if S.tap_if(u, 700): S.snap(f'{t}-{u}'); break
            S.pg.mouse.click(195, 420); S.settle(600); S.snap(t + '-osu')
def kyoto_fuda_tera(S):
    """出家した人が、寺を選ぶ札を開いたまま「あゆみを見る」を押す。寺の札は閉じ、あゆみの札が出る"""
    S.go('/kyoto', 3000); S.tap('寺に住む', 900); S.snap('tera-wo-erabu'); S.tap('あゆみを見る', 1500); S.snap('ayumi')
def kyoto_fuda_ie(S):
    """土地を選ぶ札を開いたまま、前の都の「できたとき」を押す。札は閉じ、前の都の家の記録（kobun.kyoto.home）は変わらない"""
    S.go('/kyoto', 3000)
    def osu(*na): return next((t for t in na if S.tap_if(t, 900)), None)
    osu('家を建てる'); osu('ここに建てる', 'ここへ移る', '建てる'); osu('わが家へ'); osu('別の土地へ移る', 'ほかの土地へ移る', '移る', '土地を替える'); S.snap('tochi-wo-erabu')
    S.tap('段階の一覧を開く', 900); S.tap('できたとき', 1500); S.snap('dekita-toki')
    osu('ここへ移る', 'ここに建てる'); S.snap('osu')
def guest(S):
    """お試しの端末：単語を2問解いても、分析用の記録は1行も送られない"""
    S.go('/?mode=word', 1500); quiz_loop(S, 8); S.snap('kekka', full=True); S.go('/read/grammar', 2000); aux_loop(S, 3); S.snap('bunpou')
def today_quest(S):
    S.go('/', 1500); S.snap('home'); S.tap('今日の分', 1500); S.snap('start')
    for q in range(26):
        if done(S): break
        box = S.pg.locator('input[lang=ja]').filter(visible=True)
        if box.count() and not S.pg.locator(OPT).count(): box.first.fill('来る'); S.settle(200)
        else: answer_choice(S, q, f'q{q + 1}-kotae')
        t, b = next_button(S)
        if b: b.click(); S.settle(900)
        if t == '採点する':
            if S.seen('合っていた'): S.tap('合っていた', 400)
            t, b = next_button(S)
            if b: b.click(); S.settle(900)
        if q == 3:
            S.tap_if('🏠', 900); S.snap('tochu-home'); S.tap('今日の分', 1200); S.snap('tochu-saikai')
    S.snap('kekka', full=True); S.tap_if('ホームに戻る', 900, last=True); S.snap('home-ato')
def review_back(S):
    S.go('/?mode=word', 1500)
    for q in range(3):
        answer_choice(S, q, f'q{q + 1}-kotae'); t, b = next_button(S)
        if b: b.click(); S.settle(700)
    S.tap('前の問題の解説', 700); S.snap('minaoshi1'); S.tap_if('さらに前の問題', 700); S.snap('minaoshi2')
def polysemy(kind, n=4):
    def f(S):
        S.go('/?mode=polysemy', 1500); S.snap('start')
        for q in range(16):
            if done(S): break
            if kind == 'true-false':
                b = S.pg.get_by_role('button', name='正しい')
                if b.count(): b.nth(q % b.count()).click(timeout=8000); S.settle(600); S.snap(f'q{q + 1}-kotae')
            elif kind == 'example-comprehension':
                cards = S.pg.locator('button').filter(visible=True)
                for k in range(cards.count()):
                    b = cards.nth(k); cls = b.get_attribute('class') or ''
                    if 'rounded' in cls and 'text-left' in cls and b.is_enabled(): b.click(); S.settle(60)
                t, b = next_button(S)
                if b: b.click(); S.settle(600); S.snap(f'q{q + 1}-kotae')
            else:
                box = S.pg.locator('input').filter(visible=True)
                for k in range(box.count()):
                    if box.nth(k).is_enabled() and (box.nth(k).get_attribute('type') or 'text') == 'text': box.nth(k).fill(['美しい', '来る', 'あ'][(q + k) % 3])
                S.settle(100); t, b = next_button(S)
                if b: b.click(); S.settle(700); S.snap(f'q{q + 1}-kotae')
            t, b = next_button(S)
            if b: b.click(); S.settle(700)
        S.settle(600); S.snap('kekka', full=True)
    return f


# ---- 文法 ----
def drill_loop(S, n, tag):
    for q in range(n):
        ok = answer_choice(S, q, f'{tag}{q + 1}-kotae')
        moved = False
        for t in ('結果を見る', 'つぎへ', '次へ', 'つぎの', '終わる', 'もう一度'):
            b = S.pg.get_by_role('button', name=t)
            for k in range(b.count()):
                if b.nth(k).is_visible() and b.nth(k).is_enabled(): b.nth(k).click(); S.settle(700); moved = True; break
            if moved: break
        if not ok and not moved: break
def grammar_today(S):
    S.go('/read/grammar', 2500); S.snap('start'); drill_loop(S, 12, 'q'); S.snap('owari', full=True)
    S.go('/read/grammar', 2000); S.snap('modoru')
def grammar_topic(topic):
    def f(S):
        S.go(f'/read/grammar/{topic}', 1800); S.snap('tangen', full=True)
        for t in ('を始める', 'ドリルを始める', 'はじめる'):
            b = S.pg.get_by_role('button', name=t)
            if b.count() and b.first.is_visible(): b.first.click(); S.settle(900); break
        S.snap('drill'); drill_loop(S, 10, 'q'); S.snap('kekka', full=True)
    return f
def lesson(topic):
    def f(S):
        S.go(f'/read/grammar/{topic}', 1800)
        if not S.tap_if('先生と学ぶ', 1200): S.snap('nashi'); return
        S.snap('hajime')
        for i in range(14):
            b = S.pg.locator('button').filter(visible=True); picked = None
            for k in range(b.count() - 1, -1, -1):
                x = (b.nth(k).inner_text() or '').strip()
                if b.nth(k).is_enabled() and x and not any(w in x for w in ('まとめへ', 'ホーム', '一覧', '戻', '要望')): picked = b.nth(k); break
            if not picked: break
            picked.click(); S.settle(700)
            if i % 3 == 2: S.snap(f'susumu{i + 1}')
        S.snap('owari', full=True)
    return f
def manabi(S):
    S.go('/manabinaoshi', 2000); S.snap('start')
    if S.pg.get_by_role('button', name='はじめる').count(): S.pg.get_by_role('button', name='はじめる').first.click(); S.settle(900)
    S.snap('q1')
    for i in range(12):
        b = S.pg.locator('button:not([disabled])').filter(visible=True); c = [k for k in range(b.count()) if 'w-full' in (b.nth(k).get_attribute('class') or '') and (b.nth(k).inner_text() or '').strip() not in ('', 'つぎへ', '結果を見る')]
        if not c: break
        b.nth(c[i % len(c)]).click(); S.settle(500)
        if i < 4: S.snap(f'kotae{i + 1}')
        t, n = next_button(S)
        if n: n.click(); S.settle(600)
    S.snap('owari', full=True)
def hyougen(S):
    S.go('/hyougen?r=kanyou', 1800); S.snap('start'); drill_loop(S, 11, 'q'); S.snap('kekka', full=True)


# ---- 読解 ----
def reader(text, layers=(1, 2, 3, 4, 5, 6)):
    def f(S):
        S.go(f'/read/texts/{text}', 1500); S.snap('hyouji', full=True)
        w = S.pg.locator('[data-token-id]')
        for k in (3, 11, 24):
            if w.count() > k: w.nth(k).click(timeout=8000, force=True); S.settle(500); S.snap(f'go{k}')
        S.pg.keyboard.press('Escape'); S.settle(200)
        for L in layers: S.go(f'/read/texts/{text}?layer={L}', 1000); S.snap(f'layer{L}')
        s = S.pg.locator('[data-shikibetsu-target]')
        for k in range(min(3, s.count())):
            s.nth(k).click(timeout=8000, force=True); S.settle(400)
            d = S.pg.locator('[role=dialog] button').filter(visible=True)
            for j in range(d.count()):
                if (d.nth(j).inner_text() or '').strip() not in ('×', '✕', '閉じる', ''): d.nth(j).click(); S.settle(400); break
            S.snap(f'shikibetsu{k + 1}'); S.pg.keyboard.press('Escape'); S.settle(200)
    return f
def reading_test_mata(text):
    """読解テストを3回続けて解く（先頭ばかり・全問正解・全問不正解）。前の回の結果や「先生に加わりました」が、次の回に残らない"""
    def ichi(S, pick):
        ans = {}
        for _ in range(60):
            o = S.pg.locator('button.w-full.text-left').filter(visible=True); n = o.count()
            if not n: break
            no = (S.pg.locator('span', has_text=re.compile(r'^問\d+$')).first.inner_text() or '').strip(); o.nth(pick(no, n)).click(); S.settle(500)
            o = S.pg.locator('button.w-full.text-left').filter(visible=True)
            for k in range(o.count()):
                if (o.nth(k).locator('span').first.inner_text() or '').strip() == '○': ans[no] = k
            b = S.pg.get_by_role('button', name='→').filter(visible=True); last = '結果' in b.last.inner_text(); b.last.click(); S.settle(600)
            if last: break
        S.settle(600); return ans
    def f(S):
        S.go(f'/read/texts/{text}/test?g=all', 1800); ans = ichi(S, lambda no, n: 0); S.snap('1kaime', full=True)
        S.tap('もう一度', 900); ichi(S, lambda no, n: ans[no]); S.snap('2kaime', full=True)
        S.tap('もう一度', 900); ichi(S, lambda no, n: (ans[no] + 1) % n); S.snap('3kaime', full=True)
    return f
def reading_test(text):
    def f(S):
        S.go(f'/read/texts/{text}/test', 1800); S.snap('bunrui', full=True)
        if not S.tap_if('全部まとめて', 900): S.tap_if('まとめて', 900)
        S.snap('q1')
        for q in range(40):
            o = S.pg.locator('button').filter(visible=True); c = [k for k in range(o.count()) if (o.nth(k).get_attribute('class') or '').find('text-left') >= 0 and o.nth(k).is_enabled()]
            if c: o.nth(c[q % len(c)]).click(); S.settle(500)
            if q < 3: S.snap(f'q{q + 1}-kotae')
            b = S.pg.get_by_role('button', name='→')
            if not b.count(): break
            last = '結果' in b.first.inner_text(); b.first.click(); S.settle(500)
            if last: break
        S.settle(500); S.snap('kekka', full=True)
    return f


# ---- 単語の一覧とカード ----
def vocab(S):
    S.go('/vocab', 1500); S.snap('ichiran')
    b = S.pg.locator('input').filter(visible=True)
    if b.count(): b.first.fill('をかし'); S.settle(500); S.snap('kensaku')
    S.go('/word/をかし', 1200); S.snap('card')
    for i in range(6):
        c = S.pg.locator('button').filter(visible=True); names = [(c.nth(k).inner_text() or '').strip() for k in range(c.count())]
        ks = [k for k, x in enumerate(names) if x and not any(w in x for w in ('戻', '要望', 'テーマ', 'クイズ', '←'))]
        if not ks: break
        c.nth(ks[0]).click(); S.settle(500)
    S.snap('card-subete', full=True)


# ---- 都 ----
def close_card(S):
    for c in ('閉じる', '説明を閉じる', '解説を閉じる', 'やめる', '都へ戻る'):
        if S.tap_if(c, 300): return
def kyoto(S):
    S.go('/kyoto', 3000); S.snap('chizu')
    for t in ('段階の一覧を開く', 'あゆみを見る', '図鑑', '家を建てる', 'わが家へ', '寺に住む', '宮仕え'):
        if S.seen(t): S.tap(t, 900); S.snap(t); close_card(S)
    for n, (x, y) in enumerate(((195, 420), (120, 330), (270, 520), (195, 250))):
        S.pg.mouse.click(x, y); S.settle(700); S.snap(f'osu{n + 1}'); close_card(S)
def ranking_page(S):
    S.go('/ranking', 1800); S.snap('konshu', full=True)
    for t in ('今月', '累計', '出世争い'):
        if S.tap_if(t, 500): S.snap(t, full=True)
    if S.tap_if('🪷 出家する', 500): S.snap('shukke-kakunin')
TABS = ['利用状況', '解答', '候補', '誤答', '教材', '範囲', '宿題', 'お試し', '要望', '頑張り', '段位', '先生']
def teacher_tabs(S):
    S.go('/teacher', 2000); S.snap('hiraku')
    b = S.pg.locator('button').filter(visible=True); names = []
    for k in range(min(b.count(), 16)):
        t = (b.nth(k).inner_text() or '').strip().split('\n')[0]
        if t and t not in names and not any(w in t for w in ('ログアウト', '削除', '消去', 'ホーム')): names.append(t)
    for n, t in enumerate(names[:13]):
        x = S.pg.get_by_role('button', name=t, exact=False).first
        if x.is_visible() and x.is_enabled(): x.click(); S.settle(800); S.snap(f'tab{n + 1}', full=True)
def static(path, full=True, ms=1500):
    def f(S): S.go(path, ms); S.snap('gamen', full=full)
    return f

ROUTES = ['/', '/texts', '/search', '/stats', '/read', '/read/reference', '/read/reference/jodoshi-keri', '/read/affixes', '/kanni', '/ranking', '/garden',
          '/read/grammar/list', '/tango-dojo', '/account', '/guest', '/read/grammar/reibun', '/read/grammar/reibun/quiz', '/read/grammar/review', '/read/vocab', '/teacher', '/test-grading',
          f"/texts/{T['chigo']}", f"/read/texts/{T['waka']}", f"/read/texts/{T['akuta']}/guide", f"/read/texts/{T['waka']}/guide", f"/read/texts/{T['akuta']}/print", f"/read/texts/{T['kiso']}/print?mode=yoko", '/kono-page-wa-nai']

def scenes():
    out = {}
    for p in ROUTES:
        n = p.strip('/').replace('/', '_').replace('?', '_').replace('=', '') or 'home'
        out['new-' + n] = (static(p), dict(store=BASE_STORE, db='new'))
        out['used-' + n] = (static(p), dict(store=USED_STORE, db='used'))
    for k in ('auto', 'word-meaning', 'sentence-meaning', 'blank-fill', 'meaning-writing'):
        out['quiz-' + k] = (word_quiz(k), dict(store=st(**{'kobun-wordQuizType': k and json.dumps(k)}), db='used'))
    out['kyou-no-bun'] = (today_quest, dict(store=st(**{'kobun-wordQuizType': json.dumps('word-meaning')}), db='used'))
    out['minaoshi'] = (review_back, dict(store=st(**{'kobun-wordQuizType': json.dumps('word-meaning')}), db='used'))
    for k in ('example-comprehension', 'true-false', 'context-writing'):
        out['tagi-' + k] = (polysemy(k), dict(store=st(**{'kobun-polysemyQuizType': json.dumps(k)}), db='used'))
    out['bunpou-kyou'] = (grammar_today, dict(store=USED_STORE, db='used')); out['bunpou-kyou-new'] = (grammar_today, dict(store=BASE_STORE, db='new'))
    for t in ('jodoshi-keri', 'doushi-yodan', 'joshi-setsuzoku'): out['tangen-' + t] = (grammar_topic(t), dict(store=USED_STORE, db='used'))
    for t in ('jodoshi-keri', 'keigo-sonkei'): out['lesson-' + t] = (lesson(t), dict(store=BASE_STORE, db='new'))
    out['manabihajime'] = (manabi, dict(store=BASE_STORE, db='new')); out['hyougen'] = (hyougen, dict(store=USED_STORE, db='used'))
    for k in ('chigo', 'akuta', 'waka'): out['yomu-' + k] = (reader(T[k]), dict(store=USED_STORE, db='used'))
    for k in ('hine', 'kazan'): out['yomu-test-' + k] = (reading_test(T[k]), dict(store=USED_STORE, db='used'))
    out['vocab'] = (vocab, dict(store=USED_STORE, db='used')); 
    for b, n in ((4, 'heijo'), (20, 'heian'), (32, 'hana')): out['kyoto-' + n] = (kyoto, dict(store={**USED_STORE, 'kobun:profile': json.dumps(PROFILE, ensure_ascii=False)}, db='used', api=student_api(b)))
    out['kyoto-shukke'] = (kyoto, dict(store={**USED_STORE, 'kobun.ranking.shukke': '1'}, db='used', api=student_api(20, True)))
    out['kyoto-sensei'] = (kyoto, dict(store=USED_STORE, db='used', api=viewer_api()))
    out['minna'] = (ranking_page, dict(store=USED_STORE, db='used', api=student_api())); out['minna-shukke'] = (ranking_page, dict(store=USED_STORE, db='used', api=student_api(20, True)))
    out['minna-sensei'] = (ranking_page, dict(store=USED_STORE, db='used', api=viewer_api()))
    out['home-touroku'] = (static('/'), dict(store={**USED_STORE, 'kobun:profile': json.dumps(PROFILE, ensure_ascii=False)}, db='used', api=student_api()))
    out['stats-touroku'] = (static('/stats'), dict(store={**USED_STORE, 'kobun:profile': json.dumps(PROFILE, ensure_ascii=False)}, db='used', api=student_api()))
    out['kyouin'] = (teacher_tabs, dict(store={**BASE_STORE, 'ADMIN_VIEW_TOKEN': 'dummy-token-for-test-000000'}, db='used', api={'teacher?listRecentAnswers': [], 'teacher?listCandidates': {'candidates': []}, 'textPublications': {'publications': []}}))
    W = dict(store=st(**{'kobun-wordQuizType': json.dumps('word-meaning')}), db='used')
    q = qids()
    out['nigate'] = (weak_quiz, W); out['url-qid'] = (url_quiz('/?qid=' + ','.join(q[3:7]) + '&back=/vocab'), W)
    out['url-category'] = (url_quiz('/?category=' + urllib.parse.quote('重要動詞')), W); out['url-chapter'] = (url_quiz('/?chapter=ch2&back=/stats'), W); out['url-tagi'] = (url_quiz('/?mode=polysemy'), W)
    out['url-shakyo'] = (url_quiz('/?mode=word&type=meaning-writing'), W); out['owatte-mata'] = (owatte_mata, W)
    for k in ('true-false', 'context-writing'): out['tagi-mata-' + k] = (tagi_mata(k), dict(store=st(**{'kobun-polysemyQuizType': json.dumps(k)}), db='used'))
    out['tagi-tsukurinaoshi'] = (tagi_tsukurinaoshi, dict(store=st(**{'kobun-polysemyQuizType': json.dumps('true-false'), 'kobun-pickMode': json.dumps('random')}), db='used'))
    out['bunpou-kyozai'] = (aux_page(f"/read/grammar?text={T['akuta']}"), dict(store=USED_STORE, db='used'))
    out['bunpou-fukushu'] = (aux_page('/read/grammar/review', hajime='復習を始める'), dict(store=USED_STORE, db='fukushu'))
    out['reibun-ichiran'] = (static('/read/grammar/reibun'), dict(store=USED_STORE, db='reibun')); out['reibun-quiz'] = (reibun_quiz, dict(store=USED_STORE, db='reibun'))
    out['otameshi'] = (guest, dict(store={**W['store'], 'kobun.guest': json.dumps({'v': 1})}, db='used'))
    ido = lambda n: {**USED_STORE, 'kobun:profile': json.dumps(PROFILE, ensure_ascii=False)}
    out['kyoto-fuda-tera'] = (kyoto_fuda_tera, dict(store={**USED_STORE, 'kobun.ranking.shukke': '1'}, db='used', api=student_api(20, True)))
    out['kyoto-fuda-ie'] = (kyoto_fuda_ie, dict(store={**ido('heian'), 'kobun.kyoto.home': json.dumps({'平城京': {'x': 2, 'y': 3}}, ensure_ascii=False)}, db='used', api=student_api(20)))
    out['yomu-tesuto-mata'] = (reading_test_mata(T['hine']), dict(store=USED_STORE, db='used'))
    for b, n in ((20, 'heian'), (4, 'heijo')): out['kyoto-fuda-' + n] = (kyoto_fuda, dict(store=ido(n), db='used', api=student_api(b)))
    # まだ登録していない端末（匿名）。登録必須の設定（VITE_AUTH_REQUIRED=1）のビルドでは、登録の画面へ送られる
    for p in ('/', '/stats', '/kyoto', '/read', '/ranking', f"/read/texts/{T['akuta']}", '/account', '/guest', '/teacher', '/kono-page-wa-nai'):
        out['mitouroku-' + (p.strip('/').replace('/', '_') or 'home')] = (static(p), dict(store=BASE_STORE, db='new', anon=True, api={'profile': {'registered': False}}))
    return out
DB = {'new': db_new, 'used': db_used, 'reibun': db_reibun, 'fukushu': db_fukushu}
