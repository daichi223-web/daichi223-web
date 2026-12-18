// 宮仕えの道（女性版）の職の決まり。純関数だけ（サーバーの api/_rankingInput.ts も使うので、React と localStorage を入れない）。
// 表は kanshokuJoseiData.ts（生成物）。選んだ職の控えは kanshoku.ts、姿の設定は sugata.ts。
import { JOSEI_KOUHI_DISPLAY, JOSEI_POSTS, JOSEI_STAGES, type JoseiOption, type JoseiPart, type JoseiStage } from './kanshokuJoseiData.js';

/** 段ごとに選んだ職（{段: 名前}） */
export type ChosenMap = Partial<Record<number, string>>;

export function joseiStage(n: number): JoseiStage {
  return JOSEI_STAGES[Math.min(JOSEI_STAGES.length, Math.max(1, n)) - 1];
}

/** 第 n 階で選べる職。女官、后妃の順 */
export function joseiOptions(n: number): JoseiOption[] {
  const s = joseiStage(n);
  return [...s.posts, ...s.kouhi];
}
export function joseiPostNames(n: number): string[] {
  return joseiOptions(n).map((o) => o.name);
}

/** 宮仕えの道の職・后妃の名か（殿上の道の官職とは重ならない。kanshokuJosei.test.ts） */
export function isJoseiPost(name: unknown): name is string {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(JOSEI_POSTS, name);
}
export function isKouhi(name: string): boolean {
  return isJoseiPost(name) && JOSEI_POSTS[name].kind === '后妃';
}
export function isJoseiPostOfStage(n: number, name: string): boolean {
  return n >= 1 && n <= JOSEI_STAGES.length && joseiPostNames(n).includes(name);
}

/** 前の段の職から、次の段の既定を決める：后妃なら后妃のまま（選べなければその段の后妃の先頭）、女官ならその段の既定 */
function inherit(prev: string | null, s: JoseiStage): string {
  if (prev && isKouhi(prev) && s.kouhi.length > 0) {
    return s.kouhi.some((o) => o.name === prev) ? prev : s.kouhi[0].name;
  }
  return s.defaultPost;
}

/** 第 n 階で名乗る職。選んでいればそれ、いなければ既定（下の段で后妃を選んだ人には后妃） */
export function joseiPostAt(n: number, chosen: ChosenMap = {}): string {
  let cur: string | null = null;
  for (let k = 1; k <= joseiStage(n).n; k++) {
    const c = chosen[k];
    cur = c && isJoseiPostOfStage(k, c) ? c : inherit(cur, joseiStage(k));
  }
  return cur ?? joseiStage(n).defaultPost;
}

/** 第 n 階で、選ぶ前に出る職 */
export function joseiDefaultAt(n: number, chosen: ChosenMap = {}): string {
  return joseiPostAt(n, { ...chosen, [n]: undefined });
}

/** 装束の名。后妃なら后妃の装い */
export function joseiDisplay(n: number, post: string): Record<JoseiPart, string> {
  return JOSEI_KOUHI_DISPLAY[post] ?? joseiStage(n).display;
}

/** 位階表の列（司ごと） */
export const JOSEI_KEITO: readonly { id: string; name: string; note: string; posts: readonly string[] }[] = [
  { id: 'naishi', name: '内侍司', note: '掌侍・典侍・尚侍', posts: ['掌侍', '典侍', '尚侍'] },
  { id: 'kura', name: '蔵司', note: '掌蔵・典蔵・尚蔵', posts: ['掌蔵', '典蔵', '尚蔵'] },
  { id: 'kashiwade', name: '膳司・縫司', note: '食事・衣服', posts: ['掌膳', '典膳', '尚膳', '掌縫', '典縫', '尚縫'] },
  {
    id: 'hoka', name: 'ほかの八司', note: '書・薬・兵・闈・殿・掃・水・酒',
    posts: ['典書', '尚書', '典薬', '尚薬', '典兵', '尚兵', '典闈', '尚闈', '典殿', '尚殿', '典掃', '尚掃', '典水', '尚水', '典酒', '尚酒'],
  },
  { id: 'nyobo', name: 'そのほか', note: '女孺・采女・女蔵人・命婦', posts: ['女孺', '采女', '女蔵人', '命婦'] },
  { id: 'kouhi', name: '后妃', note: '選べば成れる', posts: ['更衣', '女御', '中宮'] },
];
export function joseiCell(n: number, keito: string): string[] {
  const order = JOSEI_KEITO.find((k) => k.id === keito)?.posts ?? [];
  const names = joseiPostNames(n);
  return order.filter((p) => names.includes(p));
}
