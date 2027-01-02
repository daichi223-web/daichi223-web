/**
 * みんなの都の地図（/kyoto。2026-12-15 ユーザー指示「どんどん完成していく地図」「町を作る系のゲームを参考にして」→ 斜め見下ろしの試作に「いい感じ」）。
 * 代（同じ学校・同じ入学年度）の正解数で平城京 → 平安京が育つ。入口はホームの「みんなの平城京」の行。順位・ほかの人の数・名前は出さない。
 * - 条件の2つは、みんなの正解数と、each 問以上正解した人の数。画面の字は「材木・大工」でなく「正解・人」（ユーザー「材木とかの表現がわかりにくい」）。絵では材木の山と大工。段階の決まりは lib/kyoto.ts
 * - 「建設ゲームみたいに単語をとくと材料がたまるようにできる？」「人が働き始める時間に材料を消費して建設始める」「たまった材料は、一日で消費して建築する」
 *   「現実の時間とリンクさせて」：前の日の出から今日の日の出までにみんなが正解した数が今日の材木で、日の出から日の入りまでに使い切る
 *   （lib/kyoto.ts の kyotoNow）。時刻は今の時刻を当時の言い方で出し、日の出・日の入りは『延喜式』の表（lib/jikoku.ts）。夜に開けば夜の都が見える
 * - 段階が完成したら知らせる（見ていない間の完成も1回だけ。見終えた段階の数は端末が覚える）
 * - 「朱雀門とか、唐招提寺とか、タップすると説明出るようにしたい」：名札・建物・まだの雲・朱雀大路を押すと、下の札が説明に替わる（lib/miyako/guide.ts）
 * - 「できたところまでの過程は確認できるようにして」：「あゆみ」で、都づくりの前から今の段階までを1段ずつ見返せる（再生・つまみ・前後）。
 *   平安京へ移ったあとの平城京も、ここで見る
 * - 「位階に応じて、平安京、平城京に家を建てられるようにしたい」「自分の家だけ」：土地を選ぶと自分の家が建ち、位が上がると同じ所で大きくなる。
 *   選べる場所も一条へ近づく。太政大臣で読解の庭の院をよみがえらせた人は4町の家（決まりは lib/miyako/ie.ts）。平城京の家は、平安京へ移ったあとも「あゆみ」に残る
 * 描画は lib/miyako/（art＝絵の部品、world＝置き場所、scene＝canvas と指の動き）。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  kyotoBefore,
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
import { MiyakoScene, drawDekigoto, drawSite, type Clock } from "@/lib/miyako/scene";
import { guideOf } from "@/lib/miyako/guide";
import { hasAdminSession } from "@/lib/adminSession";
import { MIYAKO_IRIGUCHI } from "@/lib/aruku";
import { DAIRI, dairiProgress } from "@/lib/miyako/dairi";
import NakaSheet from "@/components/NakaSheet";
import type { Naka } from "@/lib/miyako/naka";
import { SEIRYODEN } from "@/lib/miyako/seiryoden";
import { KOKYU } from "@/lib/miyako/kokyu";
import { SHISHINDEN } from "@/lib/miyako/shishinden";
import byodoinMp4 from "@/assets/douga/byodoin.mp4";
import daibutsuMp4 from "@/assets/douga/daibutsu.mp4";
import daidairiMp4 from "@/assets/douga/daidairi.mp4";
import daigokudenMp4 from "@/assets/douga/daigokuden.mp4";
import dairiMp4 from "@/assets/douga/dairi.mp4";
import higashisanjoMp4 from "@/assets/douga/higashisanjo.mp4";
import hojojiMp4 from "@/assets/douga/hojoji.mp4";
import hosshojiMp4 from "@/assets/douga/hosshoji.mp4";
import ichiMp4 from "@/assets/douga/ichi.mp4";
import ninnajiMp4 from "@/assets/douga/ninnaji.mp4";
import rajomonMp4 from "@/assets/douga/rajomon.mp4";
import sanjusangendoMp4 from "@/assets/douga/sanjusangendo.mp4";
import shindenMp4 from "@/assets/douga/shinden.mp4";
import shinsenenMp4 from "@/assets/douga/shinsenen.mp4";
import suzakuMp4 from "@/assets/douga/suzaku.mp4";
import suzakumonMp4 from "@/assets/douga/suzakumon.mp4";
import suzakuojiMp4 from "@/assets/douga/suzakuoji.mp4";
import tojiMp4 from "@/assets/douga/toji.mp4";
import toshodaijiMp4 from "@/assets/douga/toshodaiji.mp4";
import tsuchimikadoMp4 from "@/assets/douga/tsuchimikado.mp4";
import { DEKIGOTO, addFound, basyoReady, dekigotoNow, dekigotoOf, miyakoOf, readFound, type Dekigoto } from "@/lib/miyako/dekigoto";
import { IORI, MY_IORI, ioriOf, readIori, writeIori, type Iori } from "@/lib/miyako/iori";
import { kisetsuOf } from "@/lib/miyako/iorie";
import { IORI_NAKA } from "@/lib/miyako/yamazato";
import { gyojiOf, madaSaki, type Gyoji } from "@/lib/miyako/gyoji";
import { HOGAKU, hogaku, kanshi, kyureki, tenichi, tomaru, tsukiNoNa } from "@/lib/miyako/koyomi";
import type { Pt } from "@/lib/miyako/art";
import { JANRU, SAKUHIN, TEMA, TOKI, type Janru } from "@/lib/miyako/sakuhin";
import { HONBUN } from "@/lib/miyako/dekigotoHonbun";
import { getPublishedSlugs } from "@/lib/textPublications";
import {
  CAPS,
  MY_HOME,
  SITES,
  makeWorld,
  plotsFor,
  siteOfStage,
  type WorldState,
} from "@/lib/miyako/world";
import {
  BIG_FIRST,
  DAIJO,
  IE_TEXT,
  LAND,
  addressOf,
  innAt,
  nextText,
  readHomes,
  tierOf,
  writeHome,
  zoneText,
  type Plot,
  type Tier,
} from "@/lib/miyako/ie";
import { ESTATE_PARTS, restoredCount } from "@/lib/garden";
import { readMyScore, readMyStage } from "@/lib/myStage";
import { SUMI, shugyoStepOf, useGyo, useShukke } from "@/lib/shugyo";
import { TamawariShelf } from "@/components/tamawari/TamawariShelf";
import { KasaneChest } from "@/components/kasane/Kasane";
import { readSugata } from "@/lib/sugata";
import {
  MY_TERA,
  TIER_NAME,
  headTitle,
  nextTeraText,
  placeText,
  readTeras,
  teraTierOf,
  terasFor,
  writeTera,
  type Tera,
} from "@/lib/miyako/tera";

const SERIF = { fontFamily: '"Noto Serif JP", "Yu Mincho", serif' };
const KIN = "#cfa548";
const SHU = "#b94a33";
/** 図鑑の色（藍） */
const AI = "#34466e";
/** 自分の家の色（松葉） */
const MATSU = "#2f5d50";
const n = (x: number) => x.toLocaleString("ja-JP");
/** 7.05 → 7:03 */
const hhmm = (h: number) => {
  const m = Math.floor(h * 60 + 1e-6);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
/** 時計と進みを進める間隔 */
const TICK_MS = 15e3;
/** 「あゆみ」の再生で、1段を見せる時間 */
const STEP_MS = 2200;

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
  const bldgDone = dairiProgress(Math.min(wood, men)).done;
  const [back, setBack] = useState<number | null>(null); // 「あゆみ」で見ている所（完成した段階の数。null＝今の都）
  const [playing, setPlaying] = useState(false);
  const old = back !== null;
  const [sheet, setSheet] = useState(false);
  const [news, setNews] = useState<KyotoStage | null>(null);
  const [spot, setSpotOnly] = useState<string | null>(null); // 説明を出している名所
  // 町で見つける出来事（lib/miyako/dekigoto.ts）。deki＝解説を出している1件
  const [found, setFound] = useState(readFound);
  const [deki, setDeki] = useState<{ id: string; fresh: boolean } | null>(null);
  const [zukan, setZukan] = useState(false);
  const [naka, setNaka] = useState<Naka | null>(null); // 中を見ている建物
  const [douga, setDouga] = useState<string | null>(null); // 動画を見ている段階
  const [koyomi, setKoyomi] = useState(false); // 今日の暦
  const setSpot = useCallback((name: string | null) => {
    setDeki(null);
    setSpotOnly(name);
  }, []);
  const [me] = useState(() => readMyStage());
  const [parts] = useState(restoredCount);
  const bigOk = me.n >= DAIJO && parts >= ESTATE_PARTS.length;
  const [homes, setHomes] = useState(readHomes);
  const [pick, setPick] = useState<Plot | null>(null); // 土地を選んでいるとき、いま選んでいる所
  // 出家した人は家の代わりに寺に住む（tera.ts）。先生は「宮仕え／出家」を切り替えて生徒の画面を見られる
  const shukke = useShukke();
  const [preview, setPreview] = useState(false);
  const teraMode = teacher ? preview : shukke;
  const [score] = useState(readMyScore);
  const gyo = useGyo(score);
  // 先生の見本は点数だけで（先生は修行をしない）
  const step = teacher ? shugyoStepOf(score) : shugyoStepOf(score, gyo.done.length);
  const [teras, setTeras] = useState(readTeras);
  const [teraPick, setTeraPick] = useState(false);
  const [ioriId, setIoriId] = useState(readIori);
  const [ioriPick, setIoriPick] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const scene = useRef<MiyakoScene | null>(null);

  const capital: KyotoCapital = old ? kyotoBefore(back) : nowCapital;
  const stock = today > 0 ? left / today : 0;
  const founded = (back ?? view.built) >= CAPS[capital].first;
  const plot = homes[capital];
  const tier: Tier = plot?.big ? 6 : tierOf(me.n);
  const picking = pick !== null;
  const canTera = terasFor(capital, back ?? view.built);
  const myTera = canTera.find((t) => t.name === teras[capital]);
  const teraTier = teraTierOf(step.n, !!myTera?.big);
  // 山里の庵は平安京だけ。都の家や寺はそのまま残る
  const ioriOk = capital === "平安京" && founded && !old;
  const myIori = ioriOk ? ioriOf(ioriId) : undefined;
  const world = useMemo<WorldState>(() => {
    const home = plot && !picking && !teraMode ? { ...plot, tier } : null;
    const tera = teraMode && myTera ? { name: myTera.name, tier: teraTier } : null;
    return back !== null
      ? { capital: kyotoBefore(back), built: back, wood: 0, men: 0, stock: 0, home, tera }
      : { capital: nowCapital, built: view.built, wood, men, stock, home, tera, iori: myIori?.id ?? null };
  }, [back, nowCapital, view.built, wood, men, stock, plot, picking, tier, teraMode, myTera, teraTier, myIori]);

  // 町の出来事は今の都で見つける。平安京へ移ったあとは、あゆみで戻った平城京でも見つけられる
  const machi = founded && !picking && (!old || (!playing && capital !== nowCapital));
  const okiteiru = useMemo(
    () => (machi ? dekigotoNow({ capital, built: back ?? view.built, hour, rise, set, ms: nowMs }) : []),
    [machi, capital, back, view.built, hour, rise, set, nowMs],
  );
  // 今日の暦：平安京で、住んでいる所（無ければ内裏のある大内裏）から見た方角を出す
  const mannaka = (r: readonly [number, number, number, number]): Pt => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  const ikisaki = useMemo(
    () =>
      SITES.filter((s) => s.cap === "平安京" && !s.far && !s.fest && KYOTO_STAGES.findIndex((t) => t.id === s.id) < (back ?? view.built) && KYOTO_STAGES.some((t) => t.id === s.id))
        .map((s) => ({ name: s.name, p: mannaka(s.r) })),
    [back, view.built],
  );
  const hajime = useMemo(() => {
    if (capital !== "平安京" || !founded) return null;
    const tera = teraMode && myTera ? SITES.find((s) => s.cap === capital && s.name === myTera.name) : undefined;
    if (tera) return { name: "わが寺", p: mannaka(tera.r) };
    if (plot && !teraMode) return { name: "わが家", p: [plot.x + (plot.big ? 1 : 0.5), plot.y + (plot.big ? 1 : 0.5)] as Pt };
    return { name: "大内裏", p: [16, 3] as Pt };
  }, [capital, founded, teraMode, myTera, plot]);
  /** 下の札（土地・寺・庵を選ぶ札、出来事・名所の札）をすべて閉じる。札を開く前と、見る都を替える前に呼ぶ */
  const tojiru = useCallback(() => {
    setPick(null);
    setTeraPick(false);
    setIoriPick(false);
    setSpot(null);
  }, [setSpot]);
  const onDeki = useRef((_: string) => {});
  onDeki.current = (id) => {
    const fresh = !found.includes(id);
    if (fresh) setFound(addFound(id, found));
    tojiru();
    setDeki({ id, fresh });
  };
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
      (name) => {
        // 山里への札を押したら、住む所を選ぶ画面にする
        const fuda = IORI.some((i) => i.name === name);
        tojiru();
        if (fuda) setIoriPick(true);
        else setSpot(name);
      },
      setPick,
      (id) => onDeki.current(id),
    );
    scene.current = s;
    return () => {
      scene.current = null;
      s.destroy();
      zukanWorld.clear(); // 絵の控えも捨てたので、図鑑の町は次に開いたとき作り直す
    };
  }, []);
  useEffect(() => {
    if (drawn.current === world) return;
    const same = drawn.current.capital === world.capital;
    drawn.current = world;
    scene.current?.setState(world, same);
  }, [world]);
  useEffect(() => scene.current?.setClock(clock), [clock]);
  useEffect(() => scene.current?.setDekigoto(okiteiru), [okiteiru]);

  // 自分の家：土地を選ぶ → 建てる
  const can = useMemo(
    () => (picking ? plotsFor(capital, me.n, !!pick?.big) : []),
    [picking, capital, me.n, pick?.big],
  );
  useEffect(() => scene.current?.setPick(pick && { can, at: pick }), [pick, can]);
  const startPick = (big: boolean) => {
    const at =
      plot && !!plot.big === big ? plot : big ? BIG_FIRST[capital] : plotsFor(capital, me.n)[0];
    tojiru();
    setPick(at);
    scene.current?.lookPlot(at, true);
  };
  const build = (p: Plot) => {
    if (old) return; // 前の都の家は替えない
    setHomes(writeHome(capital, p));
    tojiru();
    setSpot(MY_HOME);
    scene.current?.lookPlot(p);
  };
  const goHome = () => {
    if (!plot) return;
    tojiru();
    setSpot(MY_HOME);
    scene.current?.lookPlot(plot);
  };
  const goIori = (i: Iori) => {
    tojiru();
    setSpot(MY_IORI);
    scene.current?.lookIori(i.p);
  };
  const sumuIori = (id: string | null) => {
    writeIori(id);
    setIoriId(id);
    const i = ioriOf(id);
    if (i) goIori(i);
    else if (teraMode && myTera) goTera(myTera);
    else if (plot) goHome();
    else tojiru();
  };
  const pickIori = ioriOk
    ? () => {
        tojiru();
        setIoriPick(true);
      }
    : undefined;
  const siteOfTera = (t: Tera) => SITES.find((s) => s.cap === t.capital && s.name === t.name);
  const goTera = (t: Tera) => {
    tojiru();
    setSpot(MY_TERA);
    const s = siteOfTera(t);
    if (s) scene.current?.lookSite(s);
  };
  const liveIn = (t: Tera) => {
    if (old) return; // 前の都の寺は替えない
    setTeras(writeTera(capital, t.name));
    goTera(t);
  };

  // あゆみ：見ている段階で建ったものへ寄る（都が移った・大路が通ったなど、場所が1つでない段階は全体）
  useEffect(() => {
    if (back === null) return;
    const stage = KYOTO_STAGES[back - 1];
    const s = stage && siteOfStage(stage.id, kyotoBefore(back));
    if (s) scene.current?.lookSite(s);
    else scene.current?.lookAll();
  }, [back]);
  useEffect(() => {
    if (!playing || back === null) return;
    if (back >= view.built) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => {
      setSpot(null);
      setBack(back + 1);
    }, STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, back, view.built]);
  const walk = (b: number, play = false) => {
    tojiru();
    setBack(b);
    setPlaying(play);
  };
  const toNow = () => {
    tojiru();
    setBack(null);
    setPlaying(false);
    scene.current?.lookHome();
  };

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
    tojiru();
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
        aria-label={`みんなの${capital}の地図。${old ? walkText(back) : kyotoLine(view).head}`}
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
              {n(tally.members)}人で {n(tally.total)}問正解　{who}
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
          data-no-pull
          aria-hidden
          className="rounded-md border-2 border-rw-paper shadow cursor-pointer"
          style={{ width: 112, height: 66, touchAction: "none" }}
        />
        {machi && (
          <button
            type="button"
            onClick={() => setZukan(true)}
            className="min-h-[44px] rounded-md px-3 text-[13px] font-black text-white"
            style={{ background: AI }}
          >
            図鑑 {found.length}/{DEKIGOTO.length}
          </button>
        )}
        {view.built > 0 && !picking && (
          <button
            type="button"
            onClick={() => (old ? toNow() : walk(0, true))}
            className="min-h-[44px] rounded-md border border-rw-rule bg-rw-paper px-3 text-[13px] font-black"
          >
            {old ? "今の都へ" : "あゆみを見る"}
          </button>
        )}
        {teacher && founded && !old && !picking && (
          <div className="flex rounded-md border border-rw-rule bg-rw-paper overflow-hidden" role="group" aria-label="見る画面">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={preview === v}
                onClick={() => {
                  setPreview(v);
                  tojiru();
                }}
                className="min-h-[44px] px-2.5 text-[12px] font-black"
                style={preview === v ? { background: v ? SUMI : MATSU, color: "#fff" } : undefined}
              >
                {v ? "出家" : "宮仕え"}
              </button>
            ))}
          </div>
        )}
        {founded && !old && !picking && myIori && (
          <button type="button" onClick={() => goIori(myIori)} className="min-h-[44px] rounded-md px-3 text-[13px] font-black text-white" style={{ background: IORI_IRO }}>
            わが庵へ
          </button>
        )}
        {founded && !old && !picking && !teraMode && !myIori && (
          <button
            type="button"
            onClick={() => (plot ? goHome() : startPick(false))}
            className="min-h-[44px] rounded-md px-3 text-[13px] font-black text-white"
            style={{ background: MATSU }}
          >
            {plot ? "わが家へ" : "家を建てる"}
          </button>
        )}
        {founded && !old && !picking && teraMode && !myIori && canTera.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (myTera) goTera(myTera);
              else {
                tojiru();
                setTeraPick(true);
              }
            }}
            className="min-h-[44px] rounded-md px-3 text-[13px] font-black text-white"
            style={{ background: SUMI }}
          >
            {myTera ? "わが寺へ" : "寺に住む"}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setKoyomi(true)}
        className={`absolute left-2.5 ${top ? "top-[124px]" : "top-[76px]"} rounded-md border border-rw-rule bg-rw-paper px-2.5 py-1.5 text-left leading-tight`}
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
            ? "工事中"
            : !view.current
              ? "都は完成"
              : hour >= rise && hour < set
                ? "正解待ち"
                : `仕事は日の出 ${hhmm(hourJst(sunrises(nowMs).next))}から`}
        </span>
        <span className="mt-1 block border-t border-rw-rule pt-1 text-[12px] font-black" style={{ color: AI }}>
          今日の暦 ›
        </span>
      </button>

      <div className="absolute inset-x-2.5 bottom-3 max-w-xl mx-auto pointer-events-none [&>*]:pointer-events-auto">
        <div className="flex justify-end mb-2 !pointer-events-none">
          {/* 低い画面では横に並べる。出来事の解説は高いので、そのあいだは出さない＝右上のボタンに重ねない */}
          <div
            className={`grid gap-1.5 pointer-events-auto [@media(max-height:800px)]:grid-flow-col ${deki || ioriPick ? "hidden" : spot === MY_IORI ? "[@media(max-height:800px)]:hidden" : ""}`}
          >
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
        {pick ? (
          <PickCard
            at={pick}
            inn={innAt(capital, pick)}
            lead={
              pick.big
                ? "太政大臣の家。明るい土地を押して選ぶ"
                : `${me.rank}の人が選べるのは、${zoneText(me.n)}。明るい土地を押して選ぶ`
            }
            moving={!!plot}
            onBuild={() => build(pick)}
            onCancel={() => setPick(null)}
          />
        ) : deki && dekigotoOf(deki.id) ? (
          <DekigotoCard
            key={deki.id}
            e={dekigotoOf(deki.id)!}
            fresh={deki.fresh}
            count={found.length}
            onZukan={() => setZukan(true)}
            onClose={() => setDeki(null)}
          />
        ) : teraPick ? (
          <TeraPickCard
            teras={canTera}
            now={myTera?.name ?? null}
            preview={!!teacher}
            onPick={liveIn}
            onCancel={() => setTeraPick(false)}
          />
        ) : ioriPick && ioriOk ? (
          <IoriPickCard now={myIori?.id ?? null} onPick={(i) => sumuIori(i.id)} onCancel={() => setIoriPick(false)} />
        ) : spot === MY_IORI && myIori ? (
          <IoriCard
            iori={myIori}
            shukke={teraMode}
            onNaka={() => setNaka(IORI_NAKA[myIori.id]!(kisetsuOf(nowMs), hour < rise || hour >= set))}
            onMove={() => pickIori?.()}
            onBack={() => sumuIori(null)}
            onClose={() => setSpot(null)}
          />
        ) : spot === MY_TERA && myTera && teraMode ? (
          <TeraCard
            tera={myTera}
            step={step.name}
            tierName={teraTier === 3 ? headTitle(myTera) : TIER_NAME[teraTier]}
            place={placeText(teraTier, myTera)}
            next={nextTeraText(step.n, myTera.big)}
            preview={!!teacher}
            onMove={old || canTera.length < 2 ? undefined : () => setTeraPick(true)}
            onIori={myIori ? undefined : pickIori}
            onClose={() => setSpot(null)}
          />
        ) : spot === MY_HOME && plot && !teraMode ? (
          <HomeCard
            address={addressOf(plot)}
            rank={me.rank}
            land={LAND[tier]}
            inn={innAt(capital, plot)}
            text={IE_TEXT[capital][tier]}
            next={plot.big ? null : nextText(me.n)}
            garden={me.n >= DAIJO && !bigOk ? parts : null}
            onMove={old ? undefined : () => startPick(!!plot.big)}
            onBig={old || plot.big || !bigOk ? undefined : () => startPick(true)}
            onIori={myIori ? undefined : pickIori}
            onClose={() => setSpot(null)}
          />
        ) : spot && guideOf(capital, spot) ? (
          <SpotCard
            key={spot}
            capital={capital}
            name={spot}
            built={back ?? view.built}
            bldgDone={old ? 0 : bldgDone}
            onNaka={setNaka}
            onDouga={setDouga}
            onLook={() => {
              const s = siteOfStage("dairi", "平安京");
              if (s) scene.current?.lookSite(s);
              setSpot(null);
            }}
            onClose={() => setSpot(null)}
          />
        ) : old ? (
          <WalkCard
            at={back}
            max={view.built}
            playing={playing}
            onPick={(b) => walk(b)}
            onPlay={() =>
              playing
                ? setPlaying(false)
                : walk(back >= view.built ? 0 : back, true)
            }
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
            onFocus={() => scene.current?.lookHome(true)}
          />
        )}
      </div>

      {naka && (
        <Overlay label={naka.title} onClose={() => setNaka(null)} className="items-stretch">
          <NakaSheet naka={naka} from={spot} onClose={() => setNaka(null)} />
        </Overlay>
      )}
      {koyomi && (
        <KoyomiSheet
          ms={nowMs}
          ie={hajime?.p ?? null}
          ieName={hajime?.name ?? ""}
          saki={hajime?.name === "大内裏" ? ikisaki.filter((s) => s.name !== "大内裏" && s.name !== "内裏") : hajime?.name === "わが寺" ? ikisaki.filter((s) => s.name !== myTera?.name) : ikisaki}
          onClose={() => setKoyomi(false)}
        />
      )}
      {douga && DOUGA[douga] && (
        <Overlay label="建ったころの姿" onClose={() => setDouga(null)} className="items-center px-5">
          <div className="mx-auto w-full max-w-md rounded-lg bg-rw-paper px-3 pt-1.5 pb-1 text-center" style={{ border: `3px solid ${KIN}` }}>
            <Douga id={douga} onDame={() => setDouga(null)} />
            <button type="button" onClick={() => setDouga(null)} className="min-h-[48px] w-full text-[14px] font-black">
              閉じる
            </button>
          </div>
        </Overlay>
      )}
      {zukan && (
        <ZukanSheet
          found={found}
          ima={okiteiru.map((d) => d.id)}
          built={view.built}
          onClose={() => setZukan(false)}
        />
      )}
      {sheet && (
        <StageSheet
          view={view}
          capital={capital}
          onClose={() => setSheet(false)}
          onGo={(s) => {
            setSheet(false);
            go(s);
          }}
          onWalk={(b) => {
            setSheet(false);
            walk(b);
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
    <div className="mt-1.5 text-[13px] font-black">
      <span className="flex items-baseline justify-between gap-2">
        <span>{name}</span>
        <span className="whitespace-nowrap">{rest}</span>
      </span>
      <span className="relative mt-0.5 block h-2.5 rounded-sm overflow-hidden bg-rw-rule">
        <span
          className="absolute inset-y-0 left-0 opacity-45"
          style={{ width: `${waiting * 100}%`, background: color }}
        />
        <span
          className="relative block h-full transition-[width] duration-1000 motion-reduce:transition-none"
          style={{ width: `${value * 100}%`, background: color }}
        />
      </span>
    </div>
  );
}

/** 図鑑の絵の町（都がぜんぶできた姿）。都ごとに1度作って使い回す */
const zukanWorld = new Map<KyotoCapital, ReturnType<typeof makeWorld>>();
function DekigotoPic({ e, className }: { e: Dekigoto; className: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!cv.current) return;
    const capital = miyakoOf(e) ?? "平安京";
    const w = zukanWorld.get(capital) ?? makeWorld({ capital, built: CAPS[capital].last, wood: 0, men: 0, stock: 0 });
    zukanWorld.set(capital, w);
    drawDekigoto(cv.current, e, w);
  }, [e]);
  return <canvas ref={cv} role="img" aria-label={e.miru} className={className} />;
}

/** 出来事の文：解説と常識、元の本文の一節、くわしく、教材へのリンク */
function DekigotoBun({ e }: { e: Dekigoto }) {
  const h = HONBUN[e.id];
  // 教材は、公開中のときだけ本文へ行ける
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let off = false;
    if (e.text) void getPublishedSlugs().then((s) => !off && setOpen(!s || s.has(e.text!)));
    return () => {
      off = true;
    };
  }, [e]);
  return (
    <>
      <p className="mt-1 text-[14px] leading-relaxed">
        {e.kaisetsu.split("**").map((t, i) =>
          i % 2 ? (
            <strong key={i} style={{ color: AI }}>
              {t}
            </strong>
          ) : (
            t
          ),
        )}
      </p>
      {h && (
        <>
          <blockquote className="mt-2 border-l-[3px] border-[#dcb75e] pl-2.5 text-[14.5px] leading-relaxed" style={SERIF} data-testid="honbun">
            {h.hon}
            <cite className="block text-[12px] not-italic text-rw-ink-soft">
              『{e.src}』{h.maki}
            </cite>
          </blockquote>
          <details
            className="group mt-1"
            onToggle={(ev) => {
              // 開いたら、元の本文と訳が並んで見える所まで送る
              const d = ev.currentTarget,
                card = d.closest("section"),
                hon = d.previousElementSibling as HTMLElement | null;
              if (d.open && card && hon) card.scrollTop = hon.offsetTop - 10;
            }}
          >
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center text-[13px] font-black [&::-webkit-details-marker]:hidden">
              <span className="mr-1.5" aria-hidden>
                <span className="group-open:hidden">▶</span>
                <span className="hidden group-open:inline">▼</span>
              </span>
              くわしく
            </summary>
            <p className="text-[14px] leading-relaxed">
              <span className="mr-1.5 text-[12px] font-black text-rw-ink-soft">訳</span>
              {h.yaku}
            </p>
            <p className="mt-1.5 text-[14px] leading-relaxed">{h.kuwa}</p>
          </details>
        </>
      )}
      {open && (
        <Link
          to={`/read/texts/${e.text}`}
          className="inline-flex min-h-[44px] items-center text-rw-ink underline underline-offset-4"
        >
          本文を読む
        </Link>
      )}
    </>
  );
}
/** 見つけた出来事の解説：出来事と常識を一言、元の本文の一節。「くわしく」で訳とくわしい解説が開く */
function DekigotoCard({
  e,
  fresh,
  count,
  onZukan,
  onClose,
}: {
  e: Dekigoto;
  /** いま初めて見つけた */
  fresh: boolean;
  count: number;
  onZukan: () => void;
  onClose: () => void;
}) {
  return (
    <section
      className="relative max-h-[74vh] overflow-y-auto overscroll-contain rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${AI}` }}
      data-testid="kyoto-dekigoto"
      aria-live="polite"
    >
      <div className="flex items-start gap-2">
        <h2 className="flex-1 leading-tight">
          {fresh && (
            <span className="block text-[12px] font-black" style={{ color: SHU }}>
              見つけた。図鑑に入った（{count}/{DEKIGOTO.length}）
            </span>
          )}
          <span className="text-lg font-black" style={SERIF}>
            {e.name}
          </span>
          <span className="ml-2 whitespace-nowrap text-[12px] font-bold text-rw-ink-soft">
            {e.src}
          </span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="解説を閉じる"
          className="-mr-2 -mt-1.5 shrink-0 w-11 h-11 text-lg font-black text-rw-ink-soft"
        >
          ×
        </button>
      </div>
      <DekigotoBun e={e} />
      <div className="mt-1 flex flex-wrap gap-x-5 text-[13px] font-black">
        <button type="button" onClick={onZukan} className="min-h-[44px] underline underline-offset-4">
          図鑑を見る
        </button>
      </div>
    </section>
  );
}

type Narabe = "時代" | "ジャンル" | "常識";
const IRO = Object.fromEntries(JANRU) as Record<Janru, string>;
const SAKU = Object.fromEntries(SAKUHIN.map((s, i) => [s.name, { ...s, i }]));
/** 図鑑に並ぶ順の、見出しと出来事 */
function naraberu(n: Narabe): readonly (readonly [string, readonly Dekigoto[]])[] {
  const all = [...DEKIGOTO].sort((a, b) => SAKU[a.src].i - SAKU[b.src].i);
  if (n === "時代") return TOKI.map((t, k) => [t, all.filter((e) => SAKU[e.src].toki === k)]);
  if (n === "ジャンル") return JANRU.map(([j]) => [j, all.filter((e) => SAKU[e.src].j === j)]);
  return TEMA.map(([t, ids]) => [t, all.filter((e) => ids.includes(e.id))]);
}
/** 図鑑：出来事の絵を小さく並べて全体を見渡し、押すと1件ずつのページが開く。並べ方は、時代（文学史）・ジャンル・常識の3つ */
function ZukanSheet({
  found,
  ima,
  built,
  onClose,
}: {
  found: readonly string[];
  /** いま町で起きている出来事 */
  ima: readonly string[];
  built: number;
  onClose: () => void;
}) {
  const [narabe, setNarabe] = useState<Narabe>("時代");
  const [page, setPage] = useState<string | null>(null);
  const kumi = naraberu(narabe);
  const toru = kumi.flatMap(([, l]) => l).filter((e) => found.includes(e.id));
  const sagasu = ima.filter((id) => !found.includes(id)).length;
  const e = page ? dekigotoOf(page) : undefined;
  return (
    <Overlay label="図鑑" onClose={onClose} className="items-end">
      <div className="relative mx-auto flex h-[92%] w-full max-w-xl flex-col bg-rw-paper" style={{ borderTop: `3px solid ${AI}` }} data-testid="kyoto-zukan">
        <div className="px-4 pt-1.5 pb-2 shadow-sm">
          <div className="flex items-center">
            <h2 className="flex-1 text-base font-black" style={SERIF}>
              古文常識図鑑　{found.length}/{DEKIGOTO.length}
            </h2>
            <button type="button" onClick={onClose} className="-mr-3 min-h-[44px] px-3 text-[13px] font-bold text-rw-ink-soft">
              閉じる
            </button>
          </div>
          <div className="flex overflow-hidden rounded-md border border-rw-rule" role="group" aria-label="並べ方">
            {(["時代", "ジャンル", "常識"] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={narabe === n}
                onClick={() => setNarabe(n)}
                className="min-h-[44px] flex-1 text-[14px] font-black"
                style={narabe === n ? { background: AI, color: "#fff" } : undefined}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6" data-testid="ichiran">
          {sagasu > 0 && (
            <p className="mt-2 text-[13px] font-black" style={{ color: SHU }}>
              いま町で見つかるものが、あと{sagasu}件ある
            </p>
          )}
          {kumi.map(([t, l]) => (
            <section key={t} className="mt-3">
              <h3 className="flex items-baseline gap-2 border-b border-rw-rule pb-1 text-[15px] font-black" style={SERIF}>
                <span className="flex-1">{t}</span>
                <span className="text-[12px]">
                  {l.filter((d) => found.includes(d.id)).length}/{l.length}
                </span>
              </h3>
              <ul className="mt-2 grid grid-cols-3 gap-x-2 gap-y-2.5 sm:grid-cols-4">
                {l.map((d) => {
                  const ok = found.includes(d.id),
                    now = !ok && ima.includes(d.id);
                  return (
                    <li key={d.id} className="min-w-0">
                      {ok ? (
                        <button type="button" onClick={() => setPage(d.id)} className="block w-full text-left">
                          <DekigotoPic e={d} className="block h-[4.4rem] w-full rounded-md" />
                          <span className="mt-1 block text-[13px] font-black leading-tight" style={SERIF}>
                            {d.name}
                          </span>
                          <Saku name={d.src} />
                        </button>
                      ) : (
                        <>
                          <span
                            className="flex min-h-[4.4rem] flex-col items-center justify-center rounded-md border border-dashed bg-rw-bg px-1 py-1 text-center text-[12px] font-bold leading-tight"
                            style={{ borderColor: now ? SHU : "#cbbd9f" }}
                          >
                            {now && <b style={{ color: SHU }}>いま</b>}
                            <span>{d.itsu}</span>
                            <span>{d.doko}</span>
                            {!basyoReady(d.stage, built) && <span className="text-rw-ink-soft">これから造る所</span>}
                          </span>
                          <span className="mt-1 block text-[13px] font-black leading-tight text-rw-ink-soft">？</span>
                          <Saku name={d.src} />
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {e && <ZukanPage e={e} list={toru} onGo={setPage} onBack={() => setPage(null)} onClose={onClose} />}
      </div>
    </Overlay>
  );
}
/** 作品名。頭の色はジャンル */
function Saku({ name }: { name: string }) {
  return (
    <span className="mt-0.5 flex items-center gap-1 text-[12px] font-bold leading-tight text-rw-ink-soft">
      <span className="h-2.5 w-1 shrink-0 rounded-sm" style={{ background: IRO[SAKU[name].j] }} aria-hidden />
      {name}
    </span>
  );
}
/** 1件のページ：絵、解説、元の本文、文学史の中での位置。前後の出来事へ進める */
function ZukanPage({
  e,
  list,
  onGo,
  onBack,
  onClose,
}: {
  e: Dekigoto;
  list: readonly Dekigoto[];
  onGo: (id: string) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [e]);
  const i = list.findIndex((d) => d.id === e.id),
    s = SAKU[e.src],
    tonari = [SAKUHIN[s.i - 1], s, SAKUHIN[s.i + 1]];
  return (
    <div className="absolute inset-0 flex flex-col bg-rw-paper" data-testid="zukan-page">
      <div className="flex items-center justify-between px-2 shadow-sm">
        <button type="button" onClick={onBack} className="min-h-[48px] px-3 text-[14px] font-black">
          一覧へ
        </button>
        <span className="text-[13px] font-bold text-rw-ink-soft">
          {i + 1}/{list.length}
        </span>
        <button type="button" onClick={onClose} className="min-h-[48px] px-3 text-[14px] font-black">
          閉じる
        </button>
      </div>
      <section ref={ref} className="relative min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <DekigotoPic e={e} className="-mx-4 block h-44 w-[calc(100%+2rem)] max-w-none [@media(max-height:700px)]:h-32" />
        <h2 className="mt-2 text-xl font-black leading-tight" style={SERIF}>
          {e.name}
        </h2>
        <p className="text-[13px] font-bold text-rw-ink-soft">
          {e.itsu}　{e.doko}
        </p>
        <DekigotoBun e={e} />
        <div className="mt-3 border-t border-rw-rule pt-2.5">
          <h3 className="text-[14px] font-black" style={SERIF}>
            文学史の中で　{TOKI[s.toki]}
          </h3>
          <ol className="mt-1.5 grid grid-cols-[1fr_1.35fr_1fr] items-stretch gap-1 text-center">
            {tonari.map((w, k) => (
              <li
                key={k}
                className="flex flex-col justify-center rounded-md px-1 py-1.5 text-[12px] leading-tight"
                style={w ? (k === 1 ? { background: IRO[w.j], color: "#fff" } : { background: "#f1eadb" }) : undefined}
              >
                {w && (
                  <>
                    <span>{k === 1 ? w.j : k ? "次の作品" : "前の作品"}</span>
                    <b className={k === 1 ? "text-[16px]" : "text-[13px]"} style={SERIF}>
                      {w.name}
                    </b>
                    <span>{w.itsu}</span>
                  </>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[14px] leading-relaxed">
            {s.hito}。{s.kai}
          </p>
        </div>
      </section>
      <div className="grid grid-cols-2 border-t border-rw-rule text-[14px] font-black">
        {[list[i - 1], list[i + 1]].map((d, k) => (
          <button key={k} type="button" disabled={!d} onClick={() => d && onGo(d.id)} className={`min-h-[52px] truncate px-3 disabled:invisible ${k ? "border-l border-rw-rule text-right" : "text-left"}`}>
            {d && (k ? `次　${d.name}` : `前　${d.name}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 中を見られる建物。後宮の十二の殿舎は、どれからも後宮の絵へ */
const NAKA: Partial<Record<string, Naka>> = {
  清涼殿: SEIRYODEN,
  紫宸殿: SHISHINDEN,
  ...Object.fromEntries("弘徽殿 登華殿 貞観殿 常寧殿 承香殿 宣耀殿 麗景殿 飛香舎 凝華舎 襲芳舎 昭陽舎 淑景舎".split(" ").map((n) => [n, KOKYU])),
};

/** 押した名所の説明 */
function SpotCard({
  capital,
  name,
  built,
  bldgDone,
  onLook,
  onNaka,
  onDouga,
  onClose,
}: {
  capital: KyotoCapital;
  name: string;
  /** 造っている内裏の、でき上がった棟の数 */
  bldgDone: number;
  /** 1棟ずつ見られる所まで寄る */
  onLook: () => void;
  /** 建物の中を見る */
  onNaka: (naka: Naka) => void;
  /** 建ったころの姿の動画を見る（段階の id） */
  onDouga: (id: string) => void;
  /** 完成した段階の数 */
  built: number;
  onClose: () => void;
}) {
  const g = guideOf(capital, name);
  const [open, setOpen] = useState(false);
  // 教材は、公開中のときだけ本文へ行ける
  const [yomeru, setYomeru] = useState(false);
  const textId = g?.yomu?.id;
  useEffect(() => {
    let off = false;
    setYomeru(false);
    if (textId) void getPublishedSlugs().then((s) => !off && setYomeru(!s || s.has(textId)));
    return () => {
      off = true;
    };
  }, [textId]);
  if (!g) return null;
  // 内裏の1棟なら、何番目に建つか
  const naka = capital === "平安京" ? NAKA[name] : undefined;
  // 歩く作品への入口は、先生にだけ出す（docs/aruku.md）
  const aruku = capital === "平安京" && hasAdminSession() ? MIYAKO_IRIGUCHI[name] : undefined;
  const nth = capital === "平安京" ? DAIRI.findIndex((b) => b.name === name) : -1;
  const id =
    SITES.find((s) => s.cap === capital && s.name === name)?.id ??
    (nth >= 0 ? "dairi" : undefined) ??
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
        {no > built && !(no === built + 1 && nth >= 0 && nth < bldgDone) && (
          <span
            className="mt-1 shrink-0 text-[12px] font-black"
            style={{ color: SHU }}
          >
            {no !== built + 1
              ? `${no}番目に造る`
              : nth > bldgDone
                ? "これから建てる"
                : "工事中"}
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
      {DOUGA[id] && no <= built && (
        <button type="button" onClick={() => onDouga(id)} className="mt-1 mr-4 min-h-[44px] text-[13px] font-black underline underline-offset-4">
          建ったころの姿を動画で見る
        </button>
      )}
      {g.now && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-rw-ink-soft">
          <span className="font-black">今</span>　{g.now}
        </p>
      )}
      {g.yomu && yomeru && (
        <Link
          to={`/read/texts/${g.yomu.id}`}
          className="mt-1 mr-4 inline-flex min-h-[44px] items-center text-[13px] font-black underline underline-offset-4"
        >
          『{g.yomu.name}』の本文を読む
        </Link>
      )}
      {naka && (no <= built || nth < bldgDone) && (
        <button type="button" onClick={() => onNaka(naka)} className="mt-1 mr-4 min-h-[44px] text-[13px] font-black underline underline-offset-4">
          {naka.osu ?? "中を見る"}
        </button>
      )}
      {aruku && (
        <a href={aruku} className="mt-1 mr-4 inline-flex min-h-[44px] items-center text-[13px] font-black underline underline-offset-4">
          ここを歩く
        </a>
      )}
      {name === "内裏" && no <= built + 1 && (
        <button
          type="button"
          onClick={onLook}
          className="mt-1 mr-4 min-h-[44px] text-[13px] font-black underline underline-offset-4"
        >
          建物をひとつずつ見る
        </button>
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

/** 家を建てる土地を選ぶ */
function PickCard({
  at,
  inn,
  lead,
  moving,
  onBuild,
  onCancel,
}: {
  at: Plot;
  /** 名高い邸宅のあった所なら、その名 */
  inn: string | null;
  lead: string;
  moving: boolean;
  onBuild: () => void;
  onCancel: () => void;
}) {
  return (
    <section
      className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${MATSU}` }}
      data-testid="kyoto-pick"
    >
      <p className="text-[12px] font-bold text-rw-ink-soft">{lead}</p>
      <p className="mt-0.5 text-lg font-black leading-tight" style={SERIF} aria-live="polite">
        {addressOf(at)}
      </p>
      {inn && <p className="mt-0.5 text-[13px] font-bold">{inn}があった所</p>}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-11 rounded-lg border border-rw-rule px-4 text-sm font-black"
        >
          やめる
        </button>
        <button
          type="button"
          onClick={onBuild}
          className="flex-1 h-11 rounded-lg text-sm font-black text-white"
          style={{ background: MATSU }}
        >
          {moving ? "ここへ移る" : "ここに建てる"}
        </button>
      </div>
    </section>
  );
}

/** 住む寺を選ぶ（今の都で建っている寺だけ） */
function TeraPickCard({
  teras,
  now,
  preview,
  onPick,
  onCancel,
}: {
  teras: readonly Tera[];
  now: string | null;
  preview: boolean;
  onPick: (t: Tera) => void;
  onCancel: () => void;
}) {
  return (
    <section
      className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${SUMI}` }}
      data-testid="kyoto-tera-pick"
    >
      <p className="text-[12px] font-bold text-rw-ink-soft">
        {preview ? "出家した生徒の画面の見本。" : ""}出家した人は、家の代わりに寺に住む。住む寺を選ぶ
      </p>
      <div className="mt-2 grid gap-1.5">
        {teras.map((t) => (
          <button
            key={t.name}
            type="button"
            onClick={() => onPick(t)}
            aria-pressed={t.name === now}
            className="min-h-[44px] rounded-lg border-2 px-3 py-1.5 text-left"
            style={{ borderColor: t.name === now ? SUMI : "var(--rw-rule)" }}
          >
            <span className="text-[15px] font-black" style={SERIF}>
              {t.name}
            </span>
            <span className="ml-2 text-[12px] font-bold text-rw-ink-soft">寺の長＝{t.head ?? "呼び名は不明"}</span>
            <span className="block text-[11.5px] font-bold text-rw-ink-soft">
              {t.big ? "大きな寺。自分の坊は権律師（法橋）から" : "自分の坊は伝灯大法師位から"}
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onCancel} className="mt-2 h-11 rounded-lg border border-rw-rule px-4 text-sm font-black">
        やめる
      </button>
    </section>
  );
}

/** 山里の色 */
const IORI_IRO = "#6b5a2c";

/** 山里の庵を結ぶ所を選ぶ */
function IoriPickCard({ now, onPick, onCancel }: { now: string | null; onPick: (i: Iori) => void; onCancel: () => void }) {
  return (
    <section className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg" style={{ borderTop: `3px solid ${IORI_IRO}` }} data-testid="kyoto-iori-pick">
      <p className="text-[12px] font-bold text-rw-ink-soft">都を離れて、山里に住む。点数や位は変わらず、いつでも都へ戻れる。住む所を選ぶ</p>
      <div className="mt-2 grid max-h-[42vh] gap-1.5 overflow-y-auto">
        {IORI.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => onPick(i)}
            aria-pressed={i.id === now}
            className="min-h-[44px] rounded-lg border-2 px-3 py-1.5 text-left"
            style={{ borderColor: i.id === now ? IORI_IRO : "var(--rw-rule)" }}
          >
            <span className="text-[15px] font-black" style={SERIF}>
              {i.name}
            </span>
            <span className="ml-2 text-[12px] font-bold text-rw-ink-soft">
              都の{i.muki} 約{i.km}km
            </span>
            <span className="block text-[11.5px] font-bold text-rw-ink-soft">{i.yukari}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onCancel} className="mt-2 h-11 rounded-lg border border-rw-rule px-4 text-sm font-black">
        やめる
      </button>
    </section>
  );
}

/** 住んでいる庵 */
function IoriCard({
  iori,
  shukke,
  onNaka,
  onMove,
  onBack,
  onClose,
}: {
  iori: Iori;
  shukke: boolean;
  onNaka: () => void;
  onMove: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  return (
    <section className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg" style={{ borderTop: `3px solid ${IORI_IRO}` }} data-testid="kyoto-iori" aria-live="polite">
      <div className="flex items-start gap-2">
        <h2 className="flex-1 leading-tight">
          <span className="block text-[11px] font-bold text-rw-ink-soft">
            都の{iori.muki} 約{iori.km}km
          </span>
          <span className="text-lg font-black" style={SERIF}>
            {MY_IORI}
          </span>
          <span className="ml-2 text-[13px] font-bold">
            {iori.name}（{iori.yomi}）
          </span>
        </h2>
        <button type="button" onClick={onClose} aria-label="説明を閉じる" className="-mr-2 -mt-1.5 shrink-0 w-11 h-11 text-lg font-black text-rw-ink-soft">
          ×
        </button>
      </div>
      <p className="mt-1 text-[14px] leading-relaxed">{iori.text}</p>
      <blockquote className="mt-2 border-l-[3px] border-[#dcb75e] pl-2.5 text-[14.5px] leading-relaxed" style={SERIF}>
        {iori.hon[0]}
        <span className="block text-[12.5px] text-rw-ink-soft">
          {iori.hon[1]}（{iori.hon[2]}）
        </span>
      </blockquote>
      {(shukke || iori.id !== "uji") && (
        <p className="mt-2 text-[12.5px] leading-relaxed text-rw-ink-soft">
          {shukke ? "寺に入った僧が、もう一度寺を離れて山里などにこもることを「遁世」という。" : "出家しないまま山里に住む人もいた。『源氏物語』の八の宮がそうである。"}
        </p>
      )}
      <button type="button" onClick={onNaka} className="mt-2 h-11 w-full rounded-lg text-sm font-black text-white" style={{ background: IORI_IRO }}>
        庵の中を見る
      </button>
      <div className="mt-1 flex flex-wrap gap-x-5 text-[13px] font-black">
        <button type="button" onClick={onMove} className="min-h-[44px] underline underline-offset-4">
          ほかの山里へ移る
        </button>
        <button type="button" onClick={onBack} className="min-h-[44px] underline underline-offset-4">
          都へ戻る
        </button>
      </div>
    </section>
  );
}

/** 住んでいる寺：寺での立場・修行の段と、その寺の説明 */
function TeraCard({
  tera,
  step,
  tierName,
  place,
  next,
  preview,
  onMove,
  onIori,
  onClose,
}: {
  /** 山里の庵を選ぶ（平安京だけ） */
  onIori?: () => void;
  tera: Tera;
  step: string;
  tierName: string;
  place: string;
  next: string | null;
  preview: boolean;
  onMove?: () => void;
  onClose: () => void;
}) {
  return (
    <section
      className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${SUMI}` }}
      data-testid="kyoto-tera"
      aria-live="polite"
    >
      <div className="flex items-start gap-2">
        <h2 className="flex-1 leading-tight">
          <span className="block text-[11px] font-bold text-rw-ink-soft">
            {preview ? "見本　" : ""}修行の段 {step}
          </span>
          <span className="text-lg font-black" style={SERIF}>
            {MY_TERA}
          </span>
          <span className="ml-2 text-[13px] font-bold">{tera.name}</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="説明を閉じる"
          className="-mr-2 -mt-1.5 shrink-0 w-11 h-11 text-lg font-black text-rw-ink-soft"
        >
          ×
        </button>
      </div>
      <p className="mt-0.5 text-[14px] font-black" style={{ color: SUMI }}>
        {tierName}
      </p>
      <p className="mt-1 text-[14px] leading-relaxed">{place}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-rw-ink-soft">{tera.text}</p>
      {next && <p className="mt-1.5 text-[13px] font-bold leading-relaxed">{next}</p>}
      <div className="mt-1 flex flex-wrap gap-x-5 text-[13px] font-black">
        {!preview && (
          <Link to="/ranking" className="inline-flex min-h-[44px] items-center underline underline-offset-4">
            修行の道へ
          </Link>
        )}
        {onMove && (
          <button type="button" onClick={onMove} className="min-h-[44px] underline underline-offset-4">
            ほかの寺へ移る
          </button>
        )}
        {onIori && (
          <button type="button" onClick={onIori} className="min-h-[44px] underline underline-offset-4">
            山里に庵を結ぶ
          </button>
        )}
      </div>
    </section>
  );
}

/** 自分の家：住所・広さと、その位の人の住まい */
function HomeCard({
  address,
  rank,
  land,
  inn,
  text,
  next,
  garden,
  onMove,
  onBig,
  onIori,
  onClose,
}: {
  /** 山里の庵を選ぶ（平安京だけ） */
  onIori?: () => void;
  address: string;
  rank: string;
  land: string;
  inn: string | null;
  text: string;
  next: string | null;
  /** 太政大臣で院がまだのとき、よみがえった所の数 */
  garden: number | null;
  /** 「あゆみ」で見ているときは移れない */
  onMove?: () => void;
  onBig?: () => void;
  onClose: () => void;
}) {
  return (
    <section
      className="max-h-[74vh] overflow-y-auto overscroll-contain rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${MATSU}` }}
      data-testid="kyoto-home"
      aria-live="polite"
    >
      <div className="flex items-start gap-2">
        <h2 className="flex-1 leading-tight">
          <span className="block text-[11px] font-bold text-rw-ink-soft">
            {rank}　敷地 {land}
          </span>
          <span className="text-lg font-black" style={SERIF}>
            {MY_HOME}
          </span>
          <span className="ml-2 text-[13px] font-bold">{address}</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="説明を閉じる"
          className="-mr-2 -mt-1.5 shrink-0 w-11 h-11 text-lg font-black text-rw-ink-soft"
        >
          ×
        </button>
      </div>
      {inn && <p className="mt-0.5 text-[13px] font-bold">{inn}があった所</p>}
      <p className="mt-1 text-[14px] leading-relaxed">{text}</p>
      {next && <p className="mt-1.5 text-[13px] font-bold leading-relaxed">{next}</p>}
      {/* 賜り物の棚（2026-12-21 ユーザー指示「アワードを家に飾れるように」。地図には印を出さない＝「1と2だけで良い」） */}
      <TamawariShelf />
      {/* 襲の衣箱（宮仕えの道だけ。lib/kasane） */}
      {readSugata() === "miyazukae" && <KasaneChest className="mt-1 border-t border-rw-rule pt-1" />}
      {garden !== null && (
        <Link to="/garden" className="mt-1.5 block text-[13px] font-bold leading-relaxed text-rw-ink underline underline-offset-4">
          読解の庭の院をすべてよみがえらせると、四町の家を建てられる（いま {garden}/{ESTATE_PARTS.length}）›
        </Link>
      )}
      {onBig && (
        <button
          type="button"
          onClick={onBig}
          className="mt-2 w-full h-11 rounded-lg text-sm font-black text-white"
          style={{ background: MATSU }}
        >
          四町の家を建てる
        </button>
      )}
      {onMove && (
        <button
          type="button"
          onClick={onMove}
          className="mt-1 min-h-[44px] text-[13px] font-black underline underline-offset-4"
        >
          ほかの土地へ移る
        </button>
      )}
      {onIori && (
        <button type="button" onClick={onIori} className="mt-1 ml-5 min-h-[44px] text-[13px] font-black underline underline-offset-4">
          山里に庵を結ぶ
        </button>
      )}
    </section>
  );
}

/** 「あゆみ」で見ている所の一言 */
const walkText = (built: number): string =>
  KYOTO_STAGES[built - 1]?.done ?? "都づくりが始まる前";

/** あゆみ：都づくりの前から今までを、1段ずつ見返す */
function WalkCard({
  at,
  max,
  playing,
  onPick,
  onPlay,
}: {
  at: number;
  max: number;
  playing: boolean;
  onPick: (built: number) => void;
  onPlay: () => void;
}) {
  const step = "shrink-0 w-11 h-11 rounded-lg border border-rw-rule text-base font-black disabled:opacity-35";
  return (
    <section
      className="rounded-xl border border-rw-rule bg-rw-paper px-3.5 py-3 shadow-lg"
      style={{ borderTop: `3px solid ${KIN}` }}
      data-testid="kyoto-walk"
    >
      <p className="text-[12px] font-black" style={{ color: SHU }}>
        都のあゆみ {at}/{max}
      </p>
      <p className="mt-0.5 text-lg font-black leading-snug" style={SERIF} aria-live="polite">
        {walkText(at)}
      </p>
      <input
        type="range"
        min={0}
        max={max}
        value={at}
        onChange={(e) => onPick(Number(e.target.value))}
        aria-label="見る段階"
        aria-valuetext={walkText(at)}
        className="mt-1 block w-full h-11"
        style={{ accentColor: SHU }}
      />
      <div className="flex items-center gap-2">
        <button type="button" className={step} aria-label="前の段階" disabled={at <= 0} onClick={() => onPick(at - 1)}>
          ‹
        </button>
        <button
          type="button"
          onClick={onPlay}
          className="flex-1 h-11 rounded-lg text-sm font-black text-white"
          style={{ background: SHU }}
        >
          {playing ? "止める" : at >= max ? "はじめから再生" : "再生"}
        </button>
        <button type="button" className={step} aria-label="次の段階" disabled={at >= max} onClick={() => onPick(at + 1)}>
          ›
        </button>
      </div>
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
            name="みんなの正解数"
            value={wood}
            waiting={gathered}
            color={KIN}
            rest={
              view.lackTotal > 0 ? `あと ${n(view.lackTotal)}問` : "そろった"
            }
          />
          <Bar
            name={`${n(c.each)}問以上 正解した人`}
            value={men}
            color="#6f8f73"
            rest={
              view.lackPeople > 0 ? `あと ${n(view.lackPeople)}人` : "そろった"
            }
          />
          {c.id === "dairi" && (
            <p className="mt-2 text-[13px] font-black" data-testid="kyoto-bldg">
              {DAIRI.length}棟のうち{dairiProgress(Math.min(wood, men)).done}
              棟ができた。いまは
              {
                DAIRI[
                  Math.min(
                    DAIRI.length - 1,
                    dairiProgress(Math.min(wood, men)).done,
                  )
                ].name
              }
            </p>
          )}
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
              いま工事に使っている正解 残り{n(left)}問ぶん
            </span>
          )}
          {next > 0 && (
            <span className="block">
              新しい正解 {n(next)}問ぶんは 次の日の出から使う
            </span>
          )}
        </p>
      )}
      {c && quiz && (
        <Link
          to="/"
          className="mt-2 block rounded-lg border-2 border-rw-rule px-3 py-2 text-center text-[13px] font-black text-rw-ink no-underline"
        >
          クイズに正解して都を造る ›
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
  onWalk,
}: {
  view: KyotoView;
  capital: KyotoCapital;
  onClose: () => void;
  onGo: (s: KyotoStage) => void;
  /** でき上がったときの都を「あゆみ」で見る（完成した段階の数） */
  onWalk: (built: number) => void;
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
                {(done || can) && (
                  <button
                    type="button"
                    onClick={() => (done ? onWalk(i + 1) : onGo(s))}
                    className="px-2 py-1 text-[12px] font-bold text-rw-ink-soft"
                  >
                    {done ? "できたとき ›" : "見に行く ›"}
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

/** 今日の暦：旧暦の日付と月、天一神の方角（方塞がり）、行き先を選ぶと方違えの道 */
function KoyomiSheet({
  ms,
  ie,
  ieName,
  saki,
  onClose,
}: {
  ms: number;
  /** どこから見るか（平安京で、天一神の図を出すときだけ） */
  ie: Pt | null;
  ieName: string;
  /** 行き先：できている名所 */
  saki: readonly { name: string; p: Pt }[];
  onClose: () => void;
}) {
  const k = kyureki(ms),
    e = kanshi(ms),
    t = tenichi(ms),
    m = k && tsukiNoNa(k.day),
    mada = madaSaki(ms),
    // 行事は平安京の宮中のものなので、平安京のときだけ出す
    gyoji = mada ? [mada] : ie ? gyojiOf(ms) : [];
  const fusagu = useMemo(() => (ie && t.muki !== null ? saki.filter((s) => hogaku(ie, s.p) === t.muki) : []), [ie, saki, t.muki]);
  const [erabu, setErabu] = useState<string | null>(null);
  const iku = saki.find((s) => s.name === erabu) ?? fusagu[0];
  const dame = !!iku && fusagu.includes(iku);
  const yado = ie && iku && dame && t.muki !== null ? tomaru(ie, iku.p, t.muki) : null;
  const made = new Date(ms + 9 * 3600e3 + (t.ato - 1) * 86400e3);
  const hiMade = t.ato === 1 ? "今日まで" : `${made.getUTCMonth() + 1}月${made.getUTCDate()}日まで`;
  const kiru = (w: string) => w.replace(/^(左京|右京) /, "$1の");
  return (
    <Overlay label="今日の暦" onClose={onClose} className="items-end">
      <div className="mx-auto max-h-[92%] w-full max-w-xl overflow-auto bg-rw-paper px-4 pb-6" style={{ borderTop: `3px solid ${KIN}` }} data-testid="kyoto-koyomi">
        <div className="sticky top-0 z-10 -mx-4 flex items-center bg-rw-paper px-4">
          <h2 className="flex-1 text-base font-black" style={SERIF}>
            今日の暦
          </h2>
          <button type="button" onClick={onClose} className="-mr-3 min-h-[48px] px-3 text-[13px] font-bold text-rw-ink-soft">
            閉じる
          </button>
        </div>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            {k && (
              <>
                <p className="text-[24px] font-black leading-tight" style={SERIF}>
                  {k.uruu && "閏"}
                  {k.name}　{k.hi}
                </p>
                <p className="mt-0.5 text-[13px] font-bold text-rw-ink-soft">
                  {k.yomi}。旧暦の{k.tsuki}で、季節は{k.kisetsu}
                </p>
              </>
            )}
            <p className="mt-0.5 text-[13px] font-bold text-rw-ink-soft">
              {e.name}（{e.yomi}）の日
            </p>
          </div>
          {k && <TsukiE day={k.day} />}
        </div>
        {m && (
          <p className="mt-2 text-[14px] leading-relaxed">
            <strong style={{ color: AI }}>{m.name}</strong>　{m.text}
          </p>
        )}
        {gyoji.map((g) => (
          <GyojiBun key={g.id} g={g} />
        ))}
        {ie && (
          <section className="mt-3 border-t border-rw-rule pt-3">
            <h3 className="text-[16px] font-black" style={SERIF}>
              {t.muki === null ? "今日は、どの方角も塞がらない" : `${HOGAKU[t.muki]}が塞がっている`}
            </h3>
            <p className="mt-1 text-[14px] leading-relaxed">
              {t.muki === null ? (
                <>天一神（なかがみ）は{hiMade}天に上っている。どこへでも、まっすぐ出かけられる。</>
              ) : (
                <>
                  天一神（なかがみ）が{hiMade}
                  {HOGAKU[t.muki]}にいる。<strong style={{ color: AI }}>神のいる方角へ出かけるのをさけることを「方塞がり」という。</strong>
                </>
              )}
            </p>
            <HogakuE ie={ie} ieName={ieName} muki={t.muki} saki={saki} iku={iku} yado={yado} onPick={setErabu} />
            {t.muki !== null && (
              <label className="mt-2 flex items-center gap-2 text-[14px] font-black">
                行き先
                <select value={iku?.name ?? ""} onChange={(ev) => setErabu(ev.target.value)} className="min-h-[44px] min-w-0 flex-1 rounded-md border border-rw-rule bg-white px-2 text-[16px] font-bold">
                  {!iku && <option value="">選ぶ</option>}
                  {fusagu.length > 0 && (
                    <optgroup label="塞がっている">
                      {fusagu.map((s) => (
                        <option key={s.name}>{s.name}</option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="まっすぐ行ける">
                    {saki.filter((s) => !fusagu.includes(s)).map((s) => (
                      <option key={s.name}>{s.name}</option>
                    ))}
                  </optgroup>
                </select>
              </label>
            )}
            {t.muki !== null && fusagu.length === 0 && (
              <p className="mt-2 text-[14px] leading-relaxed">塞がった方角に、できている名所は無い。</p>
            )}
            {t.muki !== null && iku && (
              <p className="mt-2 text-[14px] leading-relaxed" data-testid="katatagae">
                {!dame ? (
                  <>
                    {iku.name}は{ieName}の{HOGAKU[hogaku(ie, iku.p)]}。塞がっていないので、まっすぐ行ける。
                  </>
                ) : yado ? (
                  <>
                    {iku.name}は塞がっている。前の夜に{kiru(addressOf({ x: Math.floor(yado[0]), y: Math.floor(yado[1]) }))}の知り合いの家へ行って泊まり、そこから向かう。
                    <strong style={{ color: AI }}>これが「方違え」。</strong>
                  </>
                ) : (
                  <>{iku.name}は塞がっている。神が動くのを待つ。</>
                )}
              </p>
            )}
          </section>
        )}
      </div>
    </Overlay>
  );
}
/** 今日の行事：名と説明、つなぐ教材 */
function GyojiBun({ g }: { g: Gyoji }) {
  // 教材は、公開中のときだけ本文へ行ける
  const [yomu, setYomu] = useState<NonNullable<Gyoji["yomu"]>>([]);
  useEffect(() => {
    let off = false;
    if (g.yomu) void getPublishedSlugs().then((s) => !off && setYomu(g.yomu!.filter((y) => !s || s.has(y.id))));
    return () => {
      off = true;
    };
  }, [g.yomu]);
  return (
    <section className="mt-3 border-t border-rw-rule pt-3" data-testid="gyoji">
      <h3 className="text-[16px] font-black" style={SERIF}>
        {g.name}
        {g.yomi && <span className="ml-2 text-[12px] font-bold text-rw-ink-soft">{g.yomi}</span>}
      </h3>
      <p className="mt-1 text-[14px] leading-relaxed">
        {g.text.split("**").map((t, i) =>
          i % 2 ? (
            <strong key={i} style={{ color: AI }}>
              {t}
            </strong>
          ) : (
            t
          ),
        )}
      </p>
      {yomu.map((y) => (
        <Link key={y.id} to={`/read/texts/${y.id}`} className="mr-4 inline-flex min-h-[44px] items-center text-[13px] font-black underline underline-offset-4">
          「{y.name}」の本文を読む
        </Link>
      ))}
    </section>
  );
}
/** 今夜の月の形 */
function TsukiE({ day }: { day: number }) {
  const a = ((day - 1) / 29.53) * Math.PI * 2, // 朔が 0、望が π
    r = 27,
    x = Math.cos(a) * r,
    migi = a <= Math.PI; // 満ちる間は右が光る
  return (
    <svg viewBox="0 0 72 72" className="h-[72px] w-[72px] shrink-0" role="img" aria-label="今夜の月の形">
      <rect width="72" height="72" rx="10" fill="#2c3652" />
      <circle cx="36" cy="36" r={r} fill="#47506b" />
      <path d={`M36 ${36 - r}A${r} ${r} 0 0 ${migi ? 1 : 0} 36 ${36 + r}A${Math.abs(x).toFixed(2)} ${r} 0 0 ${x > 0 === migi ? 0 : 1} 36 ${36 - r}Z`} fill="#f7e7b4" />
    </svg>
  );
}
/** 都の図（上が北）。塞がった方角に色を付け、行き先までの道を引く */
function HogakuE({ ie, ieName, muki, saki, iku, yado, onPick }: { ie: Pt; ieName: string; muki: number | null; saki: readonly { name: string; p: Pt }[]; iku?: { name: string; p: Pt }; yado: Pt | null; onPick: (name: string) => void }) {
  const B = [-6, -13, 50, 45] as const;
  const han = (d: number): string => {
    const a = (d * Math.PI) / 180;
    return `${(ie[0] + Math.sin(a) * 90).toFixed(2)},${(ie[1] - Math.cos(a) * 90).toFixed(2)}`;
  };
  // 名札：左右の端では内側へ寄せる
  const fuda = (p: Pt, t: string, c: string, dy = -2, yoko = 0) => {
    const w = t.length * 2.5 + 1.2,
      x = Math.max(B[0] + w / 2 + 0.4, Math.min(B[2] - w / 2 - 0.4, p[0] + yoko * (w / 2 + 1.8)));
    return (
      <g key={t} pointerEvents="none">
        <rect x={x - w / 2} y={p[1] + dy - 2.7} width={w} height={3.5} rx={0.7} fill="#fffdf6" stroke={c} strokeWidth={0.2} />
        <text x={x} y={p[1] + dy} textAnchor="middle" fontSize={2.5} fontWeight={900} fill={c}>
          {t}
        </text>
      </g>
    );
  };
  const michi = iku && muki !== null ? [ie, ...(yado ? [yado] : []), iku.p] : [];
  return (
    <svg viewBox={`${B[0]} ${B[1]} ${B[2] - B[0]} ${B[3] - B[1]}`} className="mx-auto mt-2 block max-h-[46vh] w-full rounded-md border border-rw-rule bg-[#e6e7c9]" role="img" aria-label={muki === null ? "都の図。塞がった方角は無い" : `都の図。${ieName}から見て${HOGAKU[muki]}が塞がっている`}>
      <rect x={0} y={-2} width={32} height={38} fill="#f7efda" stroke="#b9a67c" strokeWidth={0.3} />
      {[4, 8, 12, 16, 20, 24, 28].map((v) => (
        <g key={v} stroke="#dccfae" strokeWidth={v === 16 ? 0.9 : 0.25}>
          <line x1={v} y1={v === 16 ? 8 : -2} x2={v} y2={36} />
          {v !== 16 && <line x1={0} y1={v} x2={32} y2={v} />}
        </g>
      ))}
      {[16, 32].map((v) => (
        <line key={v} x1={0} y1={v} x2={32} y2={v} stroke="#dccfae" strokeWidth={0.25} />
      ))}
      <rect x={12} y={-2} width={8} height={10} fill="#e9d9b0" stroke="#b9a67c" strokeWidth={0.3} />
      <path d="M34.5 -13L35 -3 35 15 34.5 18 33.2 21.5 33 45" fill="none" stroke="#9cc4d6" strokeWidth={1} />
      {muki !== null && <polygon points={`${ie[0]},${ie[1]} ${han(muki * 45 - 22.5)} ${han(muki * 45)} ${han(muki * 45 + 22.5)}`} fill={SHU} fillOpacity={0.2} stroke={SHU} strokeWidth={0.25} strokeDasharray="0.9 0.6" />}
      {(["北", "東", "南", "西"] as const).map((h, i) => (
        <text key={h} x={[16, 48.2, 16, -4.4][i]} y={[-10.2, 17, 44.2, 17][i]} textAnchor="middle" fontSize={2.8} fontWeight={900} fill="#7a6a4c">
          {h}
        </text>
      ))}
      {saki.map((s) => (
        <g key={s.name} onClick={() => onPick(s.name)} className="cursor-pointer">
          <circle cx={s.p[0]} cy={s.p[1]} r={2.2} fill="transparent" />
          <circle cx={s.p[0]} cy={s.p[1]} r={0.75} fill={muki !== null && hogaku(ie, s.p) === muki ? SHU : "#8b7b5c"} />
        </g>
      ))}
      {michi.length > 1 && <polyline points={michi.map((p) => p.join(",")).join(" ")} fill="none" stroke={yado ? AI : "#2f6b52"} strokeWidth={0.8} strokeLinejoin="round" pointerEvents="none" />}
      <circle cx={ie[0]} cy={ie[1]} r={1.1} fill={AI} />
      {yado && <circle cx={yado[0]} cy={yado[1]} r={1.1} fill="#fffdf6" stroke={AI} strokeWidth={0.6} pointerEvents="none" />}
      {iku && muki !== null && <circle cx={iku.p[0]} cy={iku.p[1]} r={1.1} fill={yado ? SHU : "#2f6b52"} pointerEvents="none" />}
      {iku && muki !== null && fuda(iku.p, iku.name, yado ? SHU : "#2f6b52", iku.p[1] < ie[1] ? -2 : 4.6)}
      {yado && iku && fuda(yado, "泊まる家", AI, 0.9, yado[0] * 2 < ie[0] + iku.p[0] ? -1 : 1)}
      {fuda(ie, ieName, AI, iku && iku.p[1] < ie[1] ? 4.6 : -2)}
    </svg>
  );
}

/** 建ったころの姿の動画（段階の id → 動画と、下に添える一言）。模型と書き出しは E:/A2A/_work/ の toshodaiji-3d/・rajomon-3d/・byodoin-3d/・hosshoji-3d/・suzakumon-3d/・suzakuoji-3d/・daigokuden-3d/・daibutsu-3d/・dairi-3d/・suzaku-heian-3d/・daidairi-3d/・shinden-3d/・higashisanjo-3d/・tsuchimikado-3d/・toji-3d/・ichi-3d/・shinsenen-3d/・ninnaji-3d/・hojoji-3d/・sanjusangendo-3d/ */
const DOUGA: Partial<Record<string, { src: string; label: string; note: string[] }>> = {
  "heijo-suzakumon": {
    src: suzakumonMp4,
    label: "建ったころの平城宮の朱雀門。軒を見上げてから昇り、全体を見る",
    note: ["映像は想像による復元。", "奈良文化財研究所の復原図をもとに作成。"],
  },
  "heijo-suzaku": {
    src: suzakuojiMp4,
    label: "できたころの平城京の朱雀大路。大路の上へ昇り、突き当たりの朱雀門を見る",
    note: ["映像は想像による復元。", "大路の幅と溝は発掘の報告をもとに作成。"],
  },
  "heijo-daigokuden": {
    src: daigokudenMp4,
    label: "建ったころの平城宮の大極殿。正面から昇り、広場と回廊まで見わたす",
    note: ["映像は想像による復元。", "奈良文化財研究所の復原図をもとに作成。"],
  },
  daibutsu: {
    src: daibutsuMp4,
    label: "開眼のころの東大寺の大仏殿。扉をくぐり、大仏の顔の高さまで昇る",
    note: ["映像は想像による復元。", "大仏殿の大きさは奈良文化財研究所の研究、大仏は東大寺要録の寸法をもとに作成。"],
  },
  dairi: {
    src: dairiMp4,
    label: "平安宮の内裏。紫宸殿の南庭から屋根の上へ昇り、清涼殿の東庭へ降りる",
    note: ["映像は想像による復元。", "殿舎の配置は発掘調査の図、紫宸殿の大きさは今の京都御所をもとに作成。"],
  },
  suzaku: {
    src: suzakuMp4,
    label: "できたころの平安京の朱雀大路。羅城門の上を越えて、大路を北へ進む",
    note: ["映像は想像による復元。", "大路の幅と溝は延喜式をもとに作成。町の家や人は推定。"],
  },
  daidairi: {
    src: daidairiMp4,
    label: "平安宮の朝堂院。応天門をこえて北へ進み、大極殿の前へ降りる",
    note: ["映像は想像による復元。", "配置は京都市の発掘資料の図をもとに作成。高さと色は推定。"],
  },
  shinden: {
    src: shindenMp4,
    label: "寝殿造の屋敷が並ぶ町。空から降りて、東三条殿の寝殿と池へ近づく",
    note: ["映像は想像による復元。", "まわりの屋敷の配置と形は推定。"],
  },
  higashisanjo: {
    src: higashisanjoMp4,
    label: "藤原氏の東三条殿。池をわたり、反橋をこえて寝殿の南庭へ進む",
    note: ["映像は想像による復元。", "配置は太田静六・川本重雄の復元図をもとに作成。高さと色は推定。"],
  },
  tsuchimikado: {
    src: tsuchimikadoMp4,
    label: "藤原道長の土御門殿の秋。遣水のほとりから池をこえて、寝殿を見る",
    note: ["紫式部日記の冒頭のころ（1008年）の姿。", "映像は想像による復元。配置は太田静六の復原図をもとに作成。"],
  },
  toji: {
    src: tojiMp4,
    label: "羅城門の西に西寺、東に東寺。九条大路の南を東へ進み、東寺の南大門の前へ",
    note: ["映像は想像による復元。", "配置は東寺の伽藍復元図をもとに作成。西寺は東寺を左右に返した形。高さと色は推定。"],
  },
  ichi: {
    src: ichiMp4,
    label: "東市。七条大路から南門を入り、店（肆）の並ぶあいだを市楼の前へ",
    note: ["映像は想像による復元。", "配置は中村の想定復原図をもとに作成。店の形・売り物・人は推定。"],
  },
  shinsenen: {
    src: shinsenenMp4,
    label: "大内裏の南東の神泉苑。池をわたり、緑釉瓦の乾臨閣の前へ",
    note: ["映像は想像による復元。", "配置は京都市の復元想定図をもとに作成。高さと形は推定。"],
  },
  ninnaji: {
    src: ninnajiMp4,
    label: "大内山のふもとの仁和寺。南大門から金堂へ進み、右に八角円堂を見る",
    note: ["映像は想像による復元。", "平安時代の配置は分かっていない。八角円堂は発掘の位置、ほかは今の境内の位置に置いた。形は推定。"],
  },
  hojoji: {
    src: hojojiMp4,
    label: "藤原道長の法成寺。南大門から池をこえて、九体の阿弥陀をまつる阿弥陀堂へ",
    note: ["映像は想像による復元。", "配置は清水擴の復元案をもとに作成。高さと色は推定。"],
  },
  sanjusangendo: {
    src: sanjusangendoMp4,
    label: "蓮華王院（三十三間堂）。長い東の正面にそって北へ進み、堂の全体を見わたす",
    note: ["映像は想像による復元。", "本堂は創建と同じ大きさで建て直された今の堂をもとに作成。塔・門・色は推定。"],
  },
  toshodaiji: {
    src: toshodaijiMp4,
    label: "建ったころの唐招提寺の金堂。本尊の前から引いて、全体を見る",
    note: ["金堂は、鑑真が亡くなったあとに建った。", "映像は想像による復元。"],
  },
  rajomon: {
    src: rajomonMp4,
    label: "建ったころの羅城門。都の外から門へ近づいていく",
    note: ["映像は想像による復元。", "大林組の想定図をもとに作成。"],
  },
  byodoin: {
    src: byodoinMp4,
    label: "建ったころの平等院鳳凰堂。本尊の前から引いて、池に映る全体を見る",
    note: ["映像は想像による復元。", "当時の屋根は木の瓦だったとされる。"],
  },
  hosshoji: {
    src: hosshojiMp4,
    label: "建ったころの法勝寺の九重塔。塔に沿って昇り、頂から全体を見る",
    note: ["映像は想像による復元。", "高さ約81mは、建て直した塔の記録。"],
  },
};
/** 動画と一言。音は無い。終わったあとに押すともう一度。読めないときは onDame */
function Douga({ id, onDame }: { id: string; onDame: () => void }) {
  const d = DOUGA[id]!;
  return (
    <figure className="mt-1.5">
      <video
        src={d.src}
        autoPlay
        muted
        playsInline
        preload="auto"
        onError={onDame}
        onClick={(e) => {
          if (e.currentTarget.paused) void e.currentTarget.play();
        }}
        aria-label={d.label}
        data-testid="kyoto-douga"
        className="block w-full aspect-video rounded-md bg-rw-ink"
      />
      <figcaption className="mt-1.5 text-[12px] leading-snug text-rw-ink-soft">{d.note.map((t) => <span key={t} className="block">{t}</span>)}</figcaption>
    </figure>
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
  // 動きを減らす設定の端末と、動画が読めないときは、今までの絵
  const [e, setE] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const douga = !e && !!DOUGA[stage.id];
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
  }, [douga]);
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
        {douga ? (
          <Douga id={stage.id} onDame={() => setE(true)} />
        ) : (
          site && <canvas ref={cv} aria-hidden className="w-full h-[190px] mt-1.5" />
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
