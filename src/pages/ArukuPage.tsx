import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { hasAdminSession } from '@/lib/adminSession';
import { ArukuDenied, arukuIchiran, arukuYomu, type ArukuItem, type SenseiHeaders } from '@/lib/aruku';
import { fetchStaffStatus, staffHeaders, teacherEntryOf } from '@/lib/staffAccess';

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
  if (view === 'invite') return <Osirase text="この画面を見るには、管理画面の招待が必要です。" />;
  if (view === 'error') return <Osirase text="開けませんでした。通信の状態を確かめてください。" onRetry={() => setView('checking')} />;

  const item = view.items.find((i) => i.id === id);
  if (item) return <Miru key={item.id} item={item} h={view.h} />;
  return (
    <div className="min-h-dvh bg-rw-bg text-rw-ink px-4 py-8">
      <div className="mx-auto max-w-md space-y-3">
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

function Osirase({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="min-h-dvh bg-rw-bg text-rw-ink flex flex-col items-center justify-center gap-4 px-6 text-center">
      <p role="status">{text}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="min-h-[44px] rounded-xl border-2 border-rw-ink bg-rw-primary px-6 font-black text-white">
          もう一度
        </button>
      )}
    </div>
  );
}

/** 1つを画面いっぱいに出す。戻るのはブラウザの「戻る」 */
function Miru({ item, h }: { item: ArukuItem; h: SenseiHeaders }) {
  const [url, setUrl] = useState<string | null>(null);
  const [susumi, setSusumi] = useState(0);
  const [ng, setNg] = useState(false);
  const [kai, setKai] = useState(0);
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

  if (ng) return <Osirase text="開けませんでした。通信の状態を確かめてください。" onRetry={() => setKai((k) => k + 1)} />;
  if (!url) return <Osirase text={`読み込み中… ${Math.floor(susumi * 100)}%`} />;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#2a2723]"
      style={{ padding: 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' }}
    >
      <iframe src={url} title={item.na} className="block h-full w-full border-0" onLoad={(e) => e.currentTarget.contentWindow?.focus()} />
    </div>
  );
}
