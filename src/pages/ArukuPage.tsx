import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { hasAdminSession } from '@/lib/adminSession';
import { ArukuDenied, arukuIchiran, arukuYomu, type ArukuItem, type SenseiHeaders } from '@/lib/aruku';
import { fetchStaffStatus, ownerHeaders, staffHeaders, teacherEntryOf } from '@/lib/staffAccess';

// 先生だけが見られる「清涼殿・東三条殿を歩く」（/teacher/aruku）。設計 = docs/aruku.md
// リンクは管理画面（/teacher）にだけ置く（2026-12-30 ユーザー指示「管理画面にリンクを入れたい」）。生徒の画面には置かない。
// 中身は、API が先生のログインを確かめてから返す。ログインが無ければ、教員ログインの欄を出す。

const LoginForm = lazy(() => import('./Teacher').then((m) => ({ default: m.LoginForm })));

type View = 'checking' | 'login' | 'invite' | 'error' | { items: ArukuItem[]; h: SenseiHeaders };

const adminHeaders: SenseiHeaders = async () => {
  const h: Record<string, string> = {};
  const t = localStorage.getItem('ADMIN_VIEW_TOKEN');
  if (t) h['x-admin-token'] = t;
  return h;
};

/** 全校の人（共通のログイン）→ 招待された学校の先生、の順に確かめる（/teacher の入口と同じ） */
async function hairu(): Promise<View> {
  const yomu = async (h: SenseiHeaders): Promise<View | null> => {
    try {
      return { items: await arukuIchiran(h), h };
    } catch (e) {
      return e instanceof ArukuDenied ? null : 'error';
    }
  };
  if (hasAdminSession()) {
    const v = await yomu(adminHeaders);
    if (v) return v;
  }
  const st = await fetchStaffStatus().catch(() => null);
  const to = teacherEntryOf(st, { asStaff: false, adminSession: false });
  if (to === 'ownerAccount') return (await yomu(ownerHeaders)) ?? 'error';
  if (typeof to === 'object') return (await yomu(staffHeaders)) ?? 'invite';
  if (st?.failed) return 'error';
  return to === 'invite' ? 'invite' : 'login';
}

export default function ArukuPage() {
  const { id } = useParams();
  const [view, setView] = useState<View>('checking');
  useEffect(() => {
    if (view !== 'checking') return;
    let stale = false;
    void hairu().then((v) => {
      if (!stale) setView(v);
    });
    return () => {
      stale = true;
    };
  }, [view]);

  if (view === 'checking') return <Osirase text="読み込み中…" />;
  if (view === 'login')
    return (
      <Suspense fallback={<Osirase text="読み込み中…" />}>
        <LoginForm onLogin={() => setView('checking')} />
      </Suspense>
    );
  if (view === 'invite') return <Osirase text="この画面を見るには、管理画面の招待が必要です。" modoru="/teacher" />;
  if (view === 'error') return <Osirase text="開けませんでした。通信の状態を確かめてください。" onRetry={() => setView('checking')} modoru="/teacher" />;

  const item = view.items.find((i) => i.id === id);
  if (item) return <Miru key={item.id} item={item} h={view.h} />;
  return (
    <div className="min-h-dvh bg-rw-bg text-rw-ink px-4 py-8">
      <div className="mx-auto max-w-md space-y-3">
        <Modoru to={view.h === staffHeaders ? '/teacher?staff=1' : '/teacher'} text="管理画面へ" />
        {view.items.map((i) => (
          <Link
            key={i.id}
            to={`/teacher/aruku/${i.id}`}
            className="block rounded-2xl border-2 border-rw-ink bg-rw-paper px-5 py-5 text-[17px] font-black text-rw-ink no-underline"
          >
            {i.na}
          </Link>
        ))}
      </div>
    </div>
  );
}

function Modoru({ to, text }: { to: string; text: string }) {
  return (
    <Link to={to} className="inline-flex min-h-[44px] items-center rounded-lg border border-rw-rule bg-rw-paper px-4 font-medium text-rw-ink no-underline">
      ← {text}
    </Link>
  );
}

/**
 * 作品の上の帯（#bar）の左はしに「戻る」を足す。作品は同じ置き場所の blob なので、中に触れる。
 * 幅の狭い画面では、「歩く／空から」のうち、いま選んでいる方を隠して場所を空ける。
 */
function modoruIreru(doc: Document | null | undefined, onBack: () => void): boolean {
  const bar = doc?.querySelector('#bar');
  if (!doc || !bar) return false;
  const b = doc.createElement('button');
  b.type = 'button';
  b.id = 'modoru';
  b.textContent = '戻る';
  b.setAttribute('aria-label', '作品の一覧へ戻る');
  b.onclick = onBack;
  const st = doc.createElement('style');
  st.textContent =
    '#modoru{flex:none;visibility:visible;white-space:nowrap}@media(max-width:480px){#bar .sw button[aria-pressed=true]{display:none}#bar .sw button{border:1px solid var(--line);border-radius:3px}}';
  doc.head.append(st);
  bar.prepend(b);
  return true;
}

function Osirase({ text, onRetry, modoru }: { text: string; onRetry?: () => void; modoru?: string }) {
  return (
    <div className="min-h-dvh bg-rw-bg text-rw-ink flex flex-col items-center justify-center gap-4 px-6 text-center">
      <p role="status">{text}</p>
      {modoru && <Modoru to={modoru} text="戻る" />}
      {onRetry && (
        <button type="button" onClick={onRetry} className="min-h-[44px] rounded-xl border-2 border-rw-ink bg-rw-primary px-6 font-black text-white">
          もう一度
        </button>
      )}
    </div>
  );
}

/** 1つを画面いっぱいに出す。「戻る」で一覧へ */
function Miru({ item, h }: { item: ArukuItem; h: SenseiHeaders }) {
  const [url, setUrl] = useState<string | null>(null);
  const [susumi, setSusumi] = useState(0);
  const [ng, setNg] = useState(false);
  const [kai, setKai] = useState(0);
  const [soto, setSoto] = useState(false); // 帯に足せなかったとき、外側に「戻る」を出す
  const navigate = useNavigate();
  useEffect(() => {
    const ac = new AbortController();
    let u: string | null = null;
    setNg(false);
    setSusumi(0);
    arukuYomu(item, h, (x) => !ac.signal.aborted && setSusumi(x), ac.signal).then(
      (b) => {
        if (!ac.signal.aborted) setUrl((u = URL.createObjectURL(b)));
      },
      () => {
        if (!ac.signal.aborted) setNg(true);
      },
    );
    return () => {
      ac.abort();
      if (u) URL.revokeObjectURL(u);
    };
  }, [item, h, kai]);

  if (ng) return <Osirase text="開けませんでした。通信の状態を確かめてください。" onRetry={() => setKai((k) => k + 1)} modoru="/teacher/aruku" />;
  if (!url) return <Osirase text={`読み込み中… ${Math.floor(susumi * 100)}%`} modoru="/teacher/aruku" />;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#2a2723]"
      style={{ padding: 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' }}
    >
      <iframe
        src={url}
        title={item.na}
        className="block h-full w-full border-0"
        onLoad={(e) => {
          const f = e.currentTarget;
          setSoto(!modoruIreru(f.contentDocument, () => navigate('/teacher/aruku', { replace: true })));
          f.contentWindow?.focus();
        }}
      />
      {soto && (
        <div className="absolute left-3 top-3">
          <Modoru to="/teacher/aruku" text="戻る" />
        </div>
      )}
    </div>
  );
}
