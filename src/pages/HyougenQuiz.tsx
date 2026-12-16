/**
 * 表現のクイズ（/hyougen?r=<範囲>。2026-12-15）。単語の範囲のシートの「表現」から来る。
 * 出題と答え合わせは文法ドリルの部品（DrillSession）で、見せ方は単語クイズと同じ（2026-12-16 ユーザー指示「単語に合わせて」）。範囲・出し方・データは lib/quiz/hyougen.ts。
 * 上のボタンの列・タブ・設定欄も単語クイズと同じ部品。タブか番号の範囲を選ぶと単語クイズへ移る。
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import type { GrammarDrill } from "@/lib/kobun/types";
import { DrillSession, type DrillResult } from "@/components/grammar/DrillSession";
import { RangeBlockPicker } from "@/components/RangeBlockPicker";
import { NumQuestionsField, QuizModeTabs } from "@/components/quiz/QuizSettingsPanel";
import { QuizToolbar } from "@/components/quiz/QuizToolbar";
import ReiwaThemePicker from "@/theme/ReiwaThemePicker";
import { hasAdminSession } from "@/lib/adminSession";
import { QuizBackground } from "@/components/quiz/QuizBackground";
import { QUIZ_BACKGROUND_COLORS, useQuizBackground, useQuizBackgroundColor } from "@/lib/quizBackground";
import { EMPTY_SNAPSHOT, loadLearningSnapshot } from "@/lib/learningSnapshot";
import { STORAGE_KEYS } from "@/lib/storageKeys";
import { HYOUGEN_GROUPS, HYOUGEN_SIZE, hyougenLabel, hyougenPath, hyougenUnits, loadHyougenDrills, nextHyougenRange, pickHyougen } from "@/lib/quiz/hyougen";

/** 単語クイズの番号の範囲（「範囲」のボタンに出す。読めなければ全部） */
function readWordRange(): { from?: number; to?: number } {
  try {
    const r = JSON.parse(localStorage.getItem(STORAGE_KEYS.wordRange) ?? "null");
    return r && typeof r === "object" ? { from: Number(r.from) || undefined, to: Number(r.to) || undefined } : { from: 1, to: 50 };
  } catch {
    return {};
  }
}
const BTN = "w-full min-h-[48px] rounded-xl border-2 px-4 py-2.5 text-[15px] font-black text-center";

export default function HyougenQuiz() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const range = params.get("r") ?? "";
  const units = hyougenUnits(range);
  const [pattern] = useQuizBackground();
  const [color] = useQuizBackgroundColor();

  const [round, setRound] = useState(0);
  const [size, setSize] = useState(HYOUGEN_SIZE);
  const [themeOpen, setThemeOpen] = useState(false);
  const [wordRange] = useState(readWordRange);
  const [quiz, setQuiz] = useState<{ key: string; drills: GrammarDrill[]; bank: GrammarDrill[] } | null>(null);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [failed, setFailed] = useState(false);
  const shown = useRef<{ range: string; ids: Set<string> }>({ range: "", ids: new Set() });

  const key = `${range}#${round}#${size}`;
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
        const drills = pickHyougen(bank, snap, { size, exclude: shown.current.ids });
        shown.current.ids = new Set(drills.map((d) => d.id));
        setQuiz({ key, drills, bank });
      })
      .catch(() => {
        if (!dead) setFailed(true);
      });
    return () => {
      dead = true;
    };
  }, [range, size, key]);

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
      <QuizToolbar
        showHome={false}
        returnTo={null}
        searchLemma=""
        showTeacher={hasAdminSession()}
        onReturn={navigate}
        onHome={() => navigate("/")}
        onOpenTheme={() => setThemeOpen(true)}
        onOpenIndex={() => navigate("/vocab")}
      />
      <ReiwaThemePicker open={themeOpen} onClose={() => setThemeOpen(false)} />
      <div className="quiz-big relative z-[1] max-w-2xl mx-auto p-3 md:p-6 pt-16 md:pt-6">
        <QuizModeTabs current="word" onSelect={(mode) => navigate(`/?mode=${mode}`)} />
        <div className="bg-rw-paper p-3 rounded-b-2xl shadow-sm border-x border-b border-rw-rule mb-2">
          <div className="grid grid-cols-2 gap-2">
            <NumQuestionsField value={size} onChange={setSize} defaultValue={HYOUGEN_SIZE} />
            <RangeBlockPicker value={wordRange} onChange={toWords} hyougen={range} onPickHyougen={(r) => navigate(hyougenPath(r), { replace: true })} />
          </div>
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
            <DrillSession key={quiz.key} drills={quiz.drills} supportBank={quiz.bank} route="hyougen" onComplete={(r) => { setResult(r); window.scrollTo({ top: 0 }); }} />
          ) : (
            <div className="py-6 text-center" data-testid="hyougen-result">
              <p className="text-sm font-bold text-rw-ink-soft">{hyougenLabel(range)}</p>
              <p className="mt-1 text-4xl font-black text-rw-ink">{result.correct}<span className="text-xl"> / {result.total}</span></p>
              {!!result.saveFailed && <p role="alert" className="mt-2 text-xs text-rw-primary">{result.saveFailed}問の記録を保存できませんでした。通信を確認してください。</p>}
              <div className="mt-6 max-w-sm mx-auto space-y-2.5">
                <button type="button" onClick={() => setRound((n) => n + 1)} className={`${BTN} border-rw-primary bg-rw-primary text-rw-paper`}>この範囲をもう{size}問</button>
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
