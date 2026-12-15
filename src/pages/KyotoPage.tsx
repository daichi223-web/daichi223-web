/**
 * みんなの都の地図（/kyoto。2026-12-15 ユーザー指示「どんどん完成していく地図」「町を作る系のゲームを参考にして」→ 斜め見下ろしの試作に「いい感じ」）。
 * 代（同じ学校・同じ入学年度）の正解数で平城京 → 平安京が育つ。入口はホームの「みんなの平城京」の行。順位・ほかの人の数・名前は出さない。
 * - 条件の2つを建設の言葉で見せる：問題数＝材木（1問正解で1本）、each 問に届いた人＝大工。段階の決まりは lib/kyoto.ts
 * - 「建設ゲームみたいに単語をとくと材料がたまるようにできる？」「人が働き始める時間に材料を消費して建設始める」「たまった材料は、一日で消費して建築する」
 *   「現実の時間とリンクさせて」：前の日の出から今日の日の出までにみんなが正解した数が今日の材木で、日の出から日の入りまでに使い切る
 *   （lib/kyoto.ts の kyotoNow）。時刻は今の時刻を当時の言い方で出し、日の出・日の入りは『延喜式』の表（lib/jikoku.ts）。夜に開けば夜の都が見える
 * - 段階が完成したら知らせる（見ていない間の完成も1回だけ。見終えた段階の数は端末が覚える）
 * - 「朱雀門とか、唐招提寺とか、タップすると説明出るようにしたい」：名札・建物・まだの雲・朱雀大路を押すと、下の札が説明に替わる（lib/miyako/guide.ts）
 * - 平安京へ移ったあとも、でき上がった平城京を見られる
 * 描画は lib/miyako/（art＝絵の部品、world＝置き場所、scene＝canvas と指の動き）。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CohortTabs } from "@/components/ranking/HomeKyotoRow";
import { FaceAvatar } from "@/components/noble/FaceAvatar";
import { useHomeSummary } from "@/hooks/useHomeSummary";
import { useChatTeacher } from "@/lib/chatTeacher";
import { usePortraitTone } from "@/lib/portraitTone";
import { TEACHERS, hasTeacherExpression, teacherImage } from "@/lib/teachers";
import {
  pickHomeCohort,
  readHomeCohortChoice,
  readKyotoSeen,
  writeHomeCohortChoice,
  writeKyotoSeen,
} from "@/lib/ranking";
import {
  KYOTO_STAGES,
  kyotoCapital,
  kyotoLine,
  kyotoNow,
  kyotoProgress,
  totalNeeded,
  type KyotoCapital,
  type KyotoStage,
  type KyotoTally,
  type KyotoView,
} from "@/lib/kyoto";
import { hourJst, jikoku, sunHours, sunrises } from "@/lib/jikoku";
import { MiyakoScene, drawSite, type Clock } from "@/lib/miyako/scene";
import { guideOf } from "@/lib/miyako/guide";
import { CAPS, SITES, siteOfStage, type WorldState } from "@/lib/miyako/world";

const SERIF = { fontFamily: '"Noto Serif JP", "Yu Mincho", serif' };
const KIN = "#cfa548";
const SHU = "#b94a33";
const n = (x: number) => x.toLocaleString("ja-JP");
/** 7.05 → 7:03 */
const hhmm = (h: number) => {
  const m = Math.floor(h * 60 + 1e-6);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
/** 時計と進みを進める間隔 */
const TICK_MS = 15e3;

export default function KyotoPage() {
  const { summary, state, reload } = useHomeSummary();
  const [chosen, setChosen] = useState<number | null>(() =>
    readHomeCohortChoice(),
  );

  if (!summary) {
    return (
      <Message>
        {state === "loading" && <p>都の様子を見に行っています…</p>}
        {state === "none" && (
          <p>都づくりは、学校と学年を登録した人が参加できます。</p>
        )}
        {state === "error" && (
          <>
            <p>読み込めませんでした。時間をおいてもう一度開いてください。</p>
            <button
              type="button"
              onClick={reload}
              className="mt-3 px-4 py-2 rounded-full border-2 border-rw-rule text-sm font-bold"
            >
              もう一度
            </button>
          </>
        )}
      </Message>
    );
  }

  if (summary.kind === "teacher") {
    const c = pickHomeCohort(summary.cohorts, chosen, summary.myGrade);
    if (!c)
      return (
        <Message>
          <p>まだ登録した生徒がいません。</p>
        </Message>
      );
    return (
      <Miyako
        key={c.entryYear}
        entryYear={c.entryYear}
        tally={c.kyoto}
        teacher
        who={`${c.grade}年（${c.entryYear}年度入学）`}
        top={
          summary.cohorts.length > 1 ? (
            <CohortTabs
              cohorts={summary.cohorts}
              current={c.entryYear}
              onPick={(y) => {
                setChosen(y);
                writeHomeCohortChoice(y);
              }}
            />
          ) : undefined
        }
      />
    );
  }

  return (
    <Miyako
      entryYear={summary.entryYear}
      tally={summary.kyoto}
      who={`今週のあなた ${n(summary.week)}問`}
    />
  );
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-rw-bg px-4 pt-4 text-rw-ink">
      <Link to="/" className="text-sm font-bold text-rw-ink-soft">
        ← ホーム
      </Link>
      <div className="mt-24 text-center text-sm">{children}</div>
    </div>
  );
}

type Props = {
  entryYear: number;
  tally: KyotoTally;
  who: string;
  teacher?: boolean;
  top?: ReactNode;
};

function Miyako({ entryYear, tally, who, teacher, top }: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const id = window.setInterval(tick, TICK_MS);
    // 画面を閉じている間は止まるので、戻ったらすぐ合わせる
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const { used, view, today, left, next } = useMemo(
    () => kyotoNow(tally, nowMs),
    [tally, nowMs],
  );
  const { wood, men } = kyotoProgress(view, used);
  const hour = hourJst(nowMs);
  const { rise, set } = sunHours(nowMs);
  const working = !!view.current && left > 0 && hour >= rise && hour < set;
  const clock = useMemo<Clock>(
    () => ({ hour, rise, set, working }),
    [hour, rise, set, working],
  );
  const nowCapital = kyotoCapital(view);
  const [old, setOld] = useState(false); // でき上がった平城京を見ている
  const [sheet, setSheet] = useState(false);
  const [news, setNews] = useState<KyotoStage | null>(null);
  const [spot, setSpot] = useState<string | null>(null); // 説明を出している名所
  const cv = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const scene = useRef<MiyakoScene | null>(null);

  const capital: KyotoCapital = old ? "平城京" : nowCapital;
  const stock = today > 0 ? left / today : 0;
  const world = useMemo<WorldState>(
    () =>
      old
        ? {
            capital: "平城京",
            built: CAPS["平城京"].last,
            wood: 1,
            men: 1,
            stock: 0,
          }
        : { capital: nowCapital, built: view.built, wood, men, stock },
    [old, nowCapital, view.built, wood, men, stock],
  );

  // 地図は1回だけ作り、進みが変わったら中身を替える
  const drawn = useRef(world);
  const first = useRef(clock);
  useEffect(() => {
    if (!cv.current || !mini.current) return;
    const s = new MiyakoScene(
      cv.current,
      mini.current,
      drawn.current,
      first.current,
      setSpot,
    );
    scene.current = s;
    return () => {
      scene.current = null;
      s.destroy();
    };
  }, []);
  useEffect(() => {
    if (drawn.current === world) return;
    const same = drawn.current.capital === world.capital;
    drawn.current = world;
    scene.current?.setState(world, same);
  }, [world]);
  useEffect(() => scene.current?.setClock(clock), [clock]);

  // 完成の知らせ：この端末で見終えた段階より進んでいたら1回だけ（初めて見る代は知らせない）
  const [told] = useState(() => ({
    built: readKyotoSeen(entryYear) ?? view.built,
  }));
  useEffect(() => {
    writeKyotoSeen(entryYear, Math.max(told.built, view.built));
    if (!view.last || view.built <= told.built) return;
    told.built = view.built;
    setNews(view.last);
  }, [entryYear, told, view.built, view.last]);

  const go = (stage: KyotoStage) => {
    setNews(null);
    const s = siteOfStage(stage.id, capital);
    if (s) scene.current?.lookSite(s);
    setSpot(s?.name ?? null);
  };

  return (
    <div
      className="relative h-dvh overflow-hidden bg-[#b9c98f] text-rw-ink"
      data-testid="kyoto-page"
    >
      <canvas
        ref={cv}
        data-no-pull
        role="img"
        aria-label={`みんなの${capital}の地図。${old ? "でき上がった都" : kyotoLine(view).head}`}
        className="absolute inset-0 w-full h-full cursor-grab"
        style={{ touchAction: "none" }}
      />

      <header
        className="absolute inset-x-0 top-0 bg-rw-paper pb-2"
        style={{ borderBottom: `3px solid ${KIN}` }}
      >
        {top}
        <div className="flex items-center gap-2 px-3 pt-2">
          <Link
            to="/"
            aria-label="ホームへ戻る"
            className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border-2 border-rw-ink text-rw-ink font-black no-underline"
          >
            ←
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-black leading-tight" style={SERIF}>
              みんなの{capital}
            </h1>
            <p className="text-[11px] font-bold text-rw-ink-soft whitespace-nowrap">
              {n(tally.members)}人で {n(tally.total)}問　{who}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label="段階の一覧を開く"
            className="shrink-0 rounded-md px-2.5 py-2 text-[13px] font-black text-white"
            style={{ background: SHU }}
          >
            {Math.min(view.built + 1, KYOTO_STAGES.length)}/
            {KYOTO_STAGES.length}
          </button>
        </div>
      </header>

      <div
        className={`absolute right-2.5 ${top ? "top-[124px]" : "top-[76px]"} flex flex-col items-end gap-1.5`}
      >
        <canvas
          ref={mini}
          aria-hidden
          className="rounded-md border-2 border-rw-paper shadow pointer-events-none"
          style={{ width: 112, height: 66 }}
        />
        {nowCapital === "平安京" && (
          <button
            type="button"
            onClick={() => {
              setSpot(null);
              setOld((v) => !v);
            }}
            className="rounded-md border border-rw-rule bg-rw-paper px-2.5 py-2 text-[12px] font-black"
          >
            {old ? "平安京へ戻る" : "平城京を見る"}
          </button>
        )}
      </div>

      <p
        className={`absolute left-2.5 ${top ? "top-[124px]" : "top-[76px]"} rounded-md border border-rw-rule bg-rw-paper px-2.5 py-1.5 leading-tight`}
        data-testid="kyoto-clock"
      >
        <span className="block text-base font-black" style={SERIF}>
          {jikoku(hour).name}
        </span>
        <span className="block text-[11px] font-bold">
          {jikoku(hour).full}　{hhmm(hour)}
        </span>
        <span className="block text-[11px] font-bold text-rw-ink-soft">
          {working
            ? "普請中"
            : !view.current
              ? "都は完成"
              : hour >= rise && hour < set
                ? "材木待ち"
                : `仕事は日の出 ${hhmm(hourJst(sunrises(nowMs).next))}から`}
        </span>
      </p>

      <div className="absolute inset-x-2.5 bottom-3 max-w-xl mx-auto">
        <div className="flex justify-end mb-2">
          <div className="grid gap-1.5">
            <MapButton
              label="大きくする"
              onClick={() => scene.current?.zoom(1.35)}
            >
              ＋
            </MapButton>
            <MapButton
              label="小さくする"
              onClick={() => scene.current?.zoom(1 / 1.35)}
            >
              −
            </MapButton>
            <MapButton
              label="都の全体を見る"
              onClick={() => scene.current?.lookAll()}
            >
              <span className="text-[12px]">全体</span>
            </MapButton>
          </div>
        </div>
        {spot && guideOf(capital, spot) ? (
          <SpotCard
            key={spot}
            capital={capital}
            name={spot}
            built={old ? CAPS["平城京"].last : view.built}
            onClose={() => setSpot(null)}
          />
        ) : (
          <NowCard
            view={view}
            wood={wood}
            gathered={kyotoGathered(view, tally)}
            men={men}
            left={left}
            next={next}
            quiz={!teacher}
            onFocus={() => (old ? setOld(false) : scene.current?.lookHome())}
          />
        )}
      </div>

      {sheet && (
        <StageSheet
          view={view}
          capital={capital}
          onClose={() => setSheet(false)}
          onGo={(s) => {
            setSheet(false);
            go(s);
          }}
        />
      )}
      {news && (
        <DoneCard
          stage={news}
          next={view.current}
          world={world}
          onClose={() => {
            setNews(null);
            scene.current?.lookHome();
          }}
          onGo={() => go(news)}
        />
      )}
    </div>
  );
}

/** 造っている段階の材木のうち、まだ使っていない分も入れて集まった割合 0〜1 */
function kyotoGathered(view: KyotoView, t: KyotoTally): number {
  if (!view.current) return 1;
  const from = view.last ? totalNeeded(view.last, t.members) : 0;
  return Math.max(
    0,
    Math.min(
      1,
      (t.total - from) / (totalNeeded(view.current, t.members) - from),
    ),
  );
}

function MapButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="w-11 h-11 rounded-lg border border-rw-rule bg-rw-paper text-lg font-black text-rw-ink"
    >
      {children}
    </button>
  );
}

function Bar({
  name,
  value,
  waiting = 0,
  color,
  rest,
}: {
  name: string;
  value: number;
  /** 集まったがまだ使っていない所まで（薄い色） */
  waiting?: number;
  color: string;
  rest: string;
}) {
  return (
    <div className="grid grid-cols-[34px_1fr_92px] items-center gap-2 mt-1.5 text-[13px] font-black">
      <span>{name}</span>
      <span className="relative h-3 rounded-sm overflow-hidden bg-rw-rule">
        <span
          className="absolute inset-y-0 left-0 opacity-45"
          style={{ width: `${waiting * 100}%`, background: color }}
        />
        <span
          className="relative block h-full transition-[width] duration-1000 motion-reduce:transition-none"
          style={{ width: `${value * 100}%`, background: color }}
        />
      </span>
      <span className="text-right">{rest}</span>
    </div>
  );
}

/** 押した名所の説明 */
function SpotCard({
  capital,
  name,
  built,
  onClose,
}: {
  capital: KyotoCapital;
  name: string;
  /** 完成した段階の数 */
  built: number;
  onClose: () => void;
}) {
  const g = guideOf(capital, name);
  const [open, setOpen] = useState(false);
  if (!g) return null;
  const id =
    SITES.find((s) => s.cap === capital && s.name === name)?.id ??
    (name === "朱雀大路" ? CAPS[capital].road : CAPS[capital].sento);
  const no = KYOTO_STAGES.findIndex((s) => s.id === id) + 1;
  return (
    <section
      className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${KIN}` }}
      data-testid="kyoto-spot"
      aria-live="polite"
    >
      <div className="flex items-start gap-2">
        <h2 className="flex-1 leading-tight">
          <span className="block text-[11px] font-bold text-rw-ink-soft">
            {g.yomi}
          </span>
          <span className="text-lg font-black" style={SERIF}>
            {name}
          </span>
          {g.when && (
            <span className="ml-2 text-[12px] font-bold text-rw-ink-soft">
              {g.when}
            </span>
          )}
        </h2>
        {no > built && (
          <span
            className="mt-1 shrink-0 text-[12px] font-black"
            style={{ color: SHU }}
          >
            {no === built + 1 ? "工事中" : `${no}番目に造る`}
          </span>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="説明を閉じる"
          className="-mr-2 -mt-1.5 shrink-0 w-11 h-11 text-lg font-black text-rw-ink-soft"
        >
          ×
        </button>
      </div>
      <p className="mt-1 text-[14px] leading-relaxed">{g.text}</p>
      {g.now && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-rw-ink-soft">
          <span className="font-black">今</span>　{g.now}
        </p>
      )}
      {g.more && (
        <>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="mt-1 min-h-[44px] text-[13px] font-black underline underline-offset-4"
          >
            {open ? "たたむ" : `くわしく（${g.more.length}）`}
          </button>
          {open && (
            <dl
              className="max-h-[34vh] overflow-y-auto overscroll-contain border-t border-rw-rule pt-2 space-y-2.5"
              data-testid="kyoto-spot-more"
            >
              {g.more.map(([w, y, t]) => (
                <div key={w}>
                  <dt className="text-[14px] font-black" style={SERIF}>
                    {w}
                    <span className="ml-1.5 text-[11px] font-bold text-rw-ink-soft">
                      {y}
                    </span>
                  </dt>
                  <dd className="text-[13px] leading-relaxed">{t}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  );
}

/** いま造っている所と残り、今日の材木と次の材木 */
function NowCard({
  view,
  wood,
  gathered,
  men,
  left,
  next,
  quiz,
  onFocus,
}: {
  view: KyotoView;
  wood: number;
  gathered: number;
  men: number;
  /** 今日の材木の残り */
  left: number;
  /** 次の日の出から使う材木 */
  next: number;
  /** クイズへの入口を出すか（先生の正解は代の数に入らないので出さない） */
  quiz: boolean;
  onFocus: () => void;
}) {
  const c = view.current;
  return (
    <section
      className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${KIN}` }}
    >
      {!c ? (
        <p className="text-lg font-black" style={SERIF}>
          {view.last?.done}
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={onFocus}
            className="w-full flex items-baseline gap-2 text-left"
          >
            <span className="text-[12px] font-black" style={{ color: SHU }}>
              工事中
            </span>
            <span
              className="flex-1 text-lg font-black leading-tight"
              style={SERIF}
            >
              {c.name}
            </span>
            <span className="text-[12px] font-bold text-rw-ink-soft">
              見に行く ›
            </span>
          </button>
          <Bar
            name="材木"
            value={wood}
            waiting={gathered}
            color={KIN}
            rest={
              view.lackTotal > 0 ? `あと ${n(view.lackTotal)}本` : "そろった"
            }
          />
          <Bar
            name="大工"
            value={men}
            color="#6f8f73"
            rest={
              view.lackPeople > 0 ? `あと ${n(view.lackPeople)}人` : "そろった"
            }
          />
          <p className="mt-2 text-[12px] text-rw-ink-soft">
            1問正解で材木1本。合わせて{n(c.each)}問で大工になる
          </p>
        </>
      )}
      {c && (left > 0 || next > 0) && (
        <p
          className="mt-2 rounded-lg px-3 py-2 text-[13px] font-black text-white leading-relaxed"
          style={{ background: SHU }}
          data-testid="kyoto-stock"
        >
          {left > 0 && (
            <span className="block">
              今日の材木 残り {n(left)}本（日の入りまで）
            </span>
          )}
          {next > 0 && (
            <span className="block">
              たまった材木 {n(next)}本（次の日の出から使う）
            </span>
          )}
        </p>
      )}
      {c && quiz && (
        <Link
          to="/"
          className="mt-2 block rounded-lg border-2 border-rw-rule px-3 py-2 text-center text-[13px] font-black text-rw-ink no-underline"
        >
          クイズで材木をためる ›
        </Link>
      )}
    </section>
  );
}

/** 前に重ねる画面。外を押す・Esc で閉じる */
function Overlay({
  label,
  onClose,
  className,
  children,
}: {
  label: string;
  onClose: () => void;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      before?.focus?.();
    };
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className={`absolute inset-0 z-10 flex bg-black/50 outline-none ${className}`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>
  );
}

function StageSheet({
  view,
  capital,
  onClose,
  onGo,
}: {
  view: KyotoView;
  capital: KyotoCapital;
  onClose: () => void;
  onGo: (s: KyotoStage) => void;
}) {
  const now = useRef<HTMLLIElement>(null);
  // 一覧の中だけを送る（scrollIntoView は画面ごと動かす）
  useEffect(() => {
    const li = now.current,
      box = li?.closest<HTMLElement>("[data-stage-list]");
    if (li && box)
      box.scrollTop = li.offsetTop - box.offsetTop - box.clientHeight / 2;
  }, []);
  return (
    <Overlay label="段階の一覧" onClose={onClose} className="items-end">
      <div
        data-stage-list
        className="w-full max-w-xl mx-auto max-h-[76%] overflow-auto bg-rw-paper px-4 pt-3 pb-6"
        style={{ borderTop: `3px solid ${KIN}` }}
      >
        <div className="flex items-center mb-1">
          <h2 className="flex-1 text-base font-black" style={SERIF}>
            都ができるまで
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-[13px] font-bold text-rw-ink-soft"
          >
            閉じる
          </button>
        </div>
        <ol>
          {KYOTO_STAGES.map((s, i) => {
            const done = i < view.built;
            const cur = i === view.built;
            const can =
              (done || cur) &&
              s.capital === capital &&
              !!siteOfStage(s.id, capital);
            return (
              <li
                key={s.id}
                ref={cur ? now : undefined}
                className={`flex items-center gap-2.5 border-b border-rw-rule py-2 text-sm ${cur ? "font-black" : done ? "" : "text-rw-ink-soft"}`}
              >
                <span
                  className="w-6 text-center font-black"
                  style={done || cur ? { color: SHU } : undefined}
                >
                  {done ? "✓" : i + 1}
                </span>
                <span className="flex-1">
                  {s.capital} {s.name}
                  {cur && "（工事中）"}
                </span>
                {can && (
                  <button
                    type="button"
                    onClick={() => onGo(s)}
                    className="px-2 py-1 text-[12px] font-bold text-rw-ink-soft"
                  >
                    見に行く ›
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        <Link
          to="/ranking"
          className="mt-4 block text-center text-[13px] font-bold text-rw-ink-soft"
        >
          みんなの頑張り ›
        </Link>
      </div>
    </Overlay>
  );
}

/** 完成の知らせ。選んでいる先生が、決まった文で伝える */
function DoneCard({
  stage,
  next,
  world,
  onClose,
  onGo,
}: {
  stage: KyotoStage;
  next: KyotoStage | null;
  world: WorldState;
  onClose: () => void;
  onGo: () => void;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [teacher] = useChatTeacher();
  const [tone] = usePortraitTone();
  const site = siteOfStage(stage.id, stage.capital);
  const moved = world.capital !== stage.capital;
  useEffect(() => {
    if (!cv.current || !site) return;
    drawSite(
      cv.current,
      {
        ...world,
        capital: stage.capital,
        built: KYOTO_STAGES.indexOf(stage) + 1,
      },
      site,
    );
  }, []);
  return (
    <Overlay
      label="完成の知らせ"
      onClose={onClose}
      className="items-center px-8"
    >
      <div
        className="w-full max-w-sm mx-auto rounded-lg bg-rw-paper p-4 text-center"
        style={{ border: `3px solid ${KIN}` }}
      >
        <p className="text-[12px] font-black" style={{ color: SHU }}>
          完成
        </p>
        {site && (
          <canvas ref={cv} aria-hidden className="w-full h-[190px] mt-1.5" />
        )}
        <h2 className="mt-3 text-lg font-black leading-snug" style={SERIF}>
          {stage.done}
        </h2>
        <div className="mt-3 flex items-center gap-2.5 text-left text-[13px]">
          <FaceAvatar
            src={teacherImage(
              teacher,
              tone,
              hasTeacherExpression(teacher, tone, "joy") ? "joy" : "base",
            )}
            size={44}
            alt={TEACHERS[teacher].name}
          />
          <p>
            みんなの力でできました。
            {next && `次は${next.name}です。`}
          </p>
        </div>
        <button
          type="button"
          onClick={site && !moved ? onGo : onClose}
          className="mt-4 w-full rounded-lg py-3 font-black text-white"
          style={{ background: SHU }}
        >
          {site && !moved ? "見に行く" : "地図を見る"}
        </button>
      </div>
    </Overlay>
  );
}
