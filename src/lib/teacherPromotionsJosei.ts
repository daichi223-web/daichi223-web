import { isKouhi } from './kanshokuJosei';
import { rankFullName } from './nobleData';
import { pickVariant, type TeacherId } from './teachers';
import { TEACHER_PROMOTIONS, promotionKeyFor } from './teacherPromotions';
import { JOSEI_PROMOTIONS } from './teacherPromotionsJoseiData';

// 宮仕えの道（女性版）の昇進のお祝い。台詞は teacherPromotionsJoseiData.ts（生成物・AI 作成・教員未確認）。
// 女官：男性の装束や官職に触れる4つの場面だけ女性版の文にし、地下の間と極位は男性版と同じ文を使う。
// 台詞のあるのは男性版と同じ10人。ほかの先生は null（ふだんのあいさつが出る）。
// 后妃：更衣・女御・中宮になったときの一言は、位が上がったときだけでなく、職を選んでホームに戻ったときにも言う。どれも1度だけ。

export type KouhiIntro = 'koui' | 'judai' | 'nyogo' | 'chugu';

export const KOUHI_SAID_KEY = 'kobun.noble.kouhiSaid';

function readSaid(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KOUHI_SAID_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** まだ祝っていない后妃の名なら、その場面。女官と、もう祝った后妃は null。女御は、更衣を経ていれば nyogo、女官からなら judai（入内）。before は1つ下の段の職 */
export function kouhiIntroOf(post: string, before: string | null, said: readonly string[] = readSaid()): KouhiIntro | null {
  if (!isKouhi(post) || said.includes(post)) return null;
  if (post === '更衣') return 'koui';
  if (post === '中宮') return 'chugu';
  return before === '更衣' || said.includes('更衣') ? 'nyogo' : 'judai';
}

/** 祝った后妃の名を控える */
export function markKouhiSaid(post: string): void {
  const said = readSaid();
  if (said.includes(post)) return;
  try {
    localStorage.setItem(KOUHI_SAID_KEY, JSON.stringify([...said, post]));
  } catch {
    /* noop */
  }
}

/** 后妃になったときの、吹き出しの見出し */
export const KOUHI_INTRO_LABEL: Record<KouhiIntro, string> = {
  koui: '更衣になりました',
  judai: '入内 ― 女御になりました',
  nyogo: '女御になりました',
  chugu: '立后 ― 中宮になりました',
};

export function pickKouhiIntro(teacher: TeacherId, intro: KouhiIntro): string | null {
  return JOSEI_PROMOTIONS[teacher]?.[intro][0] ?? null;
}

/** 宮仕えの道の昇進のお祝いの一言。post は今名乗っている職 */
export function pickPromotionJosei({ teacher, n, rank, post, seed = '' }: { teacher: TeacherId; n: number; rank: string; post: string; seed?: string }): string | null {
  const key = promotionKeyFor(n);
  const lines =
    key === 'jige' || key === 'kyokui' ? TEACHER_PROMOTIONS[teacher]?.[key] : JOSEI_PROMOTIONS[teacher]?.[isKouhi(post) ? 'kouhi' : key];
  if (!lines || lines.length === 0) return null;
  return pickVariant(lines, `promo:${teacher}:${n}:${seed}`).replace(/\{位\}/g, rankFullName(rank)).replace(/\{職\}/g, post);
}

// 吹き出しの中でふりがなを付ける言葉（長い語を先に取る）
const FURIGANA: readonly (readonly [string, string])[] = [
  ['内命婦', 'ないみょうぶ'], ['衵扇', 'あこめおうぎ'], ['上﨟', 'じょうろう'], ['唐衣', 'からぎぬ'], ['地摺', 'じずり'],
  ['禁色', 'きんじき'], ['小袿', 'こうちぎ'], ['内侍', 'ないし'], ['御前', 'ごぜん'], ['御簾', 'みす'], ['入内', 'じゅだい'],
  ['立后', 'りっこう'], ['更衣', 'こうい'], ['女御', 'にょうご'], ['中宮', 'ちゅうぐう'], ['詞書', 'ことばがき'], ['歌合', 'うたあわせ'], ['裳', 'も'],
];
const FURIGANA_RE = new RegExp(`(${FURIGANA.map(([w]) => w).join('|')})`);

/** 台詞を、ふりがなを付ける言葉とそのほかに分ける */
export function furiganaParts(line: string): { text: string; kana?: string }[] {
  return line
    .split(FURIGANA_RE)
    .filter(Boolean)
    .map((text) => {
      const hit = FURIGANA.find(([w]) => w === text);
      return hit ? { text, kana: hit[1] } : { text };
    });
}
