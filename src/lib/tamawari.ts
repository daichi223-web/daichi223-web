/**
 * 賜り物（2026-12-21、ユーザー指示「アワードを家に飾れるように」「古文常識的な物」「持ち物とか」
 * 「単語の連続正解や、文法のクリアなどで」「教材は家が復活する」）。
 *
 * 学習の達成ごとに古文常識の持ち物を1つ賜り、都の地図の自分の家の札（「賜り物の棚」）に飾る。
 * - 単語：クイズをまたいで続けた連続正解（10・30・50）、単語王（330問全問正解）、単語最強王（多義語200問全問正解）
 * - 文法：文法道場の分野（用言・助動詞・助詞・敬語・識別）の単元をすべてクリア
 * 2026-12-21 続き（ユーザー指示「仏の御石の鉢」「笛の名手のふえとか」「他にも作中に出てくる物はたくさんあるはず」）：
 * - 竹取の五つの宝：単語の連続正解の続き（100・150・200・250・330）
 * - 作中の物：これまでの正解数（100〜5000）・文法道場でクリアした単元の数（5〜30）・続けて学んだ最長の日数（3〜30日）
 * 記録は端末だけ（STORAGE_KEYS.tamawariItems）。id は記録の鍵なので変えない・使い回さない。
 * 説明の文は AI 作成・教員未確認。根拠は国語 Vault の教材本文・語彙DB・人物の調査で確かめた範囲だけ。
 * 絵は Codex の依頼19（E:\A2A\_work\kobun-chat-feedback\共同作業_Claude_Codex.md）で public/tamawari/<id>.webp に入れる。
 */
import { STORAGE_KEYS } from "./storageKeys";

export type TamawariId =
  | "hiougi"
  | "yokobue"
  | "biwa"
  | "roku-onzo"
  | "onshi-onzo"
  | "suzuribako"
  | "shaku"
  | "takimono"
  | "kanmuri"
  | "sou-no-koto"
  // 竹取の五つの宝
  | "hotoke-no-hachi"
  | "horai-no-eda"
  | "hinezumi-no-kawaginu"
  | "tatsu-no-tama"
  | "koyasugai"
  // 作中の物
  | "yasumasa-fue"
  | "atsukane-hichiriki"
  | "ougi-no-hone"
  | "genji-gojuyokan"
  | "ama-no-hagoromo"
  | "saeda"
  | "hafutatsu"
  | "tadanori-makimono"
  | "kokinshu"
  | "michinaga-ya"
  | "fushi-no-kusuri"
  | "suzume-fuseko"
  | "michitsuna-taka"
  | "yoshihide-fudo"
  | "kochi-ume"
  // 紙（2026-12-22 ユーザー「筆や紙などは」）
  | "michinoku-gami"
  | "nasuno-gami";

/** 棚の段（賜り物／竹取の五つの宝／作中の物） */
export type TamawariGroup = "tamawari" | "taketori" | "sakuchu";
export const TAMAWARI_GROUPS: readonly { id: TamawariGroup; label: string }[] = [
  { id: "tamawari", label: "賜り物" },
  { id: "taketori", label: "竹取の五つの宝" },
  { id: "sakuchu", label: "作中の物" },
];

/** 文法道場の分野（topicMeta の category と同じ名前） */
export type GrammarField = "用言" | "助動詞" | "助詞" | "敬語" | "識別";

export interface TamawariItem {
  id: TamawariId;
  group: TamawariGroup;
  name: string;
  yomi: string;
  /** 絵の中の物が分からないとき（絵が届く前など）に出す1字 */
  mark: string;
  /** もらえる条件（棚の🔒の下に出す） */
  how: string;
  /** 説明（AI 作成・教員未確認） */
  text: string;
  /** 教材・作品とのつながり（無ければ省く） */
  link?: string;
}

/** 単語クイズの連続正解で賜る数 */
export const STREAK_STEPS: readonly { n: number; id: TamawariId }[] = [
  { n: 10, id: "hiougi" },
  { n: 30, id: "yokobue" },
  { n: 50, id: "biwa" },
  { n: 100, id: "hotoke-no-hachi" },
  { n: 150, id: "horai-no-eda" },
  { n: 200, id: "hinezumi-no-kawaginu" },
  { n: 250, id: "tatsu-no-tama" },
  { n: 330, id: "koyasugai" },
];

/** これまでの正解数（学習の記録の正解の合計）で賜る数 */
export const TOTAL_CORRECT_STEPS: readonly { n: number; id: TamawariId }[] = [
  { n: 50, id: "michinoku-gami" },
  { n: 100, id: "yasumasa-fue" },
  { n: 300, id: "atsukane-hichiriki" },
  { n: 500, id: "ougi-no-hone" },
  { n: 1000, id: "genji-gojuyokan" },
  { n: 2000, id: "ama-no-hagoromo" },
  { n: 3000, id: "saeda" },
  { n: 5000, id: "hafutatsu" },
];

/** 文法道場でクリアした単元の数で賜る数 */
export const GRAMMAR_CLEAR_STEPS: readonly { n: number; id: TamawariId }[] = [
  { n: 5, id: "tadanori-makimono" },
  { n: 10, id: "kokinshu" },
  { n: 20, id: "michinaga-ya" },
  { n: 30, id: "fushi-no-kusuri" },
];

/** 続けて学んだ最長の日数（lib/streak の longest）で賜る数 */
export const DAYS_STEPS: readonly { n: number; id: TamawariId }[] = [
  { n: 3, id: "suzume-fuseko" },
  { n: 7, id: "michitsuna-taka" },
  { n: 14, id: "yoshihide-fudo" },
  { n: 30, id: "kochi-ume" },
  { n: 60, id: "nasuno-gami" },
];

/** その数に届いた段の物をすべて（前に届いていた段も。持っている物は grantTamawari が外す） */
export function reachedItems(steps: readonly { n: number; id: TamawariId }[], value: number): TamawariId[] {
  return steps.filter((s) => value >= s.n).map((s) => s.id);
}

export const FIELD_ITEMS: Readonly<Record<GrammarField, TamawariId>> = {
  用言: "suzuribako",
  助動詞: "shaku",
  助詞: "takimono",
  敬語: "kanmuri",
  識別: "sou-no-koto",
};

/** 棚に並べる順 */
export const TAMAWARI_ITEMS: readonly TamawariItem[] = [
  {
    id: "hiougi",
    group: "tamawari",
    name: "檜扇",
    yomi: "ひおうぎ",
    mark: "扇",
    how: "単語クイズで10問続けて正解する",
    text: "檜の薄い板を重ねて、糸でとじた扇。貴族が手に持つもので、女性の檜扇は衵扇（あこめおうぎ）といい、彩色した。",
  },
  {
    id: "yokobue",
    group: "tamawari",
    name: "横笛",
    yomi: "よこぶえ",
    mark: "笛",
    how: "単語クイズで30問続けて正解する",
    text: "竹で作った横笛。笛を吹くことは貴族のたしなみで、宴の管絃の遊びでも奏でた。",
    link: "教材「袴垂、保昌にあふこと」では、保昌が笛を吹きながら夜道を悠然と歩いていく。",
  },
  {
    id: "biwa",
    group: "tamawari",
    name: "琵琶",
    yomi: "びわ",
    mark: "琶",
    how: "単語クイズで50問続けて正解する",
    text: "四本の弦を撥で弾く楽器。箏の琴などと合わせて、管絃の遊びで奏でた。",
    link: "教材「霧の中のかいま見」では、月の光と霧の中で、姫君たちが琵琶と琴を弾いている。",
  },
  {
    id: "roku-onzo",
    group: "tamawari",
    name: "禄の御衣",
    yomi: "ろくのおんぞ",
    mark: "衣",
    how: "単語クイズで330問すべて正解する（単語王）",
    text: "ほうびとして与える衣。衣をかぶせるようにして与えることから「かづけもの」とも言う（「かづく」〈下二段〉＝ほうびの衣を与える）。",
    link: "教材「燕の子安貝」では、中納言が喜んで「御衣脱ぎてかづけたまひつ」と、くらつ麻呂に自分の衣を与えている。",
  },
  {
    id: "onshi-onzo",
    group: "tamawari",
    name: "恩賜の御衣",
    yomi: "おんしのぎょい",
    mark: "賜",
    how: "多義語モードで、すべての多義語に正解する（単語最強王）",
    text: "帝から賜った衣。菅原道真は大宰府に移されたあとも、帝から賜った御衣を大切にした。",
    link: "道真の詩「九月十日」（『菅家後集』）に「恩賜の御衣今此に在り　捧持して毎日余香を拝す」（いただいた御衣は今ここにある。毎日ささげ持って、残り香を拝んでいる）。",
  },
  {
    id: "suzuribako",
    group: "tamawari",
    name: "硯箱",
    yomi: "すずりばこ",
    mark: "硯",
    how: "文法道場「用言」の単元をすべてクリアする",
    text: "硯・墨・筆などを入れておく箱。蒔絵で飾ったものもあり、手紙や歌を書くときにそばに置いた。",
  },
  {
    id: "shaku",
    group: "tamawari",
    name: "笏",
    yomi: "しゃく",
    mark: "笏",
    how: "文法道場「助動詞」の単元をすべてクリアする",
    text: "束帯の正装のとき、手に持つ細長い板。位の高い貴族が儀式に臨むときの持ち物。",
  },
  {
    id: "takimono",
    group: "tamawari",
    name: "薫物",
    yomi: "たきもの",
    mark: "香",
    how: "文法道場「助詞」の単元をすべてクリアする",
    text: "香を練り合わせて作ったもの。たいて衣に香りをしみこませた（たきしめる）ので、物語では香りでその人と分かる場面が多い。",
  },
  {
    id: "kanmuri",
    group: "tamawari",
    name: "冠",
    yomi: "かんむり",
    mark: "冠",
    how: "文法道場「敬語」の単元をすべてクリアする",
    text: "束帯や衣冠のときに頭にかぶるもの。男子は元服して初めて冠をかぶり、一人前のしるしとした。",
    link: "『伊勢物語』の第一段「初冠」は、元服したばかりの男の話から始まる。",
  },
  {
    id: "sou-no-koto",
    group: "tamawari",
    name: "箏の琴",
    yomi: "そうのこと",
    mark: "箏",
    how: "文法道場「識別」の単元をすべてクリアする",
    text: "十三本の弦の琴。弦ごとに柱（じ）を立てて音を合わせ、指にはめた爪で弾く。",
  },
  // ── 竹取の五つの宝（教材「仏の御石の鉢」「蓬萊の玉の枝」「火鼠の皮衣」「龍の首の玉」「燕の子安貝」） ──
  {
    id: "hotoke-no-hachi",
    group: "taketori",
    name: "仏の御石の鉢",
    yomi: "ほとけのみいしのはち",
    mark: "鉢",
    how: "単語クイズで100問続けて正解する",
    text: "天竺にあるという、仏の使った石の鉢。本物なら光があるはずのもの。",
    link: "教材「仏の御石の鉢」では、石作の皇子が賓頭盧（びんづる）の前に置かれていた鉢を持って来るが、蛍ほどの光も無く、かぐや姫に見破られる。皇子は鉢を捨てても「はぢを捨て」て言い寄った。",
  },
  {
    id: "horai-no-eda",
    group: "taketori",
    name: "蓬萊の玉の枝",
    yomi: "ほうらいのたまのえだ",
    mark: "枝",
    how: "単語クイズで150問続けて正解する",
    text: "東の海の仙境・蓬萊山にあるという、根が銀、茎が金、実が白い玉の木の枝。",
    link: "教材「蓬萊の玉の枝」では、庫持の皇子が鍛冶の匠に作らせた偽物を持って来るが、匠たちがほうびを求めて訴え出て、偽物と知られる。",
  },
  {
    id: "hinezumi-no-kawaginu",
    group: "taketori",
    name: "火鼠の皮衣",
    yomi: "ひねずみのかわぎぬ",
    mark: "裘",
    how: "単語クイズで200問続けて正解する",
    text: "火の中にすむという鼠の毛で織った、火に焼けない皮衣。",
    link: "教材「火鼠の皮衣」では、右大臣阿部御主人が唐土から手に入れた皮衣を、かぐや姫が火にくべさせると、めらめらと焼けてしまう。",
  },
  {
    id: "tatsu-no-tama",
    group: "taketori",
    name: "龍の首の玉",
    yomi: "たつのくびのたま",
    mark: "玉",
    how: "単語クイズで250問続けて正解する",
    text: "龍の首にあるという、五色に光る玉。龍は雷や嵐を起こすと考えられていた。",
    link: "教材「龍の首の玉」では、大納言大伴御行が自ら海に出るが、激しい嵐と雷にあい、玉をあきらめる。",
  },
  {
    id: "koyasugai",
    group: "taketori",
    name: "燕の子安貝",
    yomi: "つばめのこやすがい",
    mark: "貝",
    how: "単語クイズで330問続けて正解する",
    text: "燕が子を産むときに持つという貝。",
    link: "教材「燕の子安貝」では、中納言石上麻呂足が自ら取ろうとして落ち、手につかんでいたのは燕の古糞だった。この話から「かひなし」という言葉が生まれた、と語源を説いて結ぶ。",
  },
  // ── 作中の物（これまでの正解数） ──
  {
    id: "michinoku-gami",
    group: "sakuchu",
    name: "陸奥紙",
    yomi: "みちのくにがみ",
    mark: "紙",
    how: "これまでに50問正解する",
    text: "陸奥国でつくられた上等の紙。白くて丈夫。",
    link: "教材「宣耀殿の女御」（大鏡）では、女御の御髪の一筋を陸奥紙の上に置くと、少しも隙間が見えなかったと語られる。",
  },
  {
    id: "yasumasa-fue",
    group: "sakuchu",
    name: "保昌の笛",
    yomi: "やすまさのふえ",
    mark: "笛",
    how: "これまでに100問正解する",
    text: "藤原保昌が夜道で吹いていた笛。",
    link: "教材「袴垂、保昌にあふこと」では、衣を奪おうと後をつけた盗賊の袴垂が、笛を吹きながら悠然と歩む保昌の気迫に、手も足も出ない。",
  },
  {
    id: "atsukane-hichiriki",
    group: "sakuchu",
    name: "敦兼の篳篥",
    yomi: "あつかねのひちりき",
    mark: "篥",
    how: "これまでに300問正解する",
    text: "篳篥は、雅楽の主旋律を奏する管楽器。哀切な音色が特徴。",
    link: "教材「刑部卿敦兼の北の方」では、敦兼が秋の夜更けに篳篥を吹き、催馬楽「更衣」の一節をうたって、北の方の心を取り戻す。",
  },
  {
    id: "ougi-no-hone",
    group: "sakuchu",
    name: "隆家の扇の骨",
    yomi: "たかいえのおうぎのほね",
    mark: "骨",
    how: "これまでに500問正解する",
    text: "中納言藤原隆家が「さらにまだ見ぬ骨のさま」と中宮定子に自慢した扇の骨。",
    link: "教材「中納言参りたまひて」では、清少納言が「くらげの骨」と切り返し、隆家はその言葉を気に入る。",
  },
  {
    id: "genji-gojuyokan",
    group: "sakuchu",
    name: "源氏の五十余巻",
    yomi: "げんじのごじゅうよかん",
    mark: "巻",
    how: "これまでに1000問正解する",
    text: "『源氏物語』の五十余巻。櫃（ひつ）に入ったまま贈られた。",
    link: "教材「源氏の五十余巻」（更級日記）では、物語にあこがれる少女が、おばから五十余巻を手に入れて夢中で読みふける。",
  },
  {
    id: "ama-no-hagoromo",
    group: "sakuchu",
    name: "天の羽衣",
    yomi: "あまのはごろも",
    mark: "羽",
    how: "これまでに2000問正解する",
    text: "天人の衣。着ると、地上への思いが消える。",
    link: "教材「天の羽衣」では、天人がかぐや姫に天の羽衣を着せると、翁をいとおしく思う心も消え、かぐや姫は天に上っていく。",
  },
  {
    id: "saeda",
    group: "sakuchu",
    name: "小枝",
    yomi: "こえだ",
    mark: "枝",
    how: "これまでに3000問正解する",
    text: "平敦盛が錦の袋に入れて腰に差していた笛。祖父の忠盛が笛の上手で、鳥羽院から賜った笛と伝わる。父の経盛を経て、敦盛が持っていた。",
    link: "『平家物語』巻第九「敦盛最期」に「名をば小枝とぞ申しける」。",
  },
  {
    id: "hafutatsu",
    group: "sakuchu",
    name: "葉二",
    yomi: "はふたつ",
    mark: "葉",
    how: "これまでに5000問正解する",
    text: "博雅三位が月の夜に朱雀門の前で笛を吹いていると、同じように笛を吹く男がいて、ためしに笛を取り替えると、世に無いほどの笛だった。のちに浄蔵がこの笛を朱雀門で吹くと、楼の上から「なほ逸物かな」とほめる声がして、鬼の笛と知られた。",
    link: "『十訓抄』第十に「『葉二』と名づけて、天下第一の笛なり」。笛には赤い葉と青い葉が一つずつあったと伝える。",
  },
  // ── 作中の物（文法道場でクリアした単元の数） ──
  {
    id: "tadanori-makimono",
    group: "sakuchu",
    name: "忠度の歌の巻物",
    yomi: "ただのりのうたのまきもの",
    mark: "巻",
    how: "文法道場で5つの単元をクリアする",
    text: "平忠度が、自分の歌百余首を書き集めた巻物。",
    link: "教材「忠度の都落ち」では、都を落ちる忠度が引き返して、この巻物を藤原俊成に託し、勅撰集に入れてほしいと願う。",
  },
  {
    id: "kokinshu",
    group: "sakuchu",
    name: "古今集",
    yomi: "こきんしゅう",
    mark: "古",
    how: "文法道場で10の単元をクリアする",
    text: "最初の勅撰和歌集『古今和歌集』。",
    link: "教材「宣耀殿の女御」では、女御が『古今集』全巻をそらんじていた。知らせを聞いた父の大臣は、束帯の姿で神仏に祈る。",
  },
  {
    id: "michinaga-ya",
    group: "sakuchu",
    name: "道長の矢",
    yomi: "みちながのや",
    mark: "矢",
    how: "文法道場で20の単元をクリアする",
    text: "藤原道長が、伊周との弓比べで射た矢。",
    link: "教材「南の院の競射」では、道長が「道長が家より帝・后立ちたまふべきものならば、この矢あたれ」と言って射ると、的の真ん中に当たる。",
  },
  {
    id: "fushi-no-kusuri",
    group: "sakuchu",
    name: "不死の薬と御文",
    yomi: "ふしのくすりとおんふみ",
    mark: "薬",
    how: "文法道場で30の単元をクリアする",
    text: "かぐや姫が天に上る前に、帝に残した不死の薬と手紙。",
    link: "教材「ふじの煙」では、帝は会えないのなら不死の薬も何になろうと、天に最も近い駿河の国の山の頂で、手紙と不死の薬を燃やさせる。",
  },
  // ── 作中の物（続けて学んだ日数） ──
  {
    id: "suzume-fuseko",
    group: "sakuchu",
    name: "雀の子と伏籠",
    yomi: "すずめのことふせご",
    mark: "雀",
    how: "3日続けて学ぶ",
    text: "伏籠は、衣に香をたきしめたり、虫を入れたりする籠。",
    link: "教材「若紫の君」では、少女が「雀の子を犬君が逃がしつる。伏籠のうちに籠めたりつるものを」と泣いて訴える。",
  },
  {
    id: "michitsuna-taka",
    group: "sakuchu",
    name: "道綱の鷹",
    yomi: "みちつなのたか",
    mark: "鷹",
    how: "7日続けて学ぶ",
    text: "藤原道綱が大切にしていた鷹。",
    link: "教材「道綱鷹を放つ」（蜻蛉日記）では、母が出家の気持ちを打ち明けると、幼い道綱は自分も法師になると言って、鷹を放ってしまう。",
  },
  {
    id: "yoshihide-fudo",
    group: "sakuchu",
    name: "良秀の不動の絵",
    yomi: "よしひでのふどうのえ",
    mark: "不",
    how: "14日続けて学ぶ",
    text: "絵仏師良秀が描いた不動明王の絵。のちに「良秀のよぢり不動」と呼ばれた。",
    link: "教材「絵仏師良秀」では、自分の家が焼けるのを見ながら、良秀は不動明王の火炎の描き方を会得したと喜ぶ。",
  },
  {
    id: "kochi-ume",
    group: "sakuchu",
    name: "東風吹かばの梅",
    yomi: "こちふかばのうめ",
    mark: "梅",
    how: "30日続けて学ぶ",
    text: "菅原道真が大宰府へ発つときに、歌を詠みかけた家の梅。",
    link: "教材「菅公配流」に「東風吹かばにほひおこせよ梅の花あるじなしとて春を忘るな」。",
  },
  {
    id: "nasuno-gami",
    group: "sakuchu",
    name: "宮木の那須野紙",
    yomi: "みやぎのなすのがみ",
    mark: "紙",
    how: "60日続けて学ぶ",
    text: "夫の勝四郎の帰りを七年待った宮木が、死を前にした気持ちを歌に書き残した紙。",
    link: "教材「浅茅が宿」（雨月物語）では、木の端に貼られた那須野紙がひどく古び、文字もまだらに消えていたが、まさしく妻の筆跡で、「さりともと思ふ心にはかられて世にも今日まで生ける命か」とあった。",
  },
];

const BY_ID = new Map(TAMAWARI_ITEMS.map((t) => [t.id, t]));

export function tamawariItem(id: TamawariId): TamawariItem {
  const t = BY_ID.get(id);
  if (!t) throw new Error(`賜り物が無い: ${id}`);
  return t;
}

/**
 * 絵のある物（public/tamawari/<id>.webp。原本と作り直しは assets-src/tamawari/build.py）。
 * 依頼19の10点は 2026-12-21 に組み込み済み。依頼20の20点は届いたらここに足す（足し忘れ・足しすぎはテストが止める）。
 */
export const TAMAWARI_ART: ReadonlySet<TamawariId> = new Set<TamawariId>([
  "hiougi",
  "yokobue",
  "biwa",
  "roku-onzo",
  "onshi-onzo",
  "suzuribako",
  "shaku",
  "takimono",
  "kanmuri",
  "sou-no-koto",
  // 依頼20（2026-12-22 納品）
  "hotoke-no-hachi",
  "horai-no-eda",
  "hinezumi-no-kawaginu",
  "tatsu-no-tama",
  "koyasugai",
  "yasumasa-fue",
  "atsukane-hichiriki",
  "ougi-no-hone",
  "genji-gojuyokan",
  "ama-no-hagoromo",
  "saeda",
  "hafutatsu",
  "tadanori-makimono",
  "kokinshu",
  "michinaga-ya",
  "fushi-no-kusuri",
  "suzume-fuseko",
  "michitsuna-taka",
  "yoshihide-fudo",
  "kochi-ume",
  // 依頼21（2026-12-22 納品）
  "michinoku-gami",
  "nasuno-gami",
]);

/** 絵の場所。絵が無い物は null（1字の丸で出す） */
export const tamawariImage = (id: TamawariId): string | null => (TAMAWARI_ART.has(id) ? `/tamawari/${id}.webp` : null);

// ── 記録（端末） ──

export type TamawariRecord = Partial<Record<TamawariId, string>>;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** もらった物と日付。壊れた値・知らない id は捨てる */
export function readTamawari(): TamawariRecord {
  const raw = storage()?.getItem(STORAGE_KEYS.tamawariItems);
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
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

/** 端末の日付（YYYY-MM-DD） */
export function localDate(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** まだ持っていない物だけを記録し、新しくもらった物を返す（持っている物は日付を変えない） */
export function grantTamawari(ids: readonly TamawariId[], now: Date = new Date()): TamawariId[] {
  if (ids.length === 0) return [];
  const rec = readTamawari();
  const fresh = ids.filter((id, i) => !rec[id] && ids.indexOf(id) === i);
  if (fresh.length === 0) return [];
  for (const id of fresh) rec[id] = localDate(now);
  try {
    storage()?.setItem(STORAGE_KEYS.tamawariItems, JSON.stringify(rec));
  } catch {
    return [];
  }
  return fresh;
}

// ── 単語クイズの連続正解（クイズをまたいで数える。間違えたら0） ──

export function readWordStreak(): number {
  const n = Number(storage()?.getItem(STORAGE_KEYS.tamawariWordStreak) ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 連続の数 → その数で賜る物（ちょうどその数に届いたときだけ） */
export function streakItemsAt(count: number): TamawariId[] {
  return STREAK_STEPS.filter((s) => s.n === count).map((s) => s.id);
}

// 同じ問題の答え合わせが描き直されても1回だけ数え、2回目からは1回目の結果を返す
// （lib/answerStreak の noteAnswer と同じ考え方。描画の中から呼ばれるため）
let counted = new WeakMap<object, TamawariId[]>();

/**
 * 単語クイズで1問答えたときに呼ぶ。連続の数を進め（不正解なら0）、届いた数の物を賜る。
 * この問題で新しくもらった物を返す（無ければ空）。同じ問題なら何度呼んでも同じ値で、数は1回しか進まない。
 */
export function noteWordAnswerForTamawari(question: object, correct: boolean, now: Date = new Date()): TamawariId[] {
  const before = counted.get(question);
  if (before) return before;
  const next = correct ? readWordStreak() + 1 : 0;
  try {
    storage()?.setItem(STORAGE_KEYS.tamawariWordStreak, String(next));
  } catch {
    /* 書けない端末では数えない */
  }
  const got = correct ? grantTamawari(streakItemsAt(next), now) : [];
  counted.set(question, got);
  return got;
}

/** テスト用 */
export function resetTamawariCountedForTest(): void {
  counted = new WeakMap();
}

// ── 文法道場の分野 ──

/**
 * 分野ごとに、問題のある単元がすべてクリアなら、その分野の物を返す。
 * topics＝分野の並びにある単元（DOJO_RANGE_TOPICS）、hasDrills＝問題がある単元か、isClear＝単元がクリアか。
 */
export function grammarFieldItems(
  topics: readonly string[],
  categoryOf: (id: string) => string | undefined,
  hasDrills: (id: string) => boolean,
  isClear: (id: string) => boolean
): TamawariId[] {
  const out: TamawariId[] = [];
  for (const [field, item] of Object.entries(FIELD_ITEMS) as [GrammarField, TamawariId][]) {
    const units = topics.filter((t) => categoryOf(t) === field && hasDrills(t));
    if (units.length > 0 && units.every(isClear)) out.push(item);
  }
  return out;
}

// ── これまでの正解数・続けて学んだ日数 ──

/** 結果画面で呼ぶ。届いた段の物のうち、持っていない物を記録して返す */
export function grantProgressItems(p: { totalCorrect: number; longestDays: number }, now: Date = new Date()): TamawariId[] {
  return grantTamawari([...reachedItems(TOTAL_CORRECT_STEPS, p.totalCorrect), ...reachedItems(DAYS_STEPS, p.longestDays)], now);
}
