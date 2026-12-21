/**
 * 多義語モード「例文理解」の選択肢（純粋関数。DOM・fetch・DB に触れない）。
 *
 * 例文理解は、見出し語の意味を全部ボタンにして、例文ごとに1つ選ばせる。
 * 画面に出る文字が同じ意味が2つ以上あると、同じ文字のボタンが並び、片方だけが正解になっていた
 * （きこゆ・きこえさす 156-1「申し上げ」（本動詞）と 156-3「申し上げ」（補助動詞））。
 * 文字が同じ意味は1つのボタンにまとめ、まとめた意味のどれかが問われている意味なら正解にする（2026-12-22）。
 *
 * 画面（components/quiz/ExampleComprehensionContent.tsx）と採点・記録（App.tsx の handleExampleComprehensionCheck）が
 * 同じ関数を使う。例文の数・採点の分母・qid ごとの記録は変えない。
 */
import type { Word } from '../../types';
import { stripSenseBrackets } from '../../components/quiz/writingVerdict';

export type ComprehensionOption = {
  /** ボタンの鍵。まとめた意味のうち番号がいちばん小さい qid（並べ替えても変わらない） */
  key: string;
  /** 画面に出す文字 */
  label: string;
  /** このボタンにまとめた意味の qid（番号の小さい順。まとめていなければ1つ） */
  qids: string[];
};

/** ボタンに出す文字。画面と同じ形（外側の 〔 〕 を外す） */
export const comprehensionLabel = (m: Pick<Word, 'sense'>): string => stripSenseBrackets(m.sense) || 'データなし';

// qid は「語の番号-意味の番号」。番号の小さい順に並べる（数字でない部分は文字の順）
const byQid = (a: string, b: string): number => a.localeCompare(b, 'ja', { numeric: true });

/**
 * 例文理解のボタンの並び。渡された順（画面では混ぜた順）のまま、文字が同じ意味を1つにまとめる。
 * まとめたボタンは、最初に出てきた位置に置く。qid か sense の無い意味は出さない（今までと同じ）。
 */
export function comprehensionOptions(meanings: ReadonlyArray<Pick<Word, 'qid' | 'sense'>>): ComprehensionOption[] {
  const out: ComprehensionOption[] = [];
  const byLabel = new Map<string, ComprehensionOption>();
  for (const m of meanings) {
    if (!m || !m.qid || !m.sense) continue;
    const label = comprehensionLabel(m);
    const found = byLabel.get(label);
    if (found) {
      if (!found.qids.includes(m.qid)) found.qids.push(m.qid);
      continue;
    }
    const option: ComprehensionOption = { key: m.qid, label, qids: [m.qid] };
    byLabel.set(label, option);
    out.push(option);
  }
  for (const o of out) {
    o.qids.sort(byQid);
    o.key = o.qids[0];
  }
  return out;
}

/** その qid が入っているボタン */
export const optionOfQid = (
  options: ReadonlyArray<ComprehensionOption>,
  qid: string | undefined
): ComprehensionOption | undefined => (qid ? options.find((o) => o.qids.includes(qid)) : undefined);

/**
 * ボタンを選んだときに控える qid。
 * 問われている意味がそのボタンに入っていれば、その意味の qid（＝正解。選んだ qid と正解の qid が同じになる）。
 * 入っていなければボタンの鍵（まとめた意味のうち番号がいちばん小さい qid）。
 */
export const chosenQidFor = (option: ComprehensionOption, askedQid: string): string =>
  option.qids.includes(askedQid) ? askedQid : option.key;

/** 選んだ qid が、問われている意味と同じボタンか（＝正解か）。選んでいなければ不正解 */
export function isComprehensionCorrect(
  options: ReadonlyArray<ComprehensionOption>,
  askedQid: string,
  chosenQid: string | undefined
): boolean {
  if (!chosenQid) return false;
  if (chosenQid === askedQid) return true;
  return !!optionOfQid(options, chosenQid)?.qids.includes(askedQid);
}

/** 文字が同じでまとめたボタン（2つ以上の意味が入っているもの） */
export const mergedOptions = (options: ReadonlyArray<ComprehensionOption>): ComprehensionOption[] =>
  options.filter((o) => o.qids.length > 1);
