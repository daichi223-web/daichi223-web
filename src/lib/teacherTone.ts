import type { TeacherId, TeacherLines } from './teachers';
import { pickVariant } from './teachers';
import { TEACHER_LINES } from './teacherLines';
import type { LessonLines } from './teacherLessonLines';
import { TEACHER_LESSON_LINES } from './teacherLessonLinesData';
import { POLITE_HOME, POLITE_LESSON_LINES, POLITE_LINES, POLITE_PROMOTIONS, type ToneLines } from './teacherToneData';
import { toneLinesOf } from './teacherToneStore';
import { USUAL_STAGE } from './teacherBond';
import { QUIZ_SOON_DAYS } from './teacherGreetings';

/**
 * 段（teacherBond.ts の bondStage）に合わせた台詞を選ぶ純関数（設計 docs/teacher-tone-design.md）。
 * 段1〜3＝敬語、段4＝今までの台詞、段5〜7＝判定とホームの一言が親しい口調に替わる。
 * 先生ごとの台詞は使うときに読み込む（teacherToneStore.ts）。読み込めていないときと、stage を渡さない呼び出しは、今までの台詞のまま。
 */
const POLITE_MAX = 3;

function toneOf(teacher: TeacherId, stage: number | undefined): ToneLines | undefined {
  return stage === undefined || stage === USUAL_STAGE ? undefined : toneLinesOf(teacher)?.stages[String(stage)];
}

/** 敬語の段か（段の台詞が読み込めているときだけ） */
export function isPoliteStage(teacher: TeacherId, stage: number | undefined): boolean {
  return stage !== undefined && stage <= POLITE_MAX && toneOf(teacher, stage) !== undefined;
}

/** 単語クイズと、読解テストの単語の問題の台詞 */
export function wordLinesFor(teacher: TeacherId, stage?: number): TeacherLines {
  const usual = TEACHER_LINES[teacher] ?? TEACHER_LINES.sei;
  const tone = toneOf(teacher, stage);
  if (!tone) return usual;
  return { ...usual, ...(isPoliteStage(teacher, stage) ? POLITE_LINES : {}), correct: tone.correct, wrong: tone.wrong };
}

/** 文法の台詞（ドリル・「先生と学ぶ」） */
export function lessonLinesFor(teacher: TeacherId, stage?: number): Partial<LessonLines> | undefined {
  const usual = TEACHER_LESSON_LINES[teacher];
  const tone = toneOf(teacher, stage);
  if (!tone) return usual;
  const { drillCorrect, drillWrong } = tone;
  return {
    ...usual,
    ...(isPoliteStage(teacher, stage) ? POLITE_LESSON_LINES : {}),
    drillCorrect, drillWrong, right: drillCorrect, wrong: drillWrong,
  };
}

/** 表現のクイズ（慣用表現・複合表現・表現別文法）の単元か。意味を問うので、段の台詞は単語のほうを使う */
const isHyougenTopic = (topicId: string): boolean => /^(kanyou|fukugou|hyougen)-/.test(topicId);

/** 表現のクイズの判定の台詞（段の台詞があるときだけ）。それ以外は null＝文法の台詞 */
export function hyougenVerdict(i: { teacher: TeacherId; stage?: number; topicId: string; ok: boolean; answer: string; seed: string }): string | null {
  if (!isHyougenTopic(i.topicId)) return null;
  const tone = toneOf(i.teacher, i.stage);
  return tone ? pickVariant(i.ok ? tone.correct : tone.wrong, i.seed).replace('{正解}', () => i.answer) : null;
}

/** その段に上がったとき（段1は初めて会ったとき）に、ホームで1回だけ言う一言 */
export function stageUpLine(teacher: TeacherId, stage: number): string | null {
  return toneLinesOf(teacher)?.up[String(stage)] ?? null;
}

/** 敬語の段の昇進のお祝い（{位} はそのまま返す）。敬語の段でなければ null */
export function politePromotion(teacher: TeacherId, stage: number, seed: string): string | null {
  return isPoliteStage(teacher, stage) ? pickVariant(POLITE_PROMOTIONS, `promo:${teacher}:${seed}`) : null;
}

/** 敬語の段で、后妃になったときのお祝い。敬語の段でなければ null */
export function politeKouhiIntro(teacher: TeacherId, stage: number, post: string): string | null {
  return isPoliteStage(teacher, stage) ? `${post}になられました。お祝い申し上げます。` : null;
}

/**
 * ホームの一言。null なら今までの季節・行事のあいさつを使う。
 * 敬語の段は小テストの知らせも敬語で言う。段5〜7は、季節のあいさつと1回おきにする（小テストが近い日は今までの知らせ）。
 */
export function toneGreeting(i: { teacher: TeacherId; stage: number; quizDaysLeft: number | null; visit: number; avoid: string | null }): string | null {
  const tone = toneOf(i.teacher, i.stage);
  if (!tone) return null;
  const soon = i.quizDaysLeft != null && i.quizDaysLeft >= 0 && i.quizDaysLeft <= QUIZ_SOON_DAYS;
  const polite = isPoliteStage(i.teacher, i.stage);
  if (!polite && (soon || i.visit % 2 === 0)) return null;
  const pool = polite && soon ? (i.quizDaysLeft === 0 ? POLITE_HOME.quizToday : POLITE_HOME.quizSoon) : tone.home;
  const lines = pool.map((s) => s.replace(/\{日数\}/g, String(i.quizDaysLeft))).filter((s) => s !== i.avoid);
  return pickVariant(lines, `home:${i.teacher}:${i.visit}`) || null;
}
