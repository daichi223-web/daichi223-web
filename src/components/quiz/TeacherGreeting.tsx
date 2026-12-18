import { useEffect, useMemo, useState } from 'react';
import { ChatRow, CHAT_AVATAR_PX } from './ChatRow';
import { FaceAvatar } from '../noble/FaceAvatar';
import { TEACHERS, teacherImage } from '../../lib/teachers';
import { useChatTeacher } from '../../lib/chatTeacher';
import { usePortraitTone } from '../../lib/portraitTone';
import { pickGreeting } from '../../lib/teacherGreetings';
import { pickPromotion, rankFullName } from '../../lib/teacherPromotions';
import { KOUHI_INTRO_LABEL, furiganaParts, markKouhiSaid, pickKouhiIntro, pickPromotionJosei, type KouhiIntro } from '../../lib/teacherPromotionsJosei';
import { bondStage, markStageSaid, stageIsNew } from '../../lib/teacherBond';
import { politeKouhiIntro, politePromotion, stageUpLine, toneGreeting } from '../../lib/teacherTone';
import { useToneReady } from '../../lib/teacherToneStore';
import { daysUntil } from '../../lib/quizRange';

// 先生の季節・行事のあいさつ（1行の吹き出し）。中身は lib/teacherGreetings.ts の pickGreeting。
// 先生・絵の雰囲気は単語クイズの設定と同じものを使う。小テストの期日があれば「あと N 日」を優先する。
// 出すかどうかは呼ぶ側が TEACHER_VOICE_ENABLED で決める（台詞の口調と同じ切り替え）。
// 2026-11-13 ユーザー指示「ホームに戻るたびに変わるように」：画面に出るたびに選び直し、直前に出した一言は避ける。
// 同じ画面にいる間（描き直し）は同じ一言のまま。先生の絵をタップすると onAvatarClick（ホームでは先生を選ぶ欄を開く）。
// 2026-12-15 変更の案内をここで1回だけ言う作りを入れたが、同日、先生の指示「お知らせ機能はなくそう」で外した。

// 直前に出した一言（ページを開いている間だけ覚える）
let lastShown: string | null = null;
// 画面に出た回数（選び直しの種）
let shownCount = 0;

type Props = {
  /** 小テストの期日（quiz_ranges.due_date、YYYY-MM-DD）。無ければ null */
  quizDueDate?: string | null;
  className?: string;
  /** 先生の絵をタップしたとき（無ければ絵は押せない） */
  onAvatarClick?: () => void;
  /** 昇進した直後なら、新しい階位（季節のあいさつの代わりにお祝いを言う。lib/teacherPromotions.ts） */
  promotion?: { n: number; rank: string } | null;
  /** 宮仕えの道の人の、今名乗っている職（殿上の道なら null）。お祝いを女性版の台詞にする */
  joseiPost?: string | null;
  /** 后妃になってはじめてホームに来たときの場面（昇進のお祝いより先に言う） */
  kouhiIntro?: KouhiIntro | null;
};

export function TeacherGreeting({ quizDueDate = null, className = '', onAvatarClick, promotion = null, joseiPost = null, kouhiIntro = null }: Props) {
  const [teacher] = useChatTeacher();
  const [tone] = usePortraitTone();
  // 画面に出るたびに種を1つ進め、そのときの「直前の一言」を避ける対象として持つ（どちらも出たときに1回だけ決まる）
  const [visit] = useState(() => ++shownCount);
  const [avoid] = useState(() => lastShown);
  // 先生との親しさの段（口調。lib/teacherBond.ts）。段が上がったとき（段1は初めて会ったとき）の一言は1回だけ
  const stage = bondStage(teacher);
  // 段の台詞は先生ごとに読み込む。届くまでは吹き出しの場所だけ取っておく（今までの口調を一瞬見せない）
  const ready = useToneReady(teacher);
  const upLine = useMemo(() => (stageIsNew(teacher, stage) ? stageUpLine(teacher, stage) : null), [teacher, stage, ready]);
  // 同じ訪問の中（描き直し）では同じ一言。先生を変えたら同じ種で選び直す
  const promoLine = useMemo(
    () =>
      joseiPost && kouhiIntro
        ? politeKouhiIntro(teacher, stage, joseiPost) ?? pickKouhiIntro(teacher, kouhiIntro)
        : promotion
        ? politePromotion(teacher, stage, `visit${visit}`)?.replace(/\{位\}/g, rankFullName(promotion.rank)) ??
          (joseiPost
            ? pickPromotionJosei({ teacher, n: promotion.n, rank: promotion.rank, post: joseiPost, seed: `visit${visit}` })
            : pickPromotion({ teacher, n: promotion.n, rank: promotion.rank, seed: `visit${visit}` }))
        : null,
    [teacher, stage, promotion, joseiPost, kouhiIntro, visit, ready],
  );
  const greetingLine = useMemo(
    () =>
      toneGreeting({ teacher, stage, quizDaysLeft: daysUntil(quizDueDate), visit, avoid }) ??
      pickGreeting({ teacher, date: new Date(), quizDaysLeft: daysUntil(quizDueDate), seed: `visit${visit}`, avoid }),
    [teacher, stage, quizDueDate, visit, avoid, ready],
  );
  // 昇進のお祝い → 段が上がったときの一言 → ふだんのあいさつ の順（お祝いの台詞の無い先生はあいさつ）
  const line = promoLine ?? upLine ?? greetingLine;
  // 言えたときだけ控える（台詞の無い先生のときは、先生を替えたあとで言う）
  useEffect(() => {
    if (ready && promoLine && joseiPost && kouhiIntro) markKouhiSaid(joseiPost);
  }, [ready, promoLine, joseiPost, kouhiIntro]);
  useEffect(() => {
    if (promoLine || !ready) return;
    if (upLine) markStageSaid(teacher, stage);
    else lastShown = greetingLine;
  }, [promoLine, upLine, greetingLine, teacher, stage, ready]);
  if (!line) return null;

  const t = TEACHERS[teacher];
  const avatar = <FaceAvatar src={teacherImage(teacher, tone)} size={CHAT_AVATAR_PX} alt={t.name} className={onAvatarClick ? '' : 'mt-4'} />;
  return (
    <div className={className} data-testid="teacher-greeting">
      <ChatRow
        side="teacher"
        name={t.name}
        tone={promoLine ? 'core' : 'plain'}
        avatar={
          onAvatarClick ? (
            <button
              type="button"
              onClick={onAvatarClick}
              className="mt-4 shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rw-primary"
              aria-label={`${t.name}（先生を選ぶ）`}
              title="先生を選ぶ"
            >
              {avatar}
            </button>
          ) : (
            avatar
          )
        }
      >
        {ready && promoLine && (promotion || kouhiIntro) && (
          <span className="block text-[10px] font-black text-rw-accent mb-0.5">
            {[promotion && `昇進 ― ${rankFullName(promotion.rank)}`, joseiPost && kouhiIntro && KOUHI_INTRO_LABEL[kouhiIntro]].filter(Boolean).join('・')}
          </span>
        )}
        <span className={ready ? '' : 'invisible'}>
          {promoLine && joseiPost
            ? furiganaParts(promoLine).map((p, i) =>
                p.kana ? (
                  <ruby key={i}>
                    {p.text}
                    <rt className="text-[8px]">{p.kana}</rt>
                  </ruby>
                ) : (
                  p.text
                ),
              )
            : line}
        </span>
      </ChatRow>
    </div>
  );
}

export default TeacherGreeting;
