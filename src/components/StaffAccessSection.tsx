import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { acceptStaffInvite, clearInvite, fetchStaffStatus, readInvite } from '@/lib/staffAccess';
import { isTeacherEmail, schoolLabel } from '@/lib/schools';

/** /account の「管理画面」の欄。招待を受け取る・管理画面を開く。どちらも無い人には何も出さない */
export default function StaffAccessSection({ email }: { email: string | null }) {
  const [invite, setInvite] = useState(readInvite);
  const [cohort, setCohort] = useState<string | null>(null);
  const [owner, setOwner] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const teacher = !!email && isTeacherEmail(email);

  useEffect(() => {
    let stale = false;
    setCohort(null);
    setOwner(false);
    setError(null);
    if (teacher) void fetchStaffStatus().then((st) => { if (!stale) { setCohort(st.cohort); setOwner(!!st.owner); } }, () => {});
    return () => { stale = true; };
  }, [email, teacher]);

  const finish = () => { clearInvite(); setInvite(null); };
  const accept = async () => {
    if (!invite) return;
    setBusy(true); setError(null);
    try {
      setCohort(await acceptStaffInvite(invite));
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  if (!invite && !cohort && !owner) return null;
  return (
    <section className="bg-rw-paper border-2 border-rw-ink rounded-2xl p-4 mb-4">
      <h2 className="text-sm font-black text-rw-ink mb-1.5">{invite ? '管理画面への招待' : owner ? '全校の管理画面' : `${schoolLabel(cohort!)}の管理画面`}</h2>
      {invite && !teacher && (
        <p className="text-[13px] text-rw-ink font-semibold leading-relaxed">
          {email ? 'いまのアカウントは先生用ではありません。ログアウトして、' : '下の「登録する」か「ログイン」で、'}先生のメール（@spec.ed.jp）のアカウントに入ってください。
        </p>
      )}
      {invite && teacher && (
        <>
          <p className="text-[13px] text-rw-ink font-semibold leading-relaxed mb-2.5">
            <span className="font-black">{email}</span> で管理画面を使えるようにします。リンクは1回だけ使えます。
          </p>
          <div className="flex gap-2">
            <button onClick={() => void accept()} disabled={busy} className="flex-1 rounded-xl py-2.5 text-[14px] font-black text-rw-paper disabled:opacity-60" style={{ background: 'var(--rw-accent)' }}>
              {busy ? '処理中…' : '招待を受け取る'}
            </button>
            <button onClick={finish} disabled={busy} className="rounded-xl px-4 py-2.5 text-[13px] font-bold border border-rw-rule text-rw-ink-soft">やめる</button>
          </div>
        </>
      )}
      {error && <p className="mt-2 text-[12.5px] font-bold" style={{ color: 'var(--rw-ng)' }}>{error}</p>}
      {(owner || cohort) && !invite && (
        <Link to={owner ? '/teacher' : '/teacher?staff=1'} className="block text-center rounded-xl py-3 text-[15px] font-black text-rw-paper no-underline" style={{ background: 'var(--rw-accent)' }}>
          管理画面を開く
        </Link>
      )}
    </section>
  );
}
