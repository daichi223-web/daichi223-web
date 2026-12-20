// 意味の文（senseNorm）と現代語の罠（trap.modern）を、画面に出す文にする。（ ）の編集用の補足をそのまま見せない
// （2026-12-20 教員の要望「（）が出るのはどうして？」→ ユーザー指示「（）のあるものを全部見直して」）。
// データは変えない：記述の判定（writingJudge）と同じ意味の照合（senseEquivalence）は、元の（ ）付きの文を使う。

/** 規則どおりに直すと意味が変わるもの */
const SPECIAL: Record<string, string> = {
  '〜もしるく（そのとおりに）': '〜のとおりに',
  '（詠み・作り）申し上げる': '詠み申し上げる・作り申し上げる',
  '参ります（行くの謙譲・丁寧）': '参ります（謙譲・丁寧）',
};
/** 意味の一覧で、同じ言い方の意味を見分けるのに要る文法の名前。ほかの後ろの（ ）は編集用の補足なので出さない */
const GRAMMAR = new Set(['疑問', '反語', '願望', '禁止', '原因', '尊敬', '謙譲', '丁寧', '最高敬語', '本動詞', '補助動詞', '補助', '四段', '下二段']);

/** 後ろの（ ）の中身のうち、文法の名前だけ（無ければ空） */
export const grammarNote = (note: string): string => note.split(/[・/]/).filter((t) => GRAMMAR.has(t)).join('・');

/** 前の（ ）を文に溶かす：「（心が）」→「心が」 */
export const unwrapLead = (lead: string): string => (lead === '（詠み・作り）' ? '詠み' : lead.replace(/[（()）]/g, ''));

/** 意味の一覧・正解の文：「（心が）移る」→「心が移る」、「まったく（〜ない）」→「まったく〜ない」、「とても（程度）」→「とても」、「お仕えする（謙譲・本動詞）」はそのまま */
export function listSense(norm: string): string {
  if (SPECIAL[norm]) return SPECIAL[norm];
  const m = norm.match(/^((?:（[^（）]*）)?)(.*?)((?:（[^（）]*）)?)$/);
  if (!m || !m[2]) return norm;
  const note = m[3].slice(1, -1);
  const tail = /^[〜～]/.test(note) ? note : grammarNote(note) && `（${grammarNote(note)}）`;
  return unwrapLead(m[1]) + m[2] + tail;
}

/** 選択肢の文：listSense から文法の名前も外す。「お仕えする（謙譲・本動詞）」→「お仕えする」 */
export const optionSense = (norm: string): string => listSense(norm).replace(/（[^（）]*）$/, '');

/** 現代語の罠の言葉だけ：「驚く（びっくりする）」→「驚く」 */
export const trapWord = (modern: string): string => modern.replace(/[（(][^（()）]*[）)]/g, '').trim() || modern;
