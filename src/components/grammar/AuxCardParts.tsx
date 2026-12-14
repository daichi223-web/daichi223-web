/**
 * 助動詞の意味のカードの部品（2026-12-14。文法道場 段階1 W3。見本 src/pages/BunpouMihon.tsx の SentenceCard から、
 * 札・注・内部の言い方を外して移したもの）。
 *   SentenceCard … 教材の1文（傍線部を目立たせる）と前後の1文（薄く）
 *   InfoRow      … 接続・活用の1文（ChatFeedback の外なので ChatRow で同じ見た目にする）
 * 「くわしく」（Kuwashiku）は 2026-12-15 K1 でやめ、意味の吹き出し（AuxMeaningGroups.tsx）にまとめた。
 */
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";
import { ChatRow, CHAT_AVATAR_PX } from "@/components/quiz/ChatRow";
import { FaceAvatar } from "@/components/noble/FaceAvatar";
import type { TeacherMeta } from "@/lib/teachers";

/** 教材の1文（傍線部を目立たせる）と、前後の1文（薄く）。上に教材の題名を小さく */
export function SentenceCard({ sentence }: { sentence: NonNullable<AuxCardQuestion["sentence"]> }) {
  const [a, b] = sentence.span;
  const s = sentence.text;
  return (
    <div className="bg-rw-paper border-2 border-rw-ink rounded-2xl p-4">
      <p className="text-[11px] font-bold text-rw-ink-soft mb-1 truncate">{sentence.title}</p>
      <div className="font-serif text-lg text-rw-ink leading-loose font-medium">
        {sentence.prev && <span className="text-rw-ink-soft font-normal text-base">{sentence.prev}</span>}
        <span>
          {s.slice(0, a)}
          <span
            className="font-black"
            style={{
              textDecoration: "underline",
              textDecorationThickness: 2,
              textUnderlineOffset: 5,
              background: "color-mix(in srgb, var(--rw-accent) 28%, transparent)",
              borderRadius: 2,
            }}
          >
            {s.slice(a, b)}
          </span>
          {s.slice(b)}
        </span>
        {sentence.next && <span className="text-rw-ink-soft font-normal text-base">{sentence.next}</span>}
      </div>
    </div>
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
