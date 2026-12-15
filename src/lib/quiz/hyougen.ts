/**
 * 表現のクイズ（2026-12-15。ユーザー指示「慣用表現、複合表現、表現別文法のクイズも作って」「単語の範囲の方に出すのがいい」）。
 *
 * - 範囲 = まとまり3つ（慣用表現・複合表現・表現別文法）と、その中の単元12。単語の範囲のシート（RangeBlockPicker）の「表現」で選ぶ。
 * - 問題 = public/hyougen/drills.json（正本。文法ドリルと同じ形。id は学習記録の鍵なので変えない）。
 *   本番 DB の grammar_drills には入れていないので、文法道場の範囲・復習には出ない。期日の来た問題はこの画面で先に出す。
 * - 説明 = public/grammar/<単元>.json（答え合わせの「説明を見る」で、問題の ref_heading と同じ見出しの節を開く）。
 * - 330語の番号・位階の点数には入れない。
 * 例文は古典の原文（出典つき）。訳・解説・選択肢は AI 作成・教員未確認。
 */
import type { GrammarDrill } from "@/lib/kobun/types";
import { fetchJsonAsset } from "@/lib/fetchJson";
import type { LearningSnapshot } from "@/lib/learningSnapshot";
import { shuffle } from "@/lib/shuffle";

export type HyougenUnit = { id: string; title: string };
export type HyougenGroup = { id: string; label: string; units: readonly HyougenUnit[] };

export const HYOUGEN_GROUPS: readonly HyougenGroup[] = [
  {
    id: "kanyou",
    label: "慣用表現",
    units: [
      { id: "kanyou-uchikeshi", title: "打消・禁止と呼応する語" },
      { id: "kanyou-gimon", title: "願望・疑問・推量などと呼応する語" },
      { id: "kanyou-shukke", title: "出家・死を表す言い方" },
      { id: "kanyou-teido", title: "程度・どうしようもなさを表す言い方" },
      { id: "kanyou-kokoro", title: "「心」を使った言い方" },
      { id: "kanyou-hojo", title: "接頭語・接尾語・補助動詞" },
    ],
  },
  {
    id: "fukugou",
    label: "複合表現",
    units: [
      { id: "fukugou-bunmatsu", title: "文中・文末の複合表現" },
      { id: "fukugou-suiryo", title: "推量を使う複合表現" },
    ],
  },
  {
    id: "hyougen",
    label: "表現別文法",
    units: [
      { id: "hyougen-ganbou", title: "願望の表現" },
      { id: "hyougen-hango", title: "反語の表現" },
      { id: "hyougen-hanjitsu", title: "反実仮想の表現" },
      { id: "hyougen-kakari", title: "係り結びの重要表現" },
    ],
  },
];

/** 1回の問題数（単語クイズの既定と同じ） */
export const HYOUGEN_SIZE = 10;
export const hyougenPath = (range: string): string => `/hyougen?r=${range}`;

/** 範囲（まとまりの id か単元の id）の中の単元。知らない値は空 */
export function hyougenUnits(range: string | null | undefined): readonly HyougenUnit[] {
  for (const g of HYOUGEN_GROUPS) {
    if (g.id === range) return g.units;
    const u = g.units.find((x) => x.id === range);
    if (u) return [u];
  }
  return [];
}

export function hyougenLabel(range: string): string {
  const g = HYOUGEN_GROUPS.find((x) => x.id === range);
  if (g) return g.label;
  return hyougenUnits(range)[0]?.title ?? range;
}

/** 「次の範囲へ」：まとまりなら次のまとまり、単元なら次の単元。最後なら null */
export function nextHyougenRange(range: string): string | null {
  const groups = HYOUGEN_GROUPS.map((g) => g.id);
  const units = HYOUGEN_GROUPS.flatMap((g) => g.units.map((u) => u.id));
  const list = groups.includes(range) ? groups : units;
  const i = list.indexOf(range);
  return i < 0 ? null : (list[i + 1] ?? null);
}

/**
 * 1回分を選ぶ：期日の来た問題（古い順）→ まだ解いていない問題（やさしい順）→ 残り（次の復習日が近い順）。
 * 並びは、選んだあとで混ぜる。exclude＝この画面で今出したばかりの問題（足りないときだけ使う）。
 */
export function pickHyougen(
  drills: readonly GrammarDrill[],
  snap: LearningSnapshot,
  { size = HYOUGEN_SIZE, now = new Date(), exclude = new Set<string>(), rng = Math.random }: {
    size?: number; now?: Date; exclude?: ReadonlySet<string>; rng?: () => number;
  } = {},
): GrammarDrill[] {
  const due = new Map(snap.srs.map((r) => [r.qid, r.nextReview ? new Date(r.nextReview).getTime() : 0]));
  const seen = new Set([...due.keys(), ...snap.stats.filter((s) => s.correct + s.incorrect > 0).map((s) => s.qid)]);
  const level = (d: GrammarDrill) => Math.floor((d.sort ?? 0) / 100);
  const rank = (d: GrammarDrill): [number, number] => {
    if (exclude.has(d.id)) return [3, 0];
    if (!seen.has(d.id)) return [1, level(d)];
    const t = due.get(d.id) ?? 0;
    return t <= now.getTime() ? [0, t] : [2, t];
  };
  const ranked = shuffle(drills, rng)
    .map((d) => ({ d, k: rank(d) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1]);
  return shuffle(ranked.slice(0, size).map((x) => x.d), rng);
}

type Row = {
  id: string; topic_id: string; kind: GrammarDrill["kind"]; prompt: string; context: string | null;
  choices: string[]; answer: string; explanation: string; ref_heading: string; sort: number;
};

let cache: Promise<GrammarDrill[]> | null = null;
/** 表現の問題の全部（読めなければ例外。失敗は覚えない） */
export function loadHyougenDrills(): Promise<GrammarDrill[]> {
  cache ??= fetchJsonAsset<Row[]>("/hyougen/drills.json").then((r) => {
    if (!r.ok) throw new Error("hyougen: 問題を読み込めませんでした");
    return r.data.map((x) => ({
      id: x.id, topicId: x.topic_id, kind: x.kind, prompt: x.prompt, context: x.context ?? undefined,
      choices: x.choices, answer: x.answer, explanation: x.explanation, refHeading: x.ref_heading, sort: x.sort,
    }));
  }).catch((e) => { cache = null; throw e; });
  return cache;
}
