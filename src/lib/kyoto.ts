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
 *   3年の3月に今の勢いの半分くらいで最後に届く。はじめて出たとき、今の1年は6つまで建って7つめ（神泉苑）を造っている
 * - サーバーは一人一人の数を返さない。each の値ごとに「その問題数以上の人数」だけを返す（eachThresholds）
 *
 * 段階の名前・説明は AI 作成・教員未確認。並びは史実の順（平等院鳳凰堂 1053 → 法勝寺の八角九重塔 1083 → 蓮華王院 1164）。
 * 2026-12-15 に Web で照合：神泉苑＝平安京造営とともに大内裏の南に接する禁苑（京都市の史跡資料ほか）／東寺・西寺＝羅城門の
 * 東西・朱雀大路を挟んで対称の官寺（文化庁・国交省の多言語解説）／平等院鳳凰堂 1053（宇治）／法勝寺＝白河、八角九重塔 1083
 * （奈良文化財研究所の報告ほか）／蓮華王院＝後白河上皇が 1164 年に平清盛の造進で（国交省の多言語解説）。
 */

export type KyotoStage = {
  id: string;
  /** 建つもの（短く） */
  name: string;
  /** 完成したときの一言 */
  done: string;
  /** 1人平均の問題数（代の累計 ÷ 登録者数） */
  avg: number;
  /** 登録者のうち、この割合（0〜1）が each 問以上 */
  share: number;
  each: number;
};

export const KYOTO_STAGES: readonly KyotoStage[] = [
  { id: "sento", name: "遷都", done: "都の地が定まった", avg: 5, share: 0.3, each: 5 },
  { id: "rajomon", name: "羅城門", done: "都の正門、羅城門が建った", avg: 10, share: 0.4, each: 10 },
  { id: "suzaku", name: "朱雀大路", done: "都の真ん中を朱雀大路が通った", avg: 30, share: 0.5, each: 20 },
  { id: "daidairi", name: "大内裏", done: "役所の集まる大内裏ができた", avg: 60, share: 0.5, each: 30 },
  { id: "toji", name: "東寺・西寺", done: "羅城門の東西に東寺と西寺が建った", avg: 100, share: 0.5, each: 50 },
  { id: "ichi", name: "東市・西市", done: "東市と西市がにぎわいはじめた", avg: 150, share: 0.5, each: 100 },
  { id: "shinsenen", name: "神泉苑", done: "大内裏の南に神泉苑の池ができた", avg: 250, share: 0.5, each: 150 },
  { id: "dairi", name: "内裏", done: "紫宸殿・清涼殿の内裏がととのった", avg: 400, share: 0.45, each: 250 },
  { id: "shinden", name: "貴族の邸宅", done: "寝殿造の邸宅が並んだ", avg: 600, share: 0.4, each: 400 },
  { id: "aoi", name: "賀茂祭", done: "賀茂祭（葵祭）の行列が大路を進んだ", avg: 800, share: 0.4, each: 600 },
  { id: "byodoin", name: "平等院鳳凰堂", done: "宇治に平等院鳳凰堂が建った", avg: 1100, share: 0.4, each: 800 },
  { id: "hosshoji", name: "法勝寺", done: "白河に法勝寺の九重塔が建った", avg: 1500, share: 0.35, each: 1000 },
  { id: "sanjusangendo", name: "蓮華王院", done: "蓮華王院（三十三間堂）が建った", avg: 2000, share: 0.35, each: 1200 },
  { id: "hana", name: "花の都", done: "平安京が花の都になった", avg: 2500, share: 0.3, each: 1500 },
];

/** サーバーが人数を返す問題数の線（段階の each を重複なく小さい順に） */
export const KYOTO_EACH_THRESHOLDS: readonly number[] = [...new Set(KYOTO_STAGES.map((s) => s.each))].sort((a, b) => a - b);

/** 代の集計（サーバーの summary）。atLeast[k]＝累計 k 問以上の人数（k は KYOTO_EACH_THRESHOLDS） */
export type KyotoTally = { members: number; total: number; atLeast: Record<number, number> };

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

/** ホームの1行の字。造っている段階と残り（問題数・人数の足りない方だけ） */
export function kyotoLine(v: KyotoView): { head: string; lack: string | null } {
  if (!v.current) return { head: `${KYOTO_STAGES[KYOTO_STAGES.length - 1].done}`, lack: null };
  const parts: string[] = [];
  if (v.lackTotal > 0) parts.push(`あと ${v.lackTotal.toLocaleString("ja-JP")}問`);
  if (v.lackPeople > 0) parts.push(`あと ${v.lackPeople}人が${v.current.each}問ずつ`);
  return { head: `${v.current.name}を造っている`, lack: parts.length ? parts.join("・") : null };
}

/** 入学年度（4月はじまりの年度 − 学年 + 1）。JST で数える */
export function entryYearOf(grade: number, nowMs: number = Date.now()): number {
  const jst = new Date(nowMs + 9 * 3600e3);
  const y = jst.getUTCFullYear();
  const schoolYear = jst.getUTCMonth() + 1 >= 4 ? y : y - 1;
  return schoolYear - grade + 1;
}
