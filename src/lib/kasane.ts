/**
 * 襲（かさね）の衣箱（2026-12-22 ユーザー指示「女性には、小物よりも着物を替えられる方がいい」「布、絹などをもらって集まると着物ができる？」
 * 「正解をためると布が手に入るシステムは？」・計画の承認）。
 *
 * 宮仕えの道（lib/sugata の miyazukae）の人だけ：これまでの正解 SILK_PER 問ごとに絹を1疋賜り、
 * KASANE_COST 疋で襲を一つ仕立て、仕立てた襲から一つを選んで着る。記録は端末（STORAGE_KEYS.kasane）。
 * 小物の賜り物（lib/tamawari）は男女共通のまま。
 *
 * 襲の重ね方は『満佐須計装束抄』「女房の装束の色」（綺陽装束研究所 kariginu.jp の「漢字変換バージョン」による。底本は未確認）。
 * quote はその本文のまま。五つの衣（上から）と単の色は quote から読んだもの。
 * 濃淡の向き（「匂ひて」で上下の向きが書かれていない所）と、色の見本の色（HEX）は画面のために決めたもので、史料の値ではない。
 * 何問で1疋・何疋で1つ、もゲームの決まり。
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
/** 襲を一つ仕立てるのに要る絹の疋数（ゲームの決まり） */
export const KASANE_COST = 5;

// ── 記録（端末） ──

export interface KasaneState {
  /** これまでに賜った絹の疋数（使った分も含む） */
  earned: number;
  /** 仕立てた襲と日付 */
  made: Partial<Record<KasaneId, string>>;
  /** 着ている襲（無ければ null） */
  wearing: KasaneId | null;
}

const EMPTY: KasaneState = { earned: 0, made: {}, wearing: null };

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** 壊れた値・知らない id は捨てる */
export function readKasane(): KasaneState {
  const raw = storage()?.getItem(STORAGE_KEYS.kasane);
  if (!raw) return { ...EMPTY, made: {} };
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== "object" || Array.isArray(v)) return { ...EMPTY, made: {} };
    const earned = typeof v.earned === "number" && Number.isFinite(v.earned) && v.earned > 0 ? Math.floor(v.earned) : 0;
    const made: KasaneState["made"] = {};
    if (v.made && typeof v.made === "object" && !Array.isArray(v.made)) {
      for (const [k, d] of Object.entries(v.made as Record<string, unknown>)) {
        if (BY_ID.has(k as KasaneId) && typeof d === "string") made[k as KasaneId] = d;
      }
    }
    const wearing = typeof v.wearing === "string" && made[v.wearing as KasaneId] ? (v.wearing as KasaneId) : null;
    return { earned, made, wearing };
  } catch {
    return { ...EMPTY, made: {} };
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

/** 手元に残っている絹の疋数 */
export function silkLeft(state: KasaneState): number {
  return Math.max(0, state.earned - KASANE_COST * Object.keys(state.made).length);
}

/** これまでの正解数 → 賜る絹の疋数の合計 */
export function silkFor(totalCorrect: number): number {
  return totalCorrect > 0 ? Math.floor(totalCorrect / SILK_PER) : 0;
}

/**
 * 結果画面で呼ぶ（宮仕えの道の人だけ）。これまでの正解数から絹の合計を出し、増えた分を記録して返す（増えなければ0）。
 * 合計は減らさない（記録の読み込みが遅れて小さい数が来ても、前の値のまま）。
 */
export function noteSilk(totalCorrect: number): number {
  const state = readKasane();
  const total = silkFor(totalCorrect);
  if (total <= state.earned) return 0;
  const gained = total - state.earned;
  return write({ ...state, earned: total }) ? gained : 0;
}

/** 日付（YYYY-MM-DD） */
function localDate(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** 襲を仕立てる。絹が足りない・仕立て済みなら false。はじめての襲はそのまま着る */
export function makeKasane(id: KasaneId, now: Date = new Date()): boolean {
  if (!BY_ID.has(id)) return false;
  const state = readKasane();
  if (state.made[id] || silkLeft(state) < KASANE_COST) return false;
  const made = { ...state.made, [id]: localDate(now) };
  return write({ ...state, made, wearing: state.wearing ?? id });
}

/** 仕立てた襲を着る。仕立てていなければ false */
export function wearKasane(id: KasaneId): boolean {
  const state = readKasane();
  if (!state.made[id]) return false;
  return write({ ...state, wearing: id });
}
