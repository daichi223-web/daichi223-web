/**
 * ホームの「みんなの平城京」→「みんなの平安京」の1行（2026-12-15 ユーザー指示「みんなの頑張りをホームに出すのはどうか？」
 * 「競争をあおりすぎる？」「みんなの頑張りで京都が発展していくことにしようか」「学年ごとのコホート作る」「人数も必要にしたい」
 * 「登録者の割合で」「みんなの平城京から遷都することにしよう。平城京できたら平安京へ」）。
 *
 * 比べる形にしない：順位・ほかの人の数は出さず、代（同じ学校・同じ入学年度）みんなで造っている段階と残り、自分の今週の数だけ。
 * 先生（「先生には見えない？」「みたい。」）には、自分の学校の1〜3年の代を1行ずつ（今週の数の代わりに学年）。
 * 押すと「みんなの頑張り」（/ranking）。段階の決まりは lib/kyoto.ts、読み込みは lib/ranking.ts の fetchHomeSummary。
 * 前に読んだ控えをすぐ出し、2分を過ぎていれば裏で読み直す。お試しの端末・出せない端末（未登録・学年の無い登録）には出さない。
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HOME_SUMMARY_REFRESH_MS, fetchHomeSummary, readHomeSummary, type HomeSummary } from '@/lib/ranking';
import { KYOTO_STAGES, kyotoCapital, kyotoLine, kyotoView, type KyotoTally } from '@/lib/kyoto';
import { isGuest } from '@/lib/guest';

function Row({ kyoto, right }: { kyoto: KyotoTally; right: { label: string; value: string } }) {
  const view = kyotoView(kyoto);
  const line = kyotoLine(view);
  const step = Math.min(view.built + 1, KYOTO_STAGES.length);
  return (
    <Link
      to="/ranking"
      data-testid="home-kyoto"
      className="block bg-rw-paper border border-rw-rule rounded-2xl px-4 py-3 mb-2.5 hover:border-rw-ink-soft transition no-underline text-rw-ink"
      style={{ textDecoration: 'none' }}
    >
      <div className="flex items-center gap-3">
        <span className="text-xl" aria-hidden>
          🏯
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] font-black text-rw-ink-soft tracking-wider">
            みんなの{kyotoCapital(view)}（{step}/{KYOTO_STAGES.length}）
          </span>
          <span className="block font-black text-rw-ink tracking-tight leading-snug">{line.head}</span>
          {line.lack && <span className="block text-[11px] font-bold text-rw-ink-soft leading-snug">{line.lack}</span>}
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[10px] font-bold text-rw-ink-soft">{right.label}</span>
          <span className="block text-[13px] font-black text-rw-ink">{right.value}</span>
        </span>
        <span className="text-rw-ink-soft text-sm" aria-hidden>
          ▸
        </span>
      </div>
    </Link>
  );
}

export function HomeKyotoRow() {
  const off = isGuest();
  const [summary, setSummary] = useState<HomeSummary | null>(() => (off ? null : readHomeSummary()?.summary ?? null));

  useEffect(() => {
    if (off) return;
    const cached = readHomeSummary();
    // 控えが新しいうちは読み直さない（出せない端末の印は readHomeSummary が1時間だけ返す）
    if (cached && (cached.summary === null || Date.now() - cached.at < HOME_SUMMARY_REFRESH_MS)) return;
    let alive = true;
    fetchHomeSummary()
      .then((s) => {
        if (alive) setSummary(s);
      })
      .catch(() => {
        // 読めないときは控えのまま（控えも無ければ出さない）
      });
    return () => {
      alive = false;
    };
  }, [off]);

  if (!summary) return null;
  if (summary.kind === 'teacher') {
    if (summary.cohorts.length === 0) return null;
    return (
      <>
        {summary.cohorts.map((c) => (
          <Row key={c.entryYear} kyoto={c.kyoto} right={{ label: `${c.entryYear}年度入学`, value: `${c.grade}年` }} />
        ))}
      </>
    );
  }
  return <Row kyoto={summary.kyoto} right={{ label: '今週のあなた', value: `${summary.week.toLocaleString('ja-JP')}問` }} />;
}

export default HomeKyotoRow;
