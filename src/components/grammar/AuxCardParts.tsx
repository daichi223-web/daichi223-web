/**
 * 助動詞の意味のカードの部品（2026-12-14。文法道場 段階1 W3。見本 src/pages/BunpouMihon.tsx の SentenceCard から、
 * 札・注・内部の言い方を外して移したもの）。
 *   SentenceCard … 教材の1文（傍線部を目立たせる）と前後の1文（薄く）
 *   InfoRow      … 接続・活用の1文（ChatFeedback の外なので ChatRow で同じ見た目にする）
 * 「くわしく」（Kuwashiku）は 2026-12-15 K1 でやめ、意味の吹き出し（AuxMeaningGroups.tsx）にまとめた。
 */
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import type { Word } from "@/types";
import { ExampleBlock } from "@/components/quiz/ChoiceQuestion";
import { MarkedSentence } from "@/components/quiz/MarkedSentence";
import { ChatRow, CHAT_AVATAR_PX } from "@/components/quiz/ChatRow";
import { FaceAvatar } from "@/components/noble/FaceAvatar";
import type { TeacherMeta } from "@/lib/teachers";

/** 教材の1文（問われている語に単語クイズと同じ印）と、前後の1文（薄く）。上に教材の題名を小さく */
export function SentenceCard({ sentence, word }: { sentence: NonNullable<AuxCardQuestion["sentence"]>; word: Word }) {
  const [a, b] = sentence.span; // 始まりと終わり（MarkedSentence には始まりと長さで渡す）
  return (
    <ExampleBlock>
      <span className="block font-sans text-[11px] font-bold text-rw-ink-soft truncate">{sentence.title}</span>
      {sentence.prev && <span className="text-rw-ink-soft">{sentence.prev}</span>}
      <MarkedSentence text={sentence.text} word={word} spans={[[a, b - a]]} />
      {sentence.next && <span className="text-rw-ink-soft">{sentence.next}</span>}
    </ExampleBlock>
  );
}

/** 接続・活用の1文（先生の吹き出しの見た目） */
export function InfoRow({ text, teacher, teacherSrc }: { text: string; teacher: TeacherMeta; teacherSrc: string }) {
  return (
    <ChatRow
      side="teacher"
      name={teacher.name}
      avatar={<FaceAvatar src={teacherSrc} size={CHAT_AVATAR_PX} alt={teacher.name} className="mt-4" />}
    >
      <span className="whitespace-pre-wrap">{text}</span>
    </ChatRow>
  );
}
