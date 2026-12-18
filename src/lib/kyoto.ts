/**
 * みんなの頑張りで京都（平安京）が発展する（2026-12-15 ユーザー指示「みんなの頑張りで京都が発展していくことにしようか」
 * 「学年ごとのコホート作る」「一つ一つが（朱雀大路など）完成するには人数も必要にしたい」「学年の登録者の割合で計算するのがよいか」）。
 *
 * - 単位は入学年度ごとの代（学校×入学年度）。学年が上がっても同じ京都を育て続ける（ranking_members.entry_year）
 * - 進めるのは代の累計の正解数（減らない）。数え方はみんなの頑張りと同じ（ranking_correct_counts_v2 の total）
 * - 1つの段階が完成する条件は2つ。どちらも登録者数（その代のアプリの登録者）で割合にする（代の人数が違っても同じ重さ）：
 *   ① 1人平均 avg 問（＝代の累計 ÷ 登録者数）
 *   ② 登録者の share 割が、それぞれ each 問以上
 * - 量は 2026-12-15 の本番の1年（登録331人・累計79,815問・1人平均241問・週に1人約45問）から決めた。
 * - 2026-12-15 ユーザー「平安京ができあがる基準が低いと思う」で、平安京の14段階を重くした（花の都＝1人平均 2,500問 → 5,000問、
 *   人数は登録者の3割が1,500問 → 5割が2,000問）。前の量では、今の勢いのまま2年の12月に全部できてしまう。
 *   今の勢い（直近4週で週に1人46問）が続けば3年の12月に花の都に届く。平城京の8段階は変えていない（造っている途中の代があるため）。
 *   人数の線は、今の1年の散らばり（真ん中の人は平均の約半分）から、平均の条件とほぼ同じころに届く 平均の約4割にした。
 * - 2026-12-15 ユーザー指示「みんなの平城京から遷都することにしよう。平城京できたら平安京へ」で、平城京の8段階を前に足し、
 *   全22段階に組み直した（平城京が全部できたら平安遷都の段階に入る）。今の1年（本番・同日）は7つ建って8つめ（唐招提寺）を造っている
 * - 2026-12-16 ユーザー「平城京の内裏に大極殿しかない」「まだ遷都しないでもいいと思う。段階増やしていい」で、平城宮の中の5段階
 *   （内裏・朝堂院・第二次大極殿・宮の役所・東院）を足し、平城京13＋平安京14＝全27段階にした。今までの段階の量は変えず、
 *   平安遷都だけ 1人平均 400問 → 500問。each は今までの値だけを使う（古い控えの集計でも、人数の線が欠けない）。
 *   年代順：内裏・朝堂院は遷都のころから、第二次大極殿は745年に都が戻ったあと、東院の玉殿は767年（奈文研 平城第503次調査の資料）
 * - 2026-12-18 ユーザー承認の計画（E:/確認用/2026-12-18_古文単_都の地図の追加_計画.md の ⑥）で、教材に出る寺社・邸宅の5段階を史実の順に足し、
 *   平城京13＋平安京19＝全32段階にした：貴族の邸宅のあとに 東三条殿（藤原良房の邸に始まる。造営の年は未照合）・仁和寺（888 宇多天皇が完成）・
 *   北野天満宮（947）、賀茂祭のあとに 土御門殿（源雅信の邸に始まり道長が住む。造営の年は未照合）・法成寺（1020 無量寿院 → 1022 法成寺）。
 *   今までの段階の avg・each・id は変えず、avg は前後の間、each は今ある値（1100・1250・1400）だけを使う。年の分からない2つは done に年を書かない。
 *   根拠は E:/A2A/_work/kobun-machi/jisha-research.md（コトバンク・寺社の公式・京都市いしぶみDB ほか）。東三条殿の名所は、
 *   それまで「貴族の邸宅」の段階で建てていたのを、この段階へ移した
 * - サーバーは一人一人の数を返さない。each の値ごとに「その問題数以上の人数」だけを返す（eachThresholds）
 *
 * 段階の名前・説明は AI 作成・教員未確認。平城京：710 藤原京から遷都・朱雀門は平城宮の正門・興福寺は遷都で左京三条七坊（外京）へ
 * 移る（奈良文化財研究所の報告ほか）・東大寺の大仏開眼 752・鑑真の唐招提寺 759（奈良県の資料ほか）。平安京の並びは史実の順（平等院鳳凰堂 1053 → 法勝寺の八角九重塔 1083 → 蓮華王院 1164）。
 * 2026-12-15 に Web で照合：神泉苑＝平安京造営とともに大内裏の南に接する禁苑（京都市の史跡資料ほか）／東寺・西寺＝羅城門の
 * 東西・朱雀大路を挟んで対称の官寺（文化庁・国交省の多言語解説）／平等院鳳凰堂 1053（宇治）／法勝寺＝白河、八角九重塔 1083
 * （奈良文化財研究所の報告ほか）／蓮華王院＝後白河上皇が 1164 年に平清盛の造進で（国交省の多言語解説）。
 */

import { sunrises, workDone } from "./jikoku.js";

export type KyotoCapital = "平城京" | "平安京";

export type KyotoStage = {
  id: string;
  /** どの都の段階か（2026-12-15 ユーザー指示「みんなの平城京から遷都することにしよう。平城京できたら平安京へ」） */
  capital: KyotoCapital;
  /** 建つもの（短く） */
  name: string;
  /** 造っている間の言い方（無ければ「〇〇を造っている」） */
  doing?: string;
  /** 完成したときの一言 */
  done: string;
  /** 1人平均の問題数（代の累計 ÷ 登録者数） */
  avg: number;
  /** 登録者のうち、この割合（0〜1）が each 問以上 */
  share: number;
  each: number;
};

export const KYOTO_STAGES: readonly KyotoStage[] = [
  // 平城京（710 藤原京から遷都）
  { id: "heijo-sento", capital: "平城京", name: "平城遷都", doing: "平城京への遷都を進めている", done: "藤原京から平城京へ都が移った", avg: 5, share: 0.3, each: 5 },
  { id: "heijo-suzakumon", capital: "平城京", name: "朱雀門", done: "平城宮の正門、朱雀門が建った", avg: 10, share: 0.4, each: 10 },
  { id: "heijo-suzaku", capital: "平城京", name: "朱雀大路", done: "朱雀門へまっすぐ朱雀大路が通った", avg: 25, share: 0.5, each: 20 },
  { id: "heijo-daigokuden", capital: "平城京", name: "大極殿", done: "平城宮に大極殿が建った", avg: 50, share: 0.5, each: 30 },
  { id: "heijo-dairi", capital: "平城京", name: "内裏", done: "天皇の住まい、内裏がととのった", avg: 65, share: 0.5, each: 30 },
  { id: "heijo-ichi", capital: "平城京", name: "東市・西市", done: "東市と西市がにぎわいはじめた", avg: 80, share: 0.5, each: 50 },
  { id: "heijo-chodoin", capital: "平城京", name: "朝堂院", done: "大極殿の南に朝堂が並んだ", avg: 100, share: 0.5, each: 50 },
  { id: "kofukuji", capital: "平城京", name: "興福寺", done: "外京に興福寺が移ってきた", avg: 120, share: 0.5, each: 80 },
  { id: "heijo-daigokuden2", capital: "平城京", name: "第二次大極殿", done: "内裏の南に新しい大極殿が建った", avg: 150, share: 0.5, each: 80 },
  { id: "daibutsu", capital: "平城京", name: "東大寺の大仏", done: "東大寺の大仏が開眼した", avg: 180, share: 0.5, each: 100 },
  { id: "toshodaiji", capital: "平城京", name: "唐招提寺", done: "鑑真が唐招提寺を開いた", avg: 260, share: 0.5, each: 150 },
  { id: "heijo-yakusho", capital: "平城京", name: "宮の役所", done: "平城宮に役所が並んだ", avg: 330, share: 0.5, each: 150 },
  { id: "heijo-toin", capital: "平城京", name: "東院", done: "池の庭のある東院ができた", avg: 420, share: 0.5, each: 200 },
  // 平安京（794）
  { id: "heian-sento", capital: "平安京", name: "平安遷都", doing: "平安京への遷都を進めている", done: "都が平安京へ移った", avg: 500, share: 0.5, each: 200 },
  { id: "rajomon", capital: "平安京", name: "羅城門", done: "都の正門、羅城門が建った", avg: 600, share: 0.5, each: 250 },
  { id: "suzaku", capital: "平安京", name: "朱雀大路", done: "都の真ん中を朱雀大路が通った", avg: 800, share: 0.5, each: 350 },
  { id: "daidairi", capital: "平安京", name: "大内裏", done: "役所の集まる大内裏ができた", avg: 1050, share: 0.5, each: 450 },
  { id: "toji", capital: "平安京", name: "東寺・西寺", done: "羅城門の東西に東寺と西寺が建った", avg: 1300, share: 0.5, each: 550 },
  { id: "ichi", capital: "平安京", name: "東市・西市", done: "東市と西市がにぎわいはじめた", avg: 1600, share: 0.5, each: 700 },
  { id: "shinsenen", capital: "平安京", name: "神泉苑", done: "大内裏の南に神泉苑の池ができた", avg: 1900, share: 0.5, each: 800 },
  { id: "dairi", capital: "平安京", name: "内裏", done: "紫宸殿・清涼殿の内裏がととのった", avg: 2250, share: 0.5, each: 950 },
  { id: "shinden", capital: "平安京", name: "貴族の邸宅", doing: "貴族の邸宅を造っている", done: "寝殿造の邸宅が並んだ", avg: 2600, share: 0.5, each: 1100 },
  { id: "higashisanjo", capital: "平安京", name: "東三条殿", done: "二条大路の南に東三条殿が建った", avg: 2700, share: 0.5, each: 1100 },
  { id: "ninnaji", capital: "平安京", name: "仁和寺", done: "宇多天皇が仁和寺を完成させた", avg: 2800, share: 0.5, each: 1100 },
  { id: "kitano", capital: "平安京", name: "北野天満宮", done: "北野の地に菅原道真がまつられた", avg: 2900, share: 0.5, each: 1250 },
  { id: "aoi", capital: "平安京", name: "賀茂祭", doing: "賀茂祭の支度をしている", done: "賀茂祭（葵祭）の行列が大路を進んだ", avg: 3000, share: 0.5, each: 1250 },
  { id: "tsuchimikado", capital: "平安京", name: "土御門殿", done: "道長の住む土御門殿がととのった", avg: 3150, share: 0.5, each: 1250 },
  { id: "hojoji", capital: "平安京", name: "法成寺", done: "道長が土御門殿の東に法成寺を建てた", avg: 3300, share: 0.5, each: 1400 },
  { id: "byodoin", capital: "平安京", name: "平等院鳳凰堂", done: "宇治に平等院鳳凰堂が建った", avg: 3500, share: 0.5, each: 1400 },
  { id: "hosshoji", capital: "平安京", name: "法勝寺", done: "白河に法勝寺の九重塔が建った", avg: 4000, share: 0.5, each: 1600 },
  { id: "sanjusangendo", capital: "平安京", name: "蓮華王院", done: "蓮華王院（三十三間堂）が建った", avg: 4500, share: 0.5, each: 1800 },
  { id: "hana", capital: "平安京", name: "花の都", doing: "都を花の都に育てている", done: "平安京が花の都になった", avg: 5000, share: 0.5, each: 2000 },
];

/** 2026-12-16 に5段階を足す前の、段階の並び（端末の控えの「見終えた段階の数」を読み替えるため。変えない） */
const IDS_BEFORE_20261216 = [
  "heijo-sento", "heijo-suzakumon", "heijo-suzaku", "heijo-daigokuden", "heijo-ichi", "kofukuji", "daibutsu", "toshodaiji",
  "heian-sento", "rajomon", "suzaku", "daidairi", "toji", "ichi", "shinsenen", "dairi", "shinden", "aoi", "byodoin", "hosshoji", "sanjusangendo", "hana",
];
/** 端末の控えの値（前の形＝段階の数、今の形＝最後に完成した段階の id。まだ無ければ ""）→ 今の並びでの、完成した段階の数 */
export function builtFromSeen(v: unknown): number | null {
  const id = typeof v === "number" ? (v > 0 ? IDS_BEFORE_20261216[Math.min(v, IDS_BEFORE_20261216.length) - 1] : "") : v;
  if (id === "") return 0;
  const i = KYOTO_STAGES.findIndex((s) => s.id === id);
  return i < 0 ? null : i + 1;
}

/** サーバーが人数を返す問題数の線（段階の each を重複なく小さい順に） */
export const KYOTO_EACH_THRESHOLDS: readonly number[] = [...new Set(KYOTO_STAGES.map((s) => s.each))].sort((a, b) => a - b);

/** 代の集計（サーバーの summary）。atLeast[k]＝累計 k 問以上の人数（k は KYOTO_EACH_THRESHOLDS） */
export type KyotoTally = {
  members: number;
  total: number;
  atLeast: Record<number, number>;
  /** 材木の分け方（kyotoNow）。from＝サーバーが数えたときの直前の日の出（ms）、yesterday＝その前の一日の正解数、since＝from からの正解数 */
  wood?: { from: number; yesterday: number; since: number };
};

/** 人数の条件の人数（登録者数 × 割合 の切り上げ。登録者が1人でも1人は要る） */
export function peopleNeeded(stage: KyotoStage, members: number): number {
  return Math.max(1, Math.ceil(members * stage.share - 1e-9));
}

/** 問題数の条件の合計（登録者数 × 1人平均） */
export function totalNeeded(stage: KyotoStage, members: number): number {
  return Math.max(1, members) * stage.avg;
}

export function stageDone(stage: KyotoStage, t: KyotoTally): boolean {
  return t.total >= totalNeeded(stage, t.members) && (t.atLeast[stage.each] ?? 0) >= peopleNeeded(stage, t.members);
}

export type KyotoView = {
  /** 完成した段階の数（前から順に。前が未完成なら後ろは数えない） */
  built: number;
  /** 造っている段階（全部できたら null） */
  current: KyotoStage | null;
  /** 造っている段階の残り。0 なら足りている */
  lackTotal: number;
  lackPeople: number;
  /** 最後に完成した段階 */
  last: KyotoStage | null;
};

/** 京都の今。段階は前から順に建つ（後ろの条件を先に満たしても、前ができるまで建たない） */
export function kyotoView(t: KyotoTally): KyotoView {
  let built = 0;
  while (built < KYOTO_STAGES.length && stageDone(KYOTO_STAGES[built], t)) built++;
  const current = KYOTO_STAGES[built] ?? null;
  return {
    built,
    current,
    lackTotal: current ? Math.max(0, totalNeeded(current, t.members) - t.total) : 0,
    lackPeople: current ? Math.max(0, peopleNeeded(current, t.members) - (t.atLeast[current.each] ?? 0)) : 0,
    last: built > 0 ? KYOTO_STAGES[built - 1] : null,
  };
}

/**
 * 造っている段階の、材木（問題数）と大工（人数）の進み 0〜1（都の地図 /kyoto。1問正解＝材木1本、each 問に届いた人＝大工）。
 * 材木は前の段階の量を引いた、この段階の分だけで数える。全部できたら 1
 */
export function kyotoProgress(v: KyotoView, t: KyotoTally): { wood: number; men: number } {
  if (!v.current) return { wood: 1, men: 1 };
  const from = v.last ? totalNeeded(v.last, t.members) : 0;
  const to = totalNeeded(v.current, t.members);
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  return {
    wood: clamp((t.total - from) / (to - from)),
    men: clamp((t.atLeast[v.current.each] ?? 0) / peopleNeeded(v.current, t.members)),
  };
}

export type KyotoNow = {
  /** 建物に使い終えた材木までの集計 */
  used: KyotoTally;
  /** 造っている段階。lackTotal は、まだ使っていない材木も集まった分に入れた残り */
  view: KyotoView;
  /** 今日使う材木（前の日の出から今日の日の出までに、みんなが正解した数）と、その残り */
  today: number;
  left: number;
  /** 今日の日の出のあとに正解した数＝次の日の出から使う材木 */
  next: number;
};
/**
 * 今の時刻の都（2026-12-15 ユーザー「単語をとくと材料がたまる」「人が働き始める時間に材料を消費して建設始める」「たまった材料は、一日で消費して建築する」
 * 「現実の時間とリンクさせて」）。1問正解＝材木1本。前の日の出から今日の日の出までの正解が今日の材木で、日の出から日の入りまでに均等に使い切る。
 * だれが・いつ開いても、同じ代なら同じ様子になる（ホームの1行も同じ計算）
 */
export function kyotoNow(t: KyotoTally, nowMs: number = Date.now()): KyotoNow {
  const { last, prev } = sunrises(nowMs);
  // 控えが日の出をまたいだときは、since がそのまま今日の材木になる。2日以上前の控えは全部使い終えた姿
  const w = t.wood;
  const today = !w ? 0 : w.from === last ? w.yesterday : w.from === prev ? w.since : 0;
  const next = w && w.from === last ? Math.min(w.since, t.total) : 0;
  const left = Math.min(t.total - next, Math.round(today * (1 - Math.floor(workDone(nowMs) * 100) / 100)));
  const used = { ...t, total: t.total - next - left };
  const view = kyotoView(used);
  return {
    used,
    view: { ...view, lackTotal: view.current ? Math.max(0, totalNeeded(view.current, t.members) - t.total) : 0 },
    today,
    left,
    next,
  };
}

/**
 * ホームの1行の字。造っている段階と残り（足りない方だけ、1つ1行）。
 * 画面の字は「正解」と「人」で言う（2026-12-15 ユーザー「材木とかの表現がわかりにくい。正解数だってことが分かるように」）
 */
export function kyotoLine(v: KyotoView): { head: string; lack: string[] } {
  if (!v.current) return { head: `${KYOTO_STAGES[KYOTO_STAGES.length - 1].done}`, lack: [] };
  const head = v.current.doing ?? `${v.current.name}を造っている`;
  const parts: string[] = [];
  if (v.lackTotal > 0) parts.push(`みんなで あと ${v.lackTotal.toLocaleString("ja-JP")}問 正解`);
  if (v.lackPeople > 0) parts.push(`${v.current.each.toLocaleString("ja-JP")}問以上 正解した人が あと ${v.lackPeople}人`);
  // 数も人もそろい、あとは日の入りまでに建て終えるのを待つだけ（kyotoNow の view のときだけ）
  return { head, lack: parts.length ? parts : ["正解数も人数もそろった"] };
}

/** いまの都（造っている段階の都。全部できたら最後の都） */
export function kyotoCapital(v: KyotoView): KyotoCapital {
  return (v.current ?? KYOTO_STAGES[KYOTO_STAGES.length - 1]).capital;
}

/** 完成した段階が built 個のときの都（「あゆみ」用。最後の段階が建った所まではその都） */
export function kyotoBefore(built: number): KyotoCapital {
  return KYOTO_STAGES[Math.max(0, built - 1)].capital;
}

/** 入学年度（4月はじまりの年度 − 学年 + 1）。JST で数える */
export function entryYearOf(grade: number, nowMs: number = Date.now()): number {
  const jst = new Date(nowMs + 9 * 3600e3);
  const y = jst.getUTCFullYear();
  const schoolYear = jst.getUTCMonth() + 1 >= 4 ? y : y - 1;
  return schoolYear - grade + 1;
}

/** 入学年度の代の、今の学年（entryYearOf の逆） */
export function gradeOfEntryYear(entryYear: number, nowMs: number = Date.now()): number {
  return entryYearOf(1, nowMs) - entryYear + 1;
}
