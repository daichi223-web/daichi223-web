/**
 * 襲（かさね）の衣箱（2026-12-22 ユーザー指示「女性には、小物よりも着物を替えられる方がいい」「布、絹などをもらって集まると着物ができる？」
 * 「正解をためると布が手に入るシステムは？」・計画の承認）。
 *
 * 宮仕えの道（lib/sugata の miyazukae）の人だけ：目標の襲を一つ選び、これまでの正解 SILK_PER 問ごとに、
 * 目標に足りない色の絹を1疋賜る。五つの衣と単の6色（KASANE_COST 疋）がそろうと仕立てられ、仕立てた襲から一つを選んで着る。
 * （2026-12-23 ユーザー指示「完成形から、逆に必要な素材を設定しておいて、その素材が集まったら作れる」・選択「目標の襲を選び、足りない色から」「6枚＝1枚ずつ」）
 * 記録は端末（STORAGE_KEYS.kasane）。
 * 2027-01-01 ユーザー承認：クイズの正解で絹を配るのをやめた（賜り物と同じ）。いま noteSilk を呼ぶ所は無い。仕立ててある襲は着られる（KasaneChest）。
 * 絹の計算と仕立ては、場面の品と結びつけるときのために残す。
 *
 * 襲の重ね方は『満佐須計装束抄』「女房の装束の色」（綺陽装束研究所 kariginu.jp の「漢字変換バージョン」による。底本は未確認）。
 * quote はその本文のまま。五つの衣（上から）と単の色は quote から読んだもの。
 * 濃淡の向き（「匂ひて」で上下の向きが書かれていない所）と、色の見本の色（HEX）は画面のために決めたもので、史料の値ではない。
 * 何問で1疋・1枚に1疋・届く色の順（外の衣から）も、ゲームの決まり。
 *
 * id は記録の鍵なので変えない。
 */
import { STORAGE_KEYS } from "./storageKeys";

export type KasaneId =
  | "kurenai-no-nioi"
  | "koubai-no-nioi"
  | "moegi-no-nioi"
  | "matsugasane"
  | "kurenai-no-usuyou"
  | "kurenai-momiji"
  | "haji-momiji"
  | "ao-momiji"
  | "murasaki-no-nioi"
  | "yamabuki-no-nioi"
  | "iroiro"
  | "yuki-no-shita"
  | "shoubu"
  | "fuji"
  | "tsutsuji"
  | "hanatachibana"
  | "kakitsubata"
  | "susuki";

/** 『満佐須計装束抄』の見出しごとのまとまり */
export type KasaneSeason = "iwai" | "jugatsu" | "gosechi" | "shigatsu" | "gogatsu" | "hachigatsu";
export const KASANE_SEASONS: readonly { id: KasaneSeason; label: string; book: string }[] = [
  { id: "iwai", label: "いつも・祝いに", book: "春夏秋冬の色々。祝に着る色々。" },
  { id: "jugatsu", label: "十月から（紅葉）", book: "十月一日より練衣綿入れて着る。紅葉の様々。" },
  { id: "gosechi", label: "五節から春まで", book: "五節より春まで着る色。" },
  { id: "shigatsu", label: "四月（薄衣）", book: "四月薄衣に着る色。" },
  { id: "gogatsu", label: "五月", book: "五月捻り重ね。" },
  { id: "hachigatsu", label: "八月", book: "八月一日より十五日まで。捻り重ね。" },
];

/** 色の名前と、画面で塗る色（HEX は見本。史料の値ではない） */
export type KasaneColor =
  | "kurenai-koki" | "kurenai" | "kurenai-usuki"
  | "koubai-koki" | "koubai" | "koubai-usuki"
  | "suou-koki" | "suou" | "suou-usuki"
  | "moegi-koki" | "moegi" | "moegi-usuki"
  | "ao-koki" | "ao-usuki"
  | "ki"
  | "yamabuki-koki" | "yamabuki" | "yamabuki-usuki"
  | "murasaki-koki" | "murasaki" | "murasaki-usuki"
  | "usuiro-koki" | "usuiro" | "usuiro-usuki"
  | "shiro";

export const KASANE_COLORS: Readonly<Record<KasaneColor, { name: string; hex: string }>> = {
  "kurenai-koki": { name: "濃き紅", hex: "#a8222b" },
  kurenai: { name: "紅", hex: "#d03e48" },
  "kurenai-usuki": { name: "薄き紅", hex: "#eca3a6" },
  "koubai-koki": { name: "濃き紅梅", hex: "#c24f70" },
  koubai: { name: "紅梅", hex: "#e283a0" },
  "koubai-usuki": { name: "薄き紅梅", hex: "#f5c4d2" },
  "suou-koki": { name: "濃き蘇芳", hex: "#6f2134" },
  suou: { name: "蘇芳", hex: "#9b4459" },
  "suou-usuki": { name: "薄き蘇芳", hex: "#c98a9a" },
  "moegi-koki": { name: "濃き萌木", hex: "#557f2a" },
  moegi: { name: "萌木", hex: "#88ad4c" },
  "moegi-usuki": { name: "薄き萌木", hex: "#c4db92" },
  "ao-koki": { name: "濃き青", hex: "#3d6e55" },
  "ao-usuki": { name: "薄き青", hex: "#93bca4" },
  ki: { name: "黄", hex: "#f0d465" },
  "yamabuki-koki": { name: "濃き山吹", hex: "#d9820e" },
  yamabuki: { name: "山吹", hex: "#eea52c" },
  "yamabuki-usuki": { name: "薄き山吹", hex: "#f5c766" },
  "murasaki-koki": { name: "濃き紫", hex: "#552870" },
  murasaki: { name: "紫", hex: "#8456a1" },
  "murasaki-usuki": { name: "薄き紫", hex: "#bea2d3" },
  "usuiro-koki": { name: "濃き薄色", hex: "#9781bc" },
  usuiro: { name: "薄色", hex: "#b6a3d2" },
  "usuiro-usuki": { name: "淡き薄色", hex: "#d9cde9" },
  shiro: { name: "白", hex: "#f8f5ec" },
};

export interface KasaneItem {
  id: KasaneId;
  season: KasaneSeason;
  name: string;
  yomi: string;
  /** 『満佐須計装束抄』の本文（翻刻のまま） */
  quote: string;
  /** 五つの衣。上（いちばん外）から順に5つ */
  kinu: readonly [KasaneColor, KasaneColor, KasaneColor, KasaneColor, KasaneColor];
  /** 単（ひとえ。いちばん内） */
  hitoe: KasaneColor;
}

export const KASANE_ITEMS: readonly KasaneItem[] = [
  // ── 祝に着る色々 ──
  {
    id: "kurenai-no-nioi", season: "iwai", name: "紅の匂", yomi: "くれないのにおい",
    quote: "上紅匂ひて。下へ薄く匂ひて。紅梅の単。",
    kinu: ["kurenai-koki", "kurenai", "kurenai", "kurenai-usuki", "kurenai-usuki"], hitoe: "koubai",
  },
  {
    id: "koubai-no-nioi", season: "iwai", name: "紅梅の匂", yomi: "こうばいのにおい",
    quote: "上は薄くて。下へ濃くて。青き単。",
    kinu: ["koubai-usuki", "koubai-usuki", "koubai", "koubai", "koubai-koki"], hitoe: "ao-koki",
  },
  {
    id: "moegi-no-nioi", season: "iwai", name: "萌木の匂", yomi: "もえぎのにおい",
    quote: "上は薄くて。下へ濃く匂ひて。紅の単。",
    kinu: ["moegi-usuki", "moegi-usuki", "moegi", "moegi", "moegi-koki"], hitoe: "kurenai",
  },
  {
    id: "matsugasane", season: "iwai", name: "松重", yomi: "まつがさね",
    quote: "上二つ蘇芳の濃き薄き。萌木の匂ひたる三。紅の単。",
    kinu: ["suou-koki", "suou-usuki", "moegi-koki", "moegi", "moegi-usuki"], hitoe: "kurenai",
  },
  {
    id: "kurenai-no-usuyou", season: "iwai", name: "紅の薄様", yomi: "くれないのうすよう",
    quote: "紅匂ひて三。白き二。白き単。",
    kinu: ["kurenai-koki", "kurenai", "kurenai-usuki", "shiro", "shiro"], hitoe: "shiro",
  },
  // ── 十月一日より（紅葉の様々） ──
  {
    id: "kurenai-momiji", season: "jugatsu", name: "紅紅葉", yomi: "くれないもみじ",
    quote: "紅。山吹。黄なる。青き。濃き薄き紅の単。",
    kinu: ["kurenai", "yamabuki", "ki", "ao-koki", "ao-usuki"], hitoe: "kurenai",
  },
  {
    id: "haji-momiji", season: "jugatsu", name: "櫨紅葉", yomi: "はじもみじ",
    quote: "黄なる二。山吹。紅。蘇芳。紅の単。",
    kinu: ["ki", "ki", "yamabuki", "kurenai", "suou"], hitoe: "kurenai",
  },
  {
    id: "ao-momiji", season: "jugatsu", name: "青紅葉", yomi: "あおもみじ",
    quote: "青き濃き薄き。黄なる山吹。紅。蘇芳の単。",
    kinu: ["ao-koki", "ao-usuki", "ki", "yamabuki", "kurenai"], hitoe: "suou",
  },
  // ── 五節より春まで ──
  {
    id: "murasaki-no-nioi", season: "gosechi", name: "紫の匂", yomi: "むらさきのにおい",
    quote: "上濃き紫より下へ薄く匂ひて。紅の単。",
    kinu: ["murasaki-koki", "murasaki", "murasaki", "murasaki-usuki", "murasaki-usuki"], hitoe: "kurenai",
  },
  {
    id: "yamabuki-no-nioi", season: "gosechi", name: "山吹の匂", yomi: "やまぶきのにおい",
    quote: "上濃くて下へ黄なるまでに匂ひて。青き単。",
    kinu: ["yamabuki-koki", "yamabuki", "yamabuki-usuki", "yamabuki-usuki", "ki"], hitoe: "ao-koki",
  },
  {
    id: "iroiro", season: "gosechi", name: "色々", yomi: "いろいろ",
    quote: "薄色一。萌木一。紅梅一。裏山吹一。裏濃蘇芳一。紅の単。",
    kinu: ["usuiro", "moegi", "koubai", "ki", "suou"], hitoe: "kurenai",
  },
  {
    id: "yuki-no-shita", season: "gosechi", name: "雪の下", yomi: "ゆきのした",
    quote: "白き二。紅梅匂いて三。青き単。",
    kinu: ["shiro", "shiro", "koubai-usuki", "koubai", "koubai-koki"], hitoe: "ao-koki",
  },
  // ── 四月薄衣に着る色 ──
  {
    id: "shoubu", season: "shigatsu", name: "菖蒲", yomi: "しょうぶ",
    quote: "青き。濃。薄き。白き。紅梅。濃き薄き。白き生絹の単。",
    kinu: ["ao-koki", "ao-usuki", "shiro", "koubai-koki", "koubai-usuki"], hitoe: "shiro",
  },
  {
    id: "fuji", season: "shigatsu", name: "藤", yomi: "ふじ",
    quote: "薄色の匂ひて三。白表二が。裏青き。濃き薄き。白き生絹の単。",
    kinu: ["usuiro-koki", "usuiro", "usuiro-usuki", "shiro", "shiro"], hitoe: "shiro",
  },
  {
    id: "tsutsuji", season: "shigatsu", name: "躑躅", yomi: "つつじ",
    quote: "紅匂いて三。青き濃き薄き二。単白き紅。心ごころなり。",
    kinu: ["kurenai-koki", "kurenai", "kurenai-usuki", "ao-koki", "ao-usuki"], hitoe: "shiro",
  },
  {
    id: "hanatachibana", season: "shigatsu", name: "花橘", yomi: "はなたちばな",
    quote: "山吹濃き薄き二。白き一。青き濃き薄き。白単。青単。",
    kinu: ["yamabuki-koki", "yamabuki-usuki", "shiro", "ao-koki", "ao-usuki"], hitoe: "shiro",
  },
  // ── 五月 ──
  {
    id: "kakitsubata", season: "gogatsu", name: "杜若", yomi: "かきつばた",
    quote: "薄色匂ひて三。青き濃き薄き。紅の単常の事なり。",
    kinu: ["usuiro-koki", "usuiro", "usuiro-usuki", "ao-koki", "ao-usuki"], hitoe: "kurenai",
  },
  // ── 八月 ──
  {
    id: "susuki", season: "hachigatsu", name: "薄", yomi: "すすき",
    quote: "蘇芳の濃き薄き三。青き濃き薄き白単。",
    kinu: ["suou-koki", "suou", "suou-usuki", "ao-koki", "ao-usuki"], hitoe: "shiro",
  },
];

const BY_ID = new Map(KASANE_ITEMS.map((k) => [k.id, k]));

export function kasaneItem(id: KasaneId): KasaneItem {
  const k = BY_ID.get(id);
  if (!k) throw new Error(`襲が無い: ${id}`);
  return k;
}

export const KASANE_SOURCE = "『満佐須計装束抄』「女房の装束の色」";

/** 何問正解で絹1疋か（ゲームの決まり） */
export const SILK_PER = 50;
/** 襲を一つ仕立てるのに要る絹の疋数（五つの衣と単に1疋ずつ。ゲームの決まり） */
export const KASANE_COST = 6;
/** 2026-12-22 版（色の無い絹5疋で一つ）の決まり。古い記録の読み替えにだけ使う */
const OLD_COST = 5;

/** 襲の6枚の色（五つの衣を上から、最後が単） */
export function layersOf(item: KasaneItem): KasaneColor[] {
  return [...item.kinu, item.hitoe];
}

// ── 記録（端末） ──

export interface KasaneState {
  /** これまでに賜った絹の疋数（使った分も含む。正解数から出す合計と比べて、増えた分だけ賜る） */
  earned: number;
  /** 手元の色の絹（色ごとの疋数） */
  silks: Partial<Record<KasaneColor, number>>;
  /** 手元のまだ染めていない絹（2026-12-22 版の記録から引き継いだ分。目標の襲に足りない色に染めて使う） */
  loose: number;
  /** 目標の襲（選んでいなければ null＝まだ仕立てていない最初の襲が目標） */
  target: KasaneId | null;
  /** 仕立てた襲と日付 */
  made: Partial<Record<KasaneId, string>>;
  /** 着ている襲（無ければ null） */
  wearing: KasaneId | null;
}

const empty = (): KasaneState => ({ earned: 0, silks: {}, loose: 0, target: null, made: {}, wearing: null });

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const count = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);

/**
 * 壊れた値・知らない id や色は捨てる。
 * 2026-12-22 版の記録（silks が無い）は、使っていない絹（賜った数 − 5×仕立てた数）を「まだ染めていない絹」にする。
 */
export function readKasane(): KasaneState {
  const raw = storage()?.getItem(STORAGE_KEYS.kasane);
  if (!raw) return empty();
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== "object" || Array.isArray(v)) return empty();
    const earned = count(v.earned);
    const made: KasaneState["made"] = {};
    if (v.made && typeof v.made === "object" && !Array.isArray(v.made)) {
      for (const [k, d] of Object.entries(v.made as Record<string, unknown>)) {
        if (BY_ID.has(k as KasaneId) && typeof d === "string") made[k as KasaneId] = d;
      }
    }
    const wearing = typeof v.wearing === "string" && made[v.wearing as KasaneId] ? (v.wearing as KasaneId) : null;
    const silks: KasaneState["silks"] = {};
    let loose: number;
    if (v.silks && typeof v.silks === "object" && !Array.isArray(v.silks)) {
      for (const [c, n] of Object.entries(v.silks as Record<string, unknown>)) {
        if (c in KASANE_COLORS && count(n) > 0) silks[c as KasaneColor] = count(n);
      }
      loose = count(v.loose);
    } else {
      loose = Math.max(0, earned - OLD_COST * Object.keys(made).length);
    }
    const target =
      typeof v.target === "string" && BY_ID.has(v.target as KasaneId) && !made[v.target as KasaneId]
        ? (v.target as KasaneId)
        : null;
    return { earned, silks, loose, target, made, wearing };
  } catch {
    return empty();
  }
}

function write(state: KasaneState): boolean {
  try {
    storage()?.setItem(STORAGE_KEYS.kasane, JSON.stringify(state));
  } catch {
    return false;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(KASANE_EVENT));
  return true;
}

export const KASANE_EVENT = "kobun:kasane-change";

/** 手元にある絹の疋数（色の絹と、まだ染めていない絹） */
export function silkLeft(state: KasaneState): number {
  return state.loose + Object.values(state.silks).reduce((a, n) => a + (n ?? 0), 0);
}

/** その襲の6枚それぞれに、手元の色の絹が当たっているか（外の衣から順に当てる。単が最後） */
export function layersFilled(state: KasaneState, id: KasaneId): boolean[] {
  const have = { ...state.silks };
  return layersOf(kasaneItem(id)).map((c) => {
    if ((have[c] ?? 0) <= 0) return false;
    have[c] = (have[c] ?? 0) - 1;
    return true;
  });
}

/** その襲に、手元の絹でまだ足りない色（外の衣から順、単が最後） */
export function missingOf(state: KasaneState, id: KasaneId): KasaneColor[] {
  const layers = layersOf(kasaneItem(id));
  return layersFilled(state, id).flatMap((ok, i) => (ok ? [] : [layers[i]]));
}

/** 目標の襲（選んだ襲。選んでいない・仕立て済みなら、まだ仕立てていない最初の襲。全部仕立てたら null） */
export function targetOf(state: KasaneState): KasaneId | null {
  if (state.target && !state.made[state.target]) return state.target;
  return KASANE_ITEMS.find((k) => !state.made[k.id])?.id ?? null;
}

/** 次に届く絹の色：目標に足りない色。目標がそろっていれば、表の順でほかのまだの襲に足りない色。どれも無ければ白 */
function nextColor(state: KasaneState): KasaneColor {
  const t = targetOf(state);
  const order = t ? [t, ...KASANE_ITEMS.map((k) => k.id).filter((id) => id !== t)] : [];
  for (const id of order) {
    if (state.made[id]) continue;
    const m = missingOf(state, id);
    if (m.length > 0) return m[0];
  }
  return "shiro";
}

function addSilk(state: KasaneState, c: KasaneColor): KasaneState {
  return { ...state, silks: { ...state.silks, [c]: (state.silks[c] ?? 0) + 1 } };
}

/** まだ染めていない絹を、目標に足りない色から順に染める */
function dyeLoose(state: KasaneState): KasaneState {
  let s = state;
  while (s.loose > 0) s = { ...addSilk(s, nextColor(s)), loose: s.loose - 1 };
  return s;
}

/** これまでの正解数 → 賜る絹の疋数の合計 */
export function silkFor(totalCorrect: number): number {
  return totalCorrect > 0 ? Math.floor(totalCorrect / SILK_PER) : 0;
}

/** 結果画面の札に出す中身 */
export interface SilkGain {
  /** 今回賜った絹の色（届いた順） */
  colors: KasaneColor[];
  /** 目標の襲（全部仕立てたら null） */
  target: KasaneId | null;
  /** 目標の襲まであと何疋 */
  need: number;
}

/**
 * 結果画面で呼ぶ（宮仕えの道の人だけ）。これまでの正解数から絹の合計を出し、増えた分を目標に足りない色で賜って記録する。
 * 増えなければ null。合計は減らさない（記録の読み込みが遅れて小さい数が来ても、前の値のまま）。
 */
export function noteSilk(totalCorrect: number): SilkGain | null {
  const state = readKasane();
  const total = silkFor(totalCorrect);
  if (total <= state.earned) return null;
  let s = dyeLoose(state);
  const colors: KasaneColor[] = [];
  for (let i = state.earned; i < total; i++) {
    const c = nextColor(s);
    colors.push(c);
    s = addSilk(s, c);
  }
  s = { ...s, earned: total };
  if (!write(s)) return null;
  const target = targetOf(s);
  return { colors, target, need: target ? missingOf(s, target).length : 0 };
}

/** 目標の襲を選ぶ（まだ染めていない絹があれば、その色に染める）。仕立て済みなら false */
export function setKasaneTarget(id: KasaneId): boolean {
  if (!BY_ID.has(id)) return false;
  const state = readKasane();
  if (state.made[id]) return false;
  return write(dyeLoose({ ...state, target: id }));
}

/** まだ染めていない絹を、いまの目標に足りない色に染める */
export function dyeKasaneLoose(): boolean {
  const state = readKasane();
  if (state.loose <= 0) return false;
  return write(dyeLoose(state));
}

/** 日付（YYYY-MM-DD） */
function localDate(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** 襲を仕立てる。6色そろっていない・仕立て済みなら false。はじめての襲はそのまま着る。目標だった襲なら目標を外す */
export function makeKasane(id: KasaneId, now: Date = new Date()): boolean {
  if (!BY_ID.has(id)) return false;
  const state = readKasane();
  if (state.made[id] || missingOf(state, id).length > 0) return false;
  const silks = { ...state.silks };
  for (const c of layersOf(kasaneItem(id))) {
    const n = (silks[c] ?? 0) - 1;
    if (n > 0) silks[c] = n;
    else delete silks[c];
  }
  const made = { ...state.made, [id]: localDate(now) };
  return write({ ...state, silks, made, wearing: state.wearing ?? id, target: state.target === id ? null : state.target });
}

/** 仕立てた襲を着る。仕立てていなければ false */
export function wearKasane(id: KasaneId): boolean {
  const state = readKasane();
  if (!state.made[id]) return false;
  return write({ ...state, wearing: id });
}
