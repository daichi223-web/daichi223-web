/**
 * 表現のクイズ（/hyougen?r=<範囲>。2026-12-15）。単語の範囲のシートの「表現」から来る。
 * 出題と答え合わせは文法ドリルの部品（DrillSession）で、見せ方は単語クイズと同じ（wordLook。2026-12-16）。範囲・出し方・データは lib/quiz/hyougen.ts。
 * 上の範囲のボタンは単語クイズと同じ部品で、番号を選ぶと単語クイズへ戻る。
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import type { GrammarDrill } from "@/lib/kobun/types";
import { DrillSession, type DrillResult } from "@/components/grammar/DrillSession";
import { RangeBlockPicker } from "@/components/RangeBlockPicker";
import { QuizBackground } from "@/components/quiz/QuizBackground";
import { QUIZ_BACKGROUND_COLORS, useQuizBackground, useQuizBackgroundColor } from "@/lib/quizBackground";
import { EMPTY_SNAPSHOT, loadLearningSnapshot } from "@/lib/learningSnapshot";
import { STORAGE_KEYS } from "@/lib/storageKeys";
import { HYOUGEN_GROUPS, hyougenLabel, hyougenPath, hyougenUnits, loadHyougenDrills, nextHyougenRange, pickHyougen } from "@/lib/quiz/hyougen";

const PAPER = "color-mix(in srgb, var(--rw-paper) 92%, transparent)";
const BTN = "w-full min-h-[48px] rounded-xl border-2 px-4 py-2.5 text-[15px] font-black text-center";

export default function HyougenQuiz() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const range = params.get("r") ?? "";
  const units = hyougenUnits(range);
  const [pattern] = useQuizBackground();
  const [color] = useQuizBackgroundColor();

  const [round, setRound] = useState(0);
  const [quiz, setQuiz] = useState<{ key: string; drills: GrammarDrill[]; bank: GrammarDrill[] } | null>(null);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [failed, setFailed] = useState(false);
  const shown = useRef<{ range: string; ids: Set<string> }>({ range: "", ids: new Set() });

  const key = `${range}#${round}`;
  useEffect(() => {
    const ids = new Set(hyougenUnits(range).map((u) => u.id));
    if (!ids.size) return;
    let dead = false;
    setQuiz(null);
    setResult(null);
    setFailed(false);
    window.scrollTo({ top: 0 });
    // 学習の記録が読めなくても問題は出す（記録なしとして）
    Promise.all([loadHyougenDrills(), loadLearningSnapshot().catch(() => EMPTY_SNAPSHOT)])
      .then(([all, snap]) => {
        if (dead) return;
        const bank = all.filter((d) => ids.has(d.topicId));
        if (shown.current.range !== range) shown.current = { range, ids: new Set() };
        const drills = pickHyougen(bank, snap, { exclude: shown.current.ids });
        shown.current.ids = new Set(drills.map((d) => d.id));
        setQuiz({ key, drills, bank });
      })
      .catch(() => {
        if (!dead) setFailed(true);
      });
    return () => {
      dead = true;
    };
  }, [range, key]);

  if (!units.length) return <Navigate to={hyougenPath(HYOUGEN_GROUPS[0].id)} replace />;

  const next = nextHyougenRange(range);
  const toWords = (r: { from?: number; to?: number }) => {
    try {
      localStorage.setItem(STORAGE_KEYS.wordRange, JSON.stringify(r));
    } catch {
      /* 端末に書けないときは、前の範囲のまま単語クイズへ */
    }
    navigate("/?mode=word");
  };

  return (
    <div className="min-h-dvh" style={{ background: QUIZ_BACKGROUND_COLORS[color]?.bg ?? "var(--rw-bg)" }}>
      <QuizBackground pattern={pattern} color={color} />
      <div className="relative z-[1] w-full max-w-2xl mx-auto px-3 pt-2 pb-3">
        <div className="rounded-2xl border border-rw-rule px-3 pt-1 pb-2 mb-2 shadow-sm" style={{ background: PAPER }}>
          <div className="flex items-center justify-between h-9">
            <Link to="/" className="text-xs font-bold text-rw-ink-soft py-2 pr-3">← ホーム</Link>
            <Link to="/?mode=word" className="text-xs font-bold text-rw-ink-soft py-2 pl-3">単語クイズ</Link>
          </div>
          <RangeBlockPicker value={{}} onChange={toWords} hyougen={range} onPickHyougen={(r) => navigate(hyougenPath(r), { replace: true })} />
        </div>

        <div className="rounded-2xl border border-rw-rule p-3 shadow-sm" style={{ background: `color-mix(in srgb, color-mix(in srgb, ${QUIZ_BACKGROUND_COLORS[color]?.bg ?? "var(--rw-bg)"} 65%, var(--rw-paper)) 92%, transparent)` }}>
          {failed ? (
            <div className="py-16 text-center">
              <p className="text-sm font-bold text-rw-ink">読み込めませんでした</p>
              <button type="button" onClick={() => setRound((n) => n + 1)} className="mt-3 min-h-[44px] px-5 rounded-xl border-2 border-rw-rule bg-rw-paper text-sm font-black text-rw-ink">もう一度</button>
            </div>
          ) : !quiz || quiz.key !== key ? (
            <p className="py-16 text-center text-sm text-rw-ink-soft" role="status">読み込み中…</p>
          ) : !result ? (
            <DrillSession key={quiz.key} drills={quiz.drills} supportBank={quiz.bank} route="hyougen" wordLook onComplete={(r) => { setResult(r); window.scrollTo({ top: 0 }); }} />
          ) : (
            <div className="py-6 text-center" data-testid="hyougen-result">
              <p className="text-sm font-bold text-rw-ink-soft">{hyougenLabel(range)}</p>
              <p className="mt-1 text-4xl font-black text-rw-ink">{result.correct}<span className="text-xl"> / {result.total}</span></p>
              {!!result.saveFailed && <p role="alert" className="mt-2 text-xs text-rw-primary">{result.saveFailed}問の記録を保存できませんでした。通信を確認してください。</p>}
              <div className="mt-6 max-w-sm mx-auto space-y-2.5">
                <button type="button" onClick={() => setRound((n) => n + 1)} className={`${BTN} border-rw-primary bg-rw-primary text-rw-paper`}>この範囲をもう10問</button>
                {next && <button type="button" onClick={() => navigate(hyougenPath(next), { replace: true })} className={`${BTN} border-rw-rule bg-rw-paper text-rw-ink`}>次の範囲へ（{hyougenLabel(next)}）</button>}
                <Link to="/" className={`${BTN} block border-transparent text-rw-ink-soft`}>ホームへ</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
