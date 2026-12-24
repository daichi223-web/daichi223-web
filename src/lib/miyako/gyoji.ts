/**
 * 「今日の暦」に出す、正月の行事（旧暦の日付で決まる）。
 * 文案と根拠：E:/確認用/2026-12-24_古文単_今日の暦_正月の行事_文案.md（2026-12-24 承認）
 * - 県召の除目の日は辞典で幅がある。日本国語大辞典の「十一日から三日間」に合わせた
 * - 男踏歌は十四日か十五日。望粥と重ならない十四日に置いた
 */
import { kanshi, kyureki } from "./koyomi";

export type Gyoji = {
  id: string;
  name: string;
  yomi?: string;
  /** ** で囲んだ所は太字 */
  text: string;
  /** つなぐ教材（公開中のときだけ出す） */
  yomu?: readonly { id: string; name: string }[];
};
/** day＝正月の何日か（はじめ・おわり）。shi＝正月の初めの、その十二支の日 */
type Hi = { day: readonly [number, number] } | { shi: string };

export const SHOGATSU: readonly (Gyoji & Hi)[] = [
  {
    id: "shihohai", name: "四方拝・小朝拝", yomi: "しほうはい・こちょうはい", day: [1, 1],
    text: "夜明け前の寅の刻に、天皇が清涼殿の東の庭で、属星（ぞくしょう。生まれ年で決まる星）や天地四方、父母の陵を拝んだ。そのあと、大極殿で百官が天皇に祝いを述べる「朝賀」と、清涼殿の東の庭で殿上人などが祝いを述べる「小朝拝」があった。朝賀はやがて行われなくなり、小朝拝が残った。",
  },
  {
    id: "kazoe", name: "年をとる日", day: [1, 1],
    text: "昔は、生まれた年を一歳とし、正月が来るたびに、だれもがいっせいに一歳を加えた。**この数え方を「数え年」という。**古文に出てくる年齢は、ふつう数え年である。",
  },
  {
    id: "nenohi", name: "子の日の遊び", yomi: "ねのひのあそび", shi: "子",
    text: "野に出て小さな松を根ごと引き抜き、若菜を摘んで、長寿を祝った。**松は長寿のしるしとされた。**摘んだ若菜は、熱い汁物にして食べた。",
    yomu: [{ id: "a2a8093ed5", name: "土佐日記（帰京）" }, { id: "f0740d6350", name: "王朝の歌" }],
  },
  {
    id: "uzue", name: "卯杖・卯槌", yomi: "うづえ・うづち", shi: "卯",
    text: "邪気を払うために、桃や梅などの木で作った杖や槌を贈った。杖を「卯杖」、槌の形のものを「卯槌」という。卯槌は『枕草子』にも出てくる。",
  },
  {
    id: "aouma", name: "白馬の節会", yomi: "あおうまのせちえ", day: [7, 7],
    text: "天皇が紫宸殿などで、庭に引き出された馬を見て、臣下と宴を開いた。この日に見ると、一年の邪気が除かれるとされた。もとは「青馬」と書いたが、のちに「白馬」と書くようになった。**「白馬」と書いても、「あおうま」と読む。**",
  },
  {
    id: "agatameshi", name: "県召の除目", yomi: "あがためしのじもく", day: [11, 13],
    text: "国司など、地方の役人を任命する儀式で、このころ三日ほどかけて行われた。国司になれるかどうかは、中流の貴族の家にとって一年の大事だった。",
    yomu: [{ id: "5ce9ba8c46", name: "すさまじきもの" }],
  },
  {
    id: "otokotoka", name: "男踏歌", yomi: "おとことうか", day: [14, 14],
    text: "男たちが足を踏み鳴らして歌い舞いながら、宮中や貴族の邸を回った。平安時代の中ごろに絶えた。",
  },
  {
    id: "mochigayu", name: "望粥・粥杖", yomi: "もちがゆ・かゆづえ", day: [15, 15],
    text: "満月、つまり「望（もち）」の日に、粥を食べて祝った。粥を煮た薪の燃え残りで作った杖で女性の腰を打つと、男の子が生まれるといわれた。この杖は『枕草子』に「粥の木」として出てくる。",
  },
  {
    id: "toka", name: "踏歌の節会", yomi: "とうかのせちえ", day: [16, 16],
    text: "舞姫たちが、紫宸殿の南の庭で、足を踏み鳴らして歌い舞った。男踏歌に対して「女踏歌」ともいう。",
  },
];

/** その日の正月の行事（旧暦の正月でなければ空） */
export function gyojiOf(ms: number): readonly Gyoji[] {
  const k = kyureki(ms);
  if (!k || k.month !== 1 || k.uruu) return [];
  const shi = kanshi(ms).name[1];
  // 十二支は12日でひとめぐりするので、初めのその日は必ず十二日まで
  return SHOGATSU.filter((g) => ("day" in g ? g.day[0] <= k.day && k.day <= g.day[1] : g.shi === shi && k.day <= 12));
}

/** 今の暦の1月1日〜7日に出す、旧暦の正月がいつ来るかの文。旧暦がもう正月なら null */
export function madaSaki(ms: number): Gyoji | null {
  const d = new Date(ms + 9 * 3600e3);
  if (d.getUTCMonth() !== 0 || d.getUTCDate() > 7) return null;
  const k = kyureki(ms);
  if (!k || k.month === 1) return null;
  for (let i = 1; i < 60; i++) {
    const n = kyureki(ms + i * 86400e3);
    if (n?.month !== 1 || n.day !== 1) continue;
    const g = new Date(ms + 9 * 3600e3 + i * 86400e3);
    return {
      id: "madasaki", name: "旧暦の正月は、まだ先",
      text: `今の暦では年が改まったが、旧暦ではまだ${k.tsuki}である。旧暦の正月は${g.getUTCMonth() + 1}月${g.getUTCDate()}日に来る。**旧暦では正月から春が始まるので、古文の正月は、梅が咲き始める春の初めの行事になる。**`,
    };
  }
  return null;
}
