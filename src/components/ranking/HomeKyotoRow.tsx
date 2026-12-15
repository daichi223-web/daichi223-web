/**
 * ホームの「みんなの平城京」→「みんなの平安京」の1行（2026-12-15 ユーザー指示「みんなの頑張りをホームに出すのはどうか？」
 * 「競争をあおりすぎる？」「みんなの頑張りで京都が発展していくことにしようか」「学年ごとのコホート作る」「人数も必要にしたい」
 * 「登録者の割合で」「みんなの平城京から遷都することにしよう。平城京できたら平安京へ」）。
 *
 * 比べる形にしない：順位・ほかの人の数は出さず、代（同じ学校・同じ入学年度）みんなで造っている段階と残り、自分の今週の数だけ。
 * 先生（「先生には見えない？」「みたい。」）には、自分の学校の1〜3年の代のうち1つ（「先生は並べてではなくて選んで表示」）。
 * 上の学年の札で選び、端末が覚える（lib/ranking.ts の pickHomeCohort）。今週の数の代わりに入学年度と学年。
 * 押すと「みんなの頑張り」（/ranking）。段階の決まりは lib/kyoto.ts、読み込みは lib/ranking.ts の fetchHomeSummary。
 * 前に読んだ控えをすぐ出し、2分を過ぎていれば裏で読み直す。お試しの端末・出せない端末（未登録・学年の無い登録）には出さない。
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  HOME_SUMMARY_REFRESH_MS,
  fetchHomeSummary,
  pickHomeCohort,
  readHomeCohortChoice,
  readHomeSummary,
  writeHomeCohortChoice,
  type HomeCohort,
  type HomeSummary,
} from "@/lib/ranking";
import {
  KYOTO_STAGES,
  kyotoCapital,
  kyotoLine,
  kyotoView,
  type KyotoTally,
} from "@/lib/kyoto";
import { isGuest } from "@/lib/guest";

/** 先生の学年の札（押すとその代に替える。行のリンクの外に置く） */
function CohortTabs({
  cohorts,
  current,
  onPick,
}: {
  cohorts: readonly HomeCohort[];
  current: number;
  onPick: (entryYear: number) => void;
}) {
  const list = [...cohorts].sort((a, b) => a.grade - b.grade);
  return (
    <div
      className="flex gap-1.5 px-4 pt-2.5"
      role="group"
      aria-label="学年を選ぶ"
    >
      {list.map((c) => {
        const on = c.entryYear === current;
        return (
          <button
            key={c.entryYear}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(c.entryYear)}
            className="min-w-[3.25rem] min-h-[32px] px-2.5 rounded-full border-2 text-[12px] font-black"
            style={
              on
                ? {
                    borderColor: "var(--rw-primary)",
                    background: "var(--rw-primary)",
                    color: "var(--rw-paper)",
                  }
                : { borderColor: "var(--rw-rule)", color: "var(--rw-ink-soft)" }
            }
          >
            {c.grade}年
          </button>
        );
      })}
    </div>
  );
}

function Row({
  kyoto,
  right,
  top,
}: {
  kyoto: KyotoTally;
  right: { label: string; value: string };
  top?: ReactNode;
}) {
  const view = kyotoView(kyoto);
  const line = kyotoLine(view);
  const step = Math.min(view.built + 1, KYOTO_STAGES.length);
  return (
    <div
      data-testid="home-kyoto"
      className="bg-rw-paper border border-rw-rule rounded-2xl mb-2.5 hover:border-rw-ink-soft transition"
    >
      {top}
      <Link
        to="/ranking"
        className="block px-4 py-3 no-underline text-rw-ink"
        style={{ textDecoration: "none" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-xl" aria-hidden>
            🏯
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[10px] font-black text-rw-ink-soft tracking-wider">
              みんなの{kyotoCapital(view)}（{step}/{KYOTO_STAGES.length}）
            </span>
            <span className="block font-black text-rw-ink tracking-tight leading-snug">
              {line.head}
            </span>
            {line.lack && (
              <span className="block text-[11px] font-bold text-rw-ink-soft leading-snug">
                {line.lack}
              </span>
            )}
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-[10px] font-bold text-rw-ink-soft">
              {right.label}
            </span>
            <span className="block text-[13px] font-black text-rw-ink">
              {right.value}
            </span>
          </span>
          <span className="text-rw-ink-soft text-sm" aria-hidden>
            ▸
          </span>
        </div>
      </Link>
    </div>
  );
}

export function HomeKyotoRow() {
  const off = isGuest();
  const [summary, setSummary] = useState<HomeSummary | null>(() =>
    off ? null : (readHomeSummary()?.summary ?? null),
  );
  const [chosen, setChosen] = useState<number | null>(() =>
    readHomeCohortChoice(),
  );

  useEffect(() => {
    if (off) return;
    const cached = readHomeSummary();
    // 控えが新しいうちは読み直さない（出せない端末の印は readHomeSummary が1時間だけ返す）
    if (
      cached &&
      (cached.summary === null ||
        Date.now() - cached.at < HOME_SUMMARY_REFRESH_MS)
    )
      return;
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
  if (summary.kind === "teacher") {
    const c = pickHomeCohort(summary.cohorts, chosen, summary.myGrade);
    if (!c) return null;
    const pick = (y: number) => {
      setChosen(y);
      writeHomeCohortChoice(y);
    };
    return (
      <Row
        kyoto={c.kyoto}
        right={{ label: `${c.entryYear}年度入学`, value: `${c.grade}年` }}
        top={
          summary.cohorts.length > 1 ? (
            <CohortTabs
              cohorts={summary.cohorts}
              current={c.entryYear}
              onPick={pick}
            />
          ) : undefined
        }
      />
    );
  }
  return (
    <Row
      kyoto={summary.kyoto}
      right={{
        label: "今週のあなた",
        value: `${summary.week.toLocaleString("ja-JP")}問`,
      }}
    />
  );
}

export default HomeKyotoRow;
