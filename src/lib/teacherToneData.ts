// 生成物。手で直さない。正本 = E:\A2A\_work\kobun-chat-feedback\tone\（lines*.py・txt/*.txt）→ python -X utf8 build_tone.py（AI 作成・教員未確認）
// 先生の口調の7段（設計 docs/teacher-tone-design.md）。段4は今ある台詞なので無い。決め方は teacherBond.ts。
// 先生ごとの台詞は public/teacher-tones/<id>.json（選んでいる先生の分だけ読み込む＝teacherToneStore.ts）
import type { TeacherLines } from './teachers';
import type { LessonLines } from './teacherLessonLines';

export type ToneLines = { correct: string[]; wrong: string[]; home: string[]; drillCorrect: string[]; drillWrong: string[] };
export type TeacherTone = {
  /** その段に上がったとき（段1は初めて会ったとき）に、ホームで1回だけ言う一言 */
  up: Record<string, string>;
  stages: Record<string, ToneLines>;
  /** 段4（今までの台詞）に混ぜる厳しめの文（2026-12-22）。段2〜3・5〜7の厳しめの文は stages に入っている */
  usual?: Pick<ToneLines, 'correct' | 'wrong' | 'drillCorrect' | 'drillWrong'>;
};

/** 敬語の段（1〜3）の、判定のほかの一言。どの先生も同じ */
export const POLITE_LINES: Omit<TeacherLines, 'correct' | 'wrong'> = {
  "trap": [
    "「{現代語}」ではなく、「{正解}」です。",
    "「{現代語}」は今の意味で、「{正解}」です。",
    "今は「{現代語}」、昔は「{正解}」です。",
    "「{現代語}」に見えますが、「{正解}」です。"
  ],
  "nearMiss": [
    "「{書いた意味}」もありますが、「{正解}」です。",
    "「{書いた意味}」も一義です。ここは「{正解}」。"
  ],
  "blank": [
    "答えは「{正解}」です。次はお書きください。",
    "「{正解}」です。一言でもかまいません。",
    "「{正解}」です。思いついたことからどうぞ。"
  ],
  "pending": [
    "正解は「{正解}」です。ご判断ください。",
    "「{正解}」と同じ意味でしたか。"
  ],
  "selfRight": [
    "承知しました。正解ですね。",
    "はい、正解といたします。"
  ],
  "selfWrong": [
    "承知しました。次の機会に。",
    "わかりました。覚えておきましょう。"
  ],
  "coreLead": [
    "もとの意味です。",
    "核はこちらです。"
  ],
  "exampleLead": [
    "例文をどうぞ。",
    "文ではこうです。"
  ],
  "trapLead": [
    "ご注意ください。"
  ]
};

export const POLITE_LESSON_LINES: Omit<LessonLines, 'drillCorrect' | 'drillWrong' | 'right' | 'wrong'> = {
  "start": [
    "{単元}を、少しずつご説明します。"
  ],
  "termsIntro": [
    "説明には{用語}などの言葉が出てきます。"
  ],
  "termsAsk": [
    "意味はおわかりですか。"
  ],
  "whichTerm": [
    "どの言葉ですか。"
  ],
  "moreTerms": [
    "ほかにもわからない言葉はありますか。"
  ],
  "termLead": [
    "{用語}は、"
  ],
  "partFirst": [
    "まずは{部分}からです。"
  ],
  "partChosen": [
    "では、{部分}をご説明します。"
  ],
  "partLast": [
    "最後は{部分}です。"
  ],
  "nextPart": [
    "次は{部分}です。"
  ],
  "nextAsk": [
    "どうなさいますか。"
  ],
  "otherAsk": [
    "どこになさいますか。"
  ],
  "knownReply": [
    "{部分}は、もうおわかりなのですね。"
  ],
  "quickLead": [
    "今のところを一問どうぞ。"
  ],
  "askLead": [
    "この節の問題です。確かめましょう。"
  ],
  "askMore": [
    "もう一問どうぞ。"
  ],
  "finalCheck": [
    "最後に、この単元の問題で確かめましょう。"
  ],
  "wrapLead": [
    "ここまでのまとめです。"
  ],
  "wrapPraise": [
    "ここまで、お疲れさまでした。"
  ],
  "finish": [
    "あとはドリルで仕上げましょう。"
  ]
};

export const POLITE_HOME: { quizToday: string[]; quizSoon: string[] } = {
  "quizToday": [
    "本日は小テストですね。落ち着いてどうぞ。",
    "本日の小テスト、応援しております。"
  ],
  "quizSoon": [
    "小テストまで、あと{日数}日です。",
    "あと{日数}日です。少しずつ進めましょう。"
  ]
};

export const POLITE_PROMOTIONS: string[] = [
  "{位}へのご昇進、おめでとうございます。",
  "{位}になられました。お祝い申し上げます。"
];
