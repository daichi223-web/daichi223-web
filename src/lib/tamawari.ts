/**
 * 賜り物：イベント（古文の場面を読み解く）でもらう品物。都の地図の自分の家の札（「賜り物の棚」）に飾る。
 * 2027-01-01 ユーザー指示「それをやめたい」「アイテムはこういうイベントに紐付けてもらえるようにしたい」で、
 * 単語クイズの正解や文法道場のクリアなどで渡すのをやめた（そのときの品の表は tamawariMukashi.ts）。
 *
 * 渡すのは「内裏（清涼殿）を歩く」のページ（同じ origin で開く別の HTML。docs/aruku.md）。
 * 場面を読み解いたときに、localStorage の STORAGE_KEYS.tamawariItems（'kobun.tamawari.items'）へ
 * {"kaishi":"2027-01-01"}（id と、もらった日 YYYY-MM-DD）の形で直接書き込む。古文単の側は読むだけ。
 * id は記録の鍵で、そのページとの約束でもあるので、変えない・使い回さない。
 * 説明の文は AI 作成・教員未確認。根拠は教材の本文（public/texts-v3）で確かめた範囲だけ。
 */
import { STORAGE_KEYS } from "./storageKeys";

export type TamawariId = "senji" | "kezurikuzu" | "kaishi" | "momonohana" | "kawarake" | "kokinshu" | "kokiden-no-fumi" | "takaie-no-hone" | "fuji-no-kemuri";

/** 棚の段 */
export type TamawariGroup = "dekigoto";
export const TAMAWARI_GROUPS: readonly { id: TamawariGroup; label: string }[] = [{ id: "dekigoto", label: "場面の品" }];

export interface TamawariItem {
  id: TamawariId;
  group: TamawariGroup;
  name: string;
  yomi: string;
  /** 絵の中の物が分からないとき（絵が届く前など）に出す1字 */
  mark: string;
  /** もらえる場面（生徒はまだ内裏のページを開けないので、棚には出さない） */
  how: string;
  /** 説明（AI 作成・教員未確認） */
  text: string;
  /** 教材・作品とのつながり（無ければ省く） */
  link?: string;
}

/** 棚に並べる順 */
export const TAMAWARI_ITEMS: readonly TamawariItem[] = [
  // 教材 e1e23236de
  {
    id: "senji",
    group: "dekigoto",
    name: "宣旨",
    yomi: "せんじ",
    mark: "宣",
    how: "『大鏡』道長、栄華への第一歩 の、宣旨を待つ場面を読み解く",
    text: "天皇の命令を伝える公の文書。また、その命令。",
    link: "教材「道長、栄華への第一歩」（大鏡）では、道長の姉の女院が、帝の夜の御殿に入って泣く泣く願い出る。道長が胸のつぶれる思いで待っていると、女院が戸を押しあけて出て、「あはや、宣旨下りぬ」と告げる。",
  },
  // 教材 3b84921e74
  {
    id: "kezurikuzu",
    group: "dekigoto",
    name: "削り屑",
    yomi: "けずりくず",
    mark: "削",
    how: "『大鏡』肝試し の場面を読み解く",
    text: "道長が、大極殿の高御座（天皇の玉座）の、南側の柱のもとを小刀で削り取った物。",
    link: "教材「肝試し」（大鏡）では、闇夜に一人で大極殿へ行った道長が、行った証拠に持ち帰る。翌朝、蔵人が柱の削り跡に押し付けてみると、「つゆ違はざりけり」。",
  },
  // 教材 18019954e6
  {
    id: "kaishi",
    group: "dekigoto",
    name: "懐紙",
    yomi: "かいし",
    mark: "懐",
    how: "『枕草子』二月つごもりごろに の場面を読み解く",
    text: "公任の宰相が、「すこし春ある心地こそすれ」と下の句を書いてよこした紙。",
    link: "教材「二月つごもりごろに」（枕草子）では、清少納言が思いわずらった末に、「空寒み花にまがへて散る雪に」と上の句を付けて、「わななくわななく」書いて渡す。",
  },
  // 教材 ff9c2346eb
  {
    id: "momonohana",
    group: "dekigoto",
    name: "桃の花",
    yomi: "もものはな",
    mark: "桃",
    how: "『枕草子』上にさぶらふ御猫は の場面を読み解く",
    text: "三月三日に、頭弁が犬の翁丸の頭にささせた花。",
    link: "教材「上にさぶらふ御猫は」（枕草子）では、翁丸が御所を追われたあと、女房たちが、三月三日の翁丸の姿を思い出して、気の毒がる。頭弁が「柳かづらせさせ、桃の花をかざしにささせ、桜、腰にさしなどして」歩かせた日のことである。",
  },
  // 教材 b8832b8fec
  {
    id: "kawarake",
    group: "dekigoto",
    name: "土器のかけら",
    yomi: "かわらけのかけら",
    mark: "土",
    how: "『大鏡』中宮安子の嫉妬 の場面を読み解く",
    text: "上の御局を隔てる壁にあけた穴を、通るくらいの大きさの、土器の割れ。",
    link: "教材「中宮安子の嫉妬」（大鏡）では、穴からのぞいた安子が、小一条の女御の美しさにいっそうねたましくなって、「穴よりとほるばかりの土器の割れして」打たせる。",
  },
  // 教材 bb32c7b026
  {
    id: "kokinshu",
    group: "dekigoto",
    name: "古今集",
    yomi: "こきんしゅう",
    mark: "古",
    how: "『大鏡』宣耀殿の女御 の場面を読み解く",
    text: "最初の勅撰和歌集『古今和歌集』。",
    link: "教材「宣耀殿の女御」（大鏡）では、女御が『古今集』をそらで覚えていると聞いた帝が、「こころみに本をかくして」問う。女御は、詞書も歌も、一つもまちがえなかった。",
  },
  // 教材 f7aee682ff
  {
    id: "kokiden-no-fumi",
    group: "dekigoto",
    name: "弘徽殿女御の手紙",
    yomi: "こきでんのにょうごのてがみ",
    mark: "文",
    how: "『大鏡』花山院の出家 の場面を読み解く",
    text: "花山天皇が愛した、亡き弘徽殿女御（藤原忯子）の手紙。",
    link: "教材「花山院の出家」（大鏡）では、帝が、「日ごろ破り残して御身を放たず御覧じける」手紙を思い出し、「しばし。」と言って、取りにもどる。そのあいだに、粟田殿（道兼）が、うそ泣きをして、出家をせきたてる。",
  },
  // 教材 6f8c66024b
  {
    id: "takaie-no-hone",
    group: "dekigoto",
    name: "扇の骨",
    yomi: "おうぎのほね",
    mark: "骨",
    how: "『枕草子』中納言参りたまひて の場面を読み解く",
    text: "扇の骨組み。これに紙を張ると、扇になる。",
    link: "教材「中納言参りたまひて」（枕草子）では、隆家が、手に入れた骨を、「さらにまだ見ぬ骨のさまなり。」と人々も言う、と自慢する。清少納言が「くらげのななり。」と返すと、隆家は「これは隆家が言にしてむ。」と言って笑う。",
  },
  // 教材 067781f251
  {
    id: "fuji-no-kemuri",
    group: "dekigoto",
    name: "不死の薬と手紙",
    yomi: "ふしのくすりとてがみ",
    mark: "煙",
    how: "『竹取物語』ふじの煙 の場面を読み解く",
    text: "かぐや姫が、天に上る前に、帝に残した薬と手紙。",
    link: "教材「ふじの煙」（竹取物語）では、帝が、「死なぬ薬もなににかはせむ」とよみ、勅使に、天に近い駿河の国の山へ行って、「御文、不死の薬の壺並べて、火をつけて燃やすべき由」を命じる。",
  },
];

const BY_ID = new Map(TAMAWARI_ITEMS.map((t) => [t.id, t]));

export function tamawariItem(id: TamawariId): TamawariItem {
  const t = BY_ID.get(id);
  if (!t) throw new Error(`賜り物が無い: ${id}`);
  return t;
}

/**
 * 絵のある物（public/tamawari/<id>.webp。「内裏を歩く」の品物の絵と同じ物）。
 * 品物を足したら、絵もここに足す（足し忘れ・足しすぎはテストが止める）。
 */
export const TAMAWARI_ART: ReadonlySet<TamawariId> = new Set<TamawariId>(["senji", "kezurikuzu", "kaishi", "momonohana", "kawarake", "kokinshu", "kokiden-no-fumi", "takaie-no-hone", "fuji-no-kemuri"]);

/** 絵の場所。絵が無い物は null（1字の丸で出す） */
export const tamawariImage = (id: TamawariId): string | null => (TAMAWARI_ART.has(id) ? `/tamawari/${id}.webp` : null);

// ── 記録（端末。書くのは内裏のページ） ──

export type TamawariRecord = Partial<Record<TamawariId, string>>;

/** もらった物と日付。壊れた値・いまの表に無い id（前の32品など）は捨てる */
export function readTamawari(): TamawariRecord {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEYS.tamawariItems) ?? "{}") as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: TamawariRecord = {};
    for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
      if (BY_ID.has(k as TamawariId) && typeof d === "string") out[k as TamawariId] = d;
    }
    return out;
  } catch {
    return {};
  }
}
