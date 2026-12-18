// 女性版（宮仕えの道）の官職の表を作る。
//   正本 = このリポジトリの隣の _work/kobun-josei-shusse/josei.json（教員の決定は teacher_decisions）
//   出力 = src/lib/kanshokuJoseiData.ts（手で直さない）
// 使い方: node scripts/build-kanshoku-josei.mjs --write ／ --check（食い違えば終了コード1）。正本の場所は環境変数 JOSEI_JSON でも渡せる
//
// 画面に出さないもの：読みが未照合の職の読み・確認用の読み（kana_sanko）・段に置いた理由のメモ（mark_note。研究メモの言い方）・
// 研究メモの出典・絵の Lv だけの注。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.env.JOSEI_JSON ?? resolve(ROOT, '../_work/kobun-josei-shusse/josei.json');
const OUT = resolve(ROOT, 'src/lib/kanshokuJoseiData.ts');
const d = JSON.parse(readFileSync(SRC, 'utf8'));

const PARTS = ['head', 'robe', 'train', 'item', 'belt'];
const fail = (m) => { throw new Error(`josei.json: ${m}`); };
const publicSource = (id) => /^https?:/.test((d.sources[id] ?? fail(`出典 ${id} が無い`)).url);
const usedSources = new Set();
const sourcesOf = (ids) => (ids ?? []).filter(publicSource).map((id) => (usedSources.add(id), id));
// 研究メモや決定の言い方が画面用の文に混ざっていないか
const clean = (t) => (/先生の決定|\.md|【/.test(t) ? fail(`画面に出せない言い方：${t}`) : t);

const posts = Object.fromEntries(
  Object.entries(d.posts).map(([name, p]) => {
    const shown = p.kana_shown === true && d.kana_display.shown_statuses.includes(p.kana_status) && !!p.kana;
    return [name, {
      kind: p.kind,
      tsukasa: p.tsukasa,
      ...(shown ? { kana: p.kana } : {}),
      ...(shown && p.kana_source_label ? { kanaSource: p.kana_source_label } : {}),
      text: clean(p.kaisetsu),
      sources: sourcesOf([...p.sources, ...p.kana_sources]).filter((x, i, a) => a.indexOf(x) === i),
      ai: p.ai,
      teacherChecked: p.teacher_checked,
    }];
  }),
);

const option = (p) => {
  if (!posts[p.name]) fail(`解説の無い職 ${p.name}`);
  return {
    name: p.name,
    ...(p.junni ? { junni: p.junni } : {}),
    marks: p.marks,
    ...(p.note ? { note: clean(p.note) } : {}),
  };
};
const stages = d.stages.map((s) => {
  if (!s.posts.some((p) => p.name === s.default_post)) fail(`${s.n}段の既定の職が候補に無い`);
  return {
    n: s.n,
    era: s.era,
    defaultPost: s.default_post,
    posts: s.posts.map(option),
    kouhi: s.kouhi.map(option),
    // 実例は、研究で確かめた人だけ
    examples: s.examples.filter((e) => e.status === '確定').map((e) => ({ who: e.who, post: e.post, text: clean(e.text) })),
    display: Object.fromEntries(PARTS.map((k) => [k, s.shozoku.display[k]])),
  };
});
if (stages.length !== 21) fail('21段でない');

const kouhiDisplay = Object.fromEntries(
  Object.entries(d.kouhi_shozoku.robe).map(([name, robe]) => [
    name,
    Object.fromEntries(PARTS.map((k) => [k, k === 'robe' ? robe.name : d.kouhi_shozoku.parts[k].name])),
  ]),
);
const partLevels = Object.fromEntries(PARTS.map((k) => [k, d.part_levels[k].map((x) => ({ name: x.name, full: x.full, mark: x.mark }))]));
// 絵の Lv だけの注は出さない。小袿の絵の注は、肖像がそろってから出す（needsArt）
const notes = d.notes
  .filter((n) => !/Lv/.test(n.text))
  .map((n) => ({ text: clean(n.text), ...(/^后妃を選んだときの絵/.test(n.text) ? { needsArt: true } : {}) }));
const eras = d.eras.recommended.map((e) => ({ name: e.name, from: e.from, to: e.to, text: clean(e.basis) }));

const j = (v) => JSON.stringify(v);
const rec = (o) => `{\n${Object.entries(o).map(([k, v]) => `  ${j(k)}: ${j(v)},`).join('\n')}\n}`;
const arr = (a) => `[\n${a.map((v) => `  ${j(v)},`).join('\n')}\n]`;
const sources = Object.fromEntries([...usedSources].sort().map((id) => [id, d.sources[id].label]));

const out = `// 生成物。手で直さない。作り直し: node scripts/build-kanshoku-josei.mjs --write（正本 = E:\\A2A\\_work\\kobun-josei-shusse\\josei.json）
// 女性版（宮仕えの道）の21段の職・后妃・読み・解説・装束の名。使い方は kanshokuJosei.ts。
// 解説の文と時代区分の呼び名は AI 作成・教員未確認（各職の ai・teacherChecked）。読みは表示してよいものだけ入れてある（無い職は読みを出さない）。

export type JoseiMark = '律令' | '実例' | '慣例' | 'ゲームの都合';
export type JoseiPart = 'head' | 'robe' | 'train' | 'item' | 'belt';
export type JoseiPost = {
  kind: '女官' | '后妃'; tsukasa: string;
  kana?: string;
  /** 読みの典拠（論文で確かめた読みだけ。「くわしく」に出す） */
  kanaSource?: string;
  text: string; sources: readonly string[]; ai: boolean; teacherChecked: boolean;
};
export type JoseiOption = { name: string; junni?: string; marks: readonly JoseiMark[]; note?: string };
export type JoseiStage = {
  n: number; era: string; defaultPost: string;
  posts: readonly JoseiOption[]; kouhi: readonly JoseiOption[];
  examples: readonly { who: string; post: string | null; text: string }[];
  display: Record<JoseiPart, string>;
};

export const JOSEI_POSTS: Readonly<Record<string, JoseiPost>> = ${rec(posts)};

export const JOSEI_STAGES: readonly JoseiStage[] = ${arr(stages)};

/** 后妃を選んだときの装束の名（段では変えない） */
export const JOSEI_KOUHI_DISPLAY: Readonly<Record<string, Record<JoseiPart, string>>> = ${rec(kouhiDisplay)};

export const JOSEI_PART_LABEL: Record<JoseiPart, string> = ${j(d.parts)};

/** 装束の段。mark：史＝史料にある／順＝物は史料にあるが上下の順は絵の都合／絵＝絵の都合 */
export const JOSEI_PART_LEVELS: Readonly<Record<JoseiPart, readonly { name: string; full: string; mark: '史' | '順' | '絵' }[]>> = ${rec(partLevels)};

export const JOSEI_ERAS: readonly { name: string; from: number; to: number; text: string }[] = ${arr(eras)};

/** 位階表の下に1か所だけ出す注。needsArt は肖像がそろってから出す */
export const JOSEI_NOTES: readonly { text: string; needsArt?: boolean }[] = ${arr(notes)};

export const JOSEI_SOURCES: Readonly<Record<string, string>> = ${rec(sources)};
`;

if (process.argv.includes('--write')) {
  writeFileSync(OUT, out, 'utf8');
  console.log(`書き出した: ${OUT}（${(out.length / 1024).toFixed(0)}K字・職${Object.keys(posts).length}・注${notes.length}）`);
} else {
  const same = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') === out;
  console.log(same ? '正本と一致' : '正本と食い違う。--write で作り直す');
  process.exit(same ? 0 : 1);
}
