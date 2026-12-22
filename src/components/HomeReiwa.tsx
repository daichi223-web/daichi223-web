import { useEffect, useRef, useState } from 'react';
import { getAccountStatus, type AccountStatus } from '@/lib/auth';
import { AUTH_REQUIRED } from '@/lib/authFlags';
import { Link, useNavigate } from 'react-router-dom';
import { getVocabEntries, type VocabEntry } from '@/lib/kobun/progress';
import { readStreak } from '@/lib/streak';
import { useFieldMastery } from '@/lib/fieldMastery';
import {
  STAGES,
  effectiveStage,
  nextStage,
  portraitForStage,
  rankFullName,
} from '@/lib/nobleData';
import { recordPromotion } from '@/lib/promotionHistory';
import { maybeSyncRankingProgress, maybeSyncShugyo, syncPastBonds } from '@/lib/ranking';
import { SHUGYO_GROUP_LABEL, SHUGYO_STEPS, shugyoProgress, useGyo, useShukke } from '@/lib/shugyo';
import { celebrationFrom } from '@/lib/teacherPromotions';
import { kouhiIntroOf, type KouhiIntro } from '@/lib/teacherPromotionsJosei';
import { usePortraitTone } from '@/lib/portraitTone';
import { useStageFace } from '@/lib/stageFace';
import { useSugata } from '@/lib/sugata';
import { quizRangeHeadline, type QuizRange } from '@/lib/quizRange';
import { TEACHER_VOICE_ENABLED } from '@/lib/teachers';
import { TeacherGreeting } from '@/components/quiz/TeacherGreeting';
import { HomeKyotoRow } from '@/components/ranking/HomeKyotoRow';
import { HomeHomework } from '@/components/HomeHomework';
import { isGuest } from '@/lib/guest';
import { setHomeAccountLink } from '@/lib/homeAccountLink';
import { PostName } from '@/components/noble/KanshokuPicker';

// Reiwa デザイン版ホーム画面。
// handoff/dir-reiwa.jsx の RwHome を本番ロジックと結線したもの。
//
// 構成 (上から):
//  1. ヘッダ: kobun. + 日付 + 単語帳件数 (🔥)
//  2. Today's Quest カード: 「今日の分」1ボタン（おかえり語→今日の復習→範囲から補充、で約10問）
//  3. 4 タイル: 単語（クイズ） / 単語一覧（/vocab） / 読解 / 文法道場
//     （その下に 苦手復習｜学び始め の小さいボタン2つ、みんなの都 の1行。学習履歴 / テーマの行は 2026-11-15 に外した。単語帳のショートカットは 2026-10-13 にユーザー指示で外した。
//      多義語タイルは 2026-11-06 に外した＝クイズ画面の「多義語モード」タブから行ける。苦手復習は同日にタイルから1行へ）
//  4. 気になってる単語: localStorage の単語帳から最新 5 件
//  （テーマピッカーへの誘導は 2026-11-15 に外した。右上の 🎨 から開ける）

type Props = {
  currentMode: 'word' | 'polysemy';
  // 範囲は localStorage 由来なので未設定は undefined（null ではない）
  wordRange: { from?: number | null; to?: number | null };
  polysemyRange: { from?: number | null; to?: number | null };
  weakWordsCount: number;
  dueWordsCount: number;
  dataError?: boolean;
  // 長い空白のあと: 空白日数と、先頭に置く「覚えていた語」の数（null なら通常）
  welcomeBack?: { gapDays: number; warmupCount: number } | null;
  // 今日の分の見込み: 復習（期限到来・上限つき）と補充（範囲からおまかせ）の語数
  todayPreview: { review: number; fresh: number };
  // 今日もう解き始めているか（残りの語数に「あと」を付ける。残り0なら「終わり」）
  todayStarted: boolean;
  // 教員が設定した小テスト範囲（無ければ null）
  quizRange?: QuizRange | null;
  onStartToday: () => void;
  onStartQuizRange?: (r: QuizRange) => void;
  onStartReview: () => void;
  onSwitchMode: (mode: 'word' | 'polysemy') => void;
  onOpenThemePicker: () => void;
  /** あいさつの先生の絵をタップしたとき（テーマ画面を先生の欄で開く） */
  onOpenTeacherPicker?: () => void;
  /** 宿題カードの「単語の残りを解く」。渡した qid だけで単語クイズを始める（戻り先はホーム）。title は宿題の名前 */
  onStartQidQuiz?: (qids: string[], title?: string) => void;
  /** 単語クイズの1回の問題数（宿題カードのボタンに「残りから N問」と出す） */
  wordBatchSize?: number;
};

function todayLabel(): string {
  const d = new Date();
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  return `${days[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
}

export default function HomeReiwa({
  currentMode,
  wordRange,
  polysemyRange,
  weakWordsCount,
  dueWordsCount,
  dataError = false,
  welcomeBack = null,
  todayPreview,
  todayStarted,
  quizRange = null,
  onStartToday,
  onStartQuizRange,
  onStartReview,
  onSwitchMode,
  onOpenThemePicker,
  onOpenTeacherPicker,
  onStartQidQuiz,
  wordBatchSize,
}: Props) {
  const [vocab, setVocab] = useState<VocabEntry[]>([]);
  const [streak, setStreak] = useState(0);
  const [account, setAccount] = useState<AccountStatus | null>(null);
  // 登録済みの人には、いちばん下の「まちがい・要望を送る」の左に「アカウント」を並べる（出すのは FeedbackLink）
  const showAccountLink = !!account && !account.isAnonymous && !isGuest();
  useEffect(() => {
    setHomeAccountLink(showAccountLink);
    return () => setHomeAccountLink(false);
  }, [showAccountLink]);
  const [portraitTone] = usePortraitTone();
  const [sugata] = useSugata();
  const faceOf = useStageFace();
  const { rankScore, totalAnswered, totalMastered, loading: masteryLoading } = useFieldMastery();

  useEffect(() => {
    setVocab(getVocabEntries());
    setStreak(readStreak().current);
    getAccountStatus().then(setAccount).catch(() => setAccount(null));
  }, []);

  // 装束ステータス (Today's Quest 内で表示する位階情報) を導出。
  const nobleStage = !masteryLoading ? effectiveStage(rankScore) : null;
  const nobleNext = nobleStage ? nextStage(rankScore, nobleStage.n) : null;
  const nobleFace = nobleStage ? faceOf(nobleStage) : null;
  const noblePortrait = nobleStage ? portraitForStage(nobleStage.n, portraitTone, sugata, nobleFace?.post) : null;
  const nobleProgress = nobleNext ? nobleNext.progress : 100;
  // 出家している（ランキングで出家した）なら、位階の代わりに修行の段を出す（2026-12-09 ユーザー指示「修行の段もホームに」）
  const shukke = useShukke();
  const gyo = useGyo(masteryLoading ? 0 : rankScore);
  const shugyo = shukke && nobleStage ? shugyoProgress(rankScore, gyo) : null;

  // 到達した階位を localStorage に記録 (昇進履歴用)。
  // 新しく上がっていたら、先生のあいさつを昇進のお祝いにする（2026-11-13 ユーザー指示「位階に応じて」）。
  // はじめての記録（第1階を含む＝この端末で初めて）では祝わない。何段か一気に上がったときは一番上の段で祝う
  const reachedTop = useRef(false);
  const [promotion, setPromotion] = useState<{ n: number; rank: string } | null>(null);
  useEffect(() => {
    if (!nobleStage) return;
    const c = celebrationFrom(recordPromotion(nobleStage.n));
    // 出家中は位階の昇進を祝わない（記録はする）
    if (c && !shukke) {
      setPromotion(c);
      reachedTop.current = c.n === 21;
    }
  }, [nobleStage?.n]);

  // 宮仕えの道で后妃になったら（位が上がって・自分で選んで）、その后妃では1度だけお祝いを言う。極位に上がった回は極位のお祝いを先にし、次に来たときに言う
  const joseiPost = sugata === 'miyazukae' && nobleFace ? nobleFace.post : null;
  const [kouhiNews, setKouhiNews] = useState<{ post: string; intro: KouhiIntro } | null>(null);
  useEffect(() => {
    if (!joseiPost || !nobleStage || shukke || reachedTop.current) return;
    const below = STAGES[nobleStage.n - 2];
    const intro = kouhiIntroOf(joseiPost, below ? faceOf(below).post : null);
    if (intro) setKouhiNews({ post: joseiPost, intro });
  }, [joseiPost, shukke]);

  // 位階の点数をランキングへ送る（登録した生徒は自動で参加。参加できない端末は12時間送らない。段が変わればすぐ・ほかは5分に1回まで。lib/ranking.ts）。見た目は変えない
  // 先生との親しさ（口調の段）に、これまでの学習の日数を入れる（端末ごとに1回）。次にあいさつを出すときから変わる
  useEffect(() => {
    void syncPastBonds();
  }, []);

  useEffect(() => {
    if (!masteryLoading) maybeSyncRankingProgress(rankScore);
    // 姿を替えたときは官職の名が変わるので、点数が同じでも送る
  }, [masteryLoading, rankScore, sugata]);
  // 出家している人は修行の進みも（教員の画面と、ほかの端末の続きに使う）
  useEffect(() => {
    if (shukke) void maybeSyncShugyo();
  }, [shukke, gyo]);

  const range = currentMode === 'word' ? wordRange : polysemyRange;
  const rangeLabel =
    range.from && range.to
      ? `${range.from}〜${range.to}`
      : range.from
      ? `${range.from}〜`
      : range.to
      ? `〜${range.to}`
      : '範囲未指定';
  // 今日の分の語数（おかえり語は別に足す）
  const todayTotal = todayPreview.review + todayPreview.fresh;
  const todayDone = todayStarted && todayTotal === 0 && !welcomeBack;
  // 小テスト範囲（期日を過ぎたものは出さない）
  const quizRangeLine = quizRange ? quizRangeHeadline(quizRange) : null;

  return (
    <div className="bg-rw-bg min-h-dvh -mx-3 md:-mx-6 -mt-16 md:mt-0 px-4 md:px-6 pt-4 md:pt-6 pb-8 text-rw-ink">
      {/* 最小ヘッダ: 日付のみ。位階情報は Today's Quest 内に集約 */}
      <div className="pt-12 md:pt-0 mb-3 flex items-baseline justify-between">
        <div className="text-2xl md:text-3xl font-black tracking-tight leading-none">kobun.</div>
        <div className="text-[10px] text-rw-ink-soft font-mono">{todayLabel()}</div>
      </div>
      {/* お試し（?guest=1 で開いた端末）の目印（lib/guest.ts）。上の右側は固定のボタンに隠れるので、題字の下に1行で出す。
          お試しは登録へつながない（2026-11-13 ユーザー指示「お試しサイトは登録にはつながないで」）ので、押せない目印だけ */}
      {isGuest() && (
        <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-rw-primary bg-rw-primary-soft px-3 py-1.5 text-[11px] font-bold text-rw-primary">
          <span className="font-black">お試し中</span>
          <span className="flex-1 text-rw-ink-soft">この端末でお試しできます</span>
        </div>
      )}

      {/* 小テスト範囲（教員が設定したときだけ最上段に出す） */}
      {quizRange && quizRangeLine && onStartQuizRange && (
        <button
          onClick={() => onStartQuizRange(quizRange)}
          className="w-full text-left mb-2.5 px-4 py-3 rounded-2xl border-2 border-rw-ink bg-rw-pop text-rw-ink hover:-translate-y-0.5 transition-transform"
        >
          <div className="flex items-center gap-3">
            <span className="text-xl">📌</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] font-black tracking-tight truncate">{quizRangeLine}</span>
              <span className="block text-[11px] font-bold opacity-80">
                {quizRange.from}〜{quizRange.to}
                {quizRange.note ? `・${quizRange.note}` : ''}
              </span>
            </span>
            <span className="text-xs font-black shrink-0">この範囲で ▶</span>
          </div>
        </button>
      )}
      {/* 宿題（教員が出した宿題と自分の進み具合。2026-12-21。出せないときは何も出さない） */}
      <HomeHomework onStartQidQuiz={onStartQidQuiz} batchSize={wordBatchSize} />
      {dataError && (
        <div className="mb-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900" role="alert">
          学習記録を取得できませんでした。通信状態を確認してから再読み込みしてください。
        </div>
      )}

      {/* 先生の季節・行事のあいさつ（2026-11-13。台詞の口調と同じ切り替え TEACHER_VOICE_ENABLED で出す。今は false＝出ない） */}
      {TEACHER_VOICE_ENABLED && (
        <TeacherGreeting quizDueDate={quizRange?.dueDate ?? null} promotion={promotion} joseiPost={joseiPost} kouhiIntro={kouhiNews && kouhiNews.post === joseiPost ? kouhiNews.intro : null} className="mb-3" onAvatarClick={onOpenTeacherPicker ?? onOpenThemePicker} />
      )}

      {/* Today's Quest — 左に装束 / 右にクイズ CTA の 2 カラム配置 */}
      <div className="relative mb-4">
      {/* 肖像＋位階名の上に重ねた学習履歴へのリンク。button の中に a は置けないので、
          兄弟要素として絶対配置で重ねる（位置は下の p-4＝16px と装束ストリップ幅 140px に合わせる）。
          それ以外の部分を押したときは従来どおり「今日の分」が始まる */}
      {nobleStage && noblePortrait && (
        <Link
          to="/stats"
          aria-label="学習履歴を見る"
          className="absolute z-10 rounded-xl cursor-pointer transition-colors hover:bg-white/10 active:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
          style={{ top: 12, left: 12, width: 148, height: 62 }}
        >
          <span className="sr-only">学習履歴を見る</span>
        </Link>
      )}
      <button
        onClick={onStartToday}
        className="w-full text-left p-4 bg-rw-primary text-rw-paper rounded-3xl relative overflow-hidden group hover:opacity-95 transition-opacity"
      >
        <div className="absolute -top-8 -right-8 w-32 h-32 rounded-full bg-rw-pop opacity-30 pointer-events-none" />
        <div className="absolute -bottom-5 right-5 w-20 h-20 rounded-full bg-rw-accent opacity-30 pointer-events-none" />
        <div className="relative grid grid-cols-[auto_1fr] gap-3 items-stretch">
          {/* LEFT: 装束ストリップ (肖像 + 位階 + 進捗 + KPI) */}
          {nobleStage && noblePortrait ? (
            <div className="flex flex-col gap-1.5" style={{ width: 140 }}>
              <div className="flex items-stretch gap-2">
                <div
                  className="shrink-0 relative overflow-hidden rounded-md"
                  style={{
                    width: 40,
                    height: 54,
                    background: '#f6efe0',
                    border: '1px solid rgba(255,255,255,0.3)',
                  }}
                >
                  {shugyo ? (
                    <span
                      className="absolute inset-0 flex items-center justify-center text-[22px] font-black"
                      style={{ color: '#5b4a35', fontFamily: '"Noto Serif JP", serif' }}
                      aria-label="修行中の僧"
                    >
                      僧
                    </span>
                  ) : (
                  <img
                    src={noblePortrait.thumb}
                    decoding="async"
                    alt={nobleFace?.portraitLabel ?? noblePortrait.label}
                    draggable={false}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      objectPosition: `${noblePortrait.focusX}% ${noblePortrait.focusY}%`,
                      pointerEvents: 'none',
                    }}
                  />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[9px] flex items-baseline gap-1">
                    <span className="opacity-90 font-bold tracking-wider">{shugyo ? '修行中' : nobleFace?.era}</span>
                    <span className="opacity-70 font-mono text-[8px]">{shugyo ? `${shugyo.step.n}/${SHUGYO_STEPS.length}` : `第${nobleStage.n}`}</span>
                  </div>
                  <div
                    className="text-[15px] font-black leading-none mt-0.5 truncate"
                    style={{ fontFamily: '"Noto Serif JP", serif' }}
                  >
                    {shugyo ? shugyo.step.name : rankFullName(nobleStage.rank)}
                  </div>
                  <div className="text-[9px] opacity-80 truncate mt-0.5">
                    {shugyo ? SHUGYO_GROUP_LABEL[shugyo.step.group] : <PostName stage={nobleStage} />}
                  </div>
                </div>
              </div>

              {/* 次の昇進（出家中は修行の次の段） */}
              {shugyo ? (
                shugyo.next ? (
                  <div>
                    <div className="flex items-center gap-1 text-[9px]">
                      <span className="opacity-70">次</span>
                      <span className="opacity-95 truncate flex-1 font-bold">{shugyo.next.name}</span>
                      <span className={`shrink-0 font-black${shugyo.gyoText ? '' : ' font-mono'}`}>{shugyo.gyoText ?? `${shugyo.pct}%`}</span>
                    </div>
                    <div className="h-0.5 mt-0.5 rounded-full bg-white/25">
                      <div className="h-full rounded-full transition-all" style={{ width: `${shugyo.pct}%`, background: 'var(--rw-pop)' }} />
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] font-black" style={{ color: 'var(--rw-pop)' }}>
                    🪷 修行の道をきわめた
                  </div>
                )
              ) : nobleNext ? (
                <div>
                  <div className="flex items-center gap-1 text-[9px]">
                    <span className="opacity-70">次</span>
                    <span className="opacity-95 truncate flex-1 font-bold">
                      {nobleNext.stage.milestone && <span>★</span>}
                      {rankFullName(nobleNext.stage.rank)}
                    </span>
                    <span className="font-mono font-black">{nobleProgress}%</span>
                  </div>
                  <div className="h-0.5 mt-0.5 rounded-full bg-white/25">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${nobleProgress}%`, background: 'var(--rw-pop)' }}
                    />
                  </div>
                </div>
              ) : (
                <div className="text-[10px] font-black" style={{ color: 'var(--rw-pop)' }}>
                  👑 極位達成
                </div>
              )}

              {/* 3 KPI 横並び */}
              <div className="flex justify-between text-[10px] leading-none pt-0.5">
                <span>
                  🔥<b className="text-[11px] ml-0.5">{streak}</b>
                </span>
                <span>
                  📚<b className="text-[11px] ml-0.5">{totalAnswered.toLocaleString()}</b>
                </span>
                <span>
                  👑<b className="text-[11px] ml-0.5">{totalMastered}</b>
                </span>
              </div>
            </div>
          ) : (
            <div style={{ width: 140 }} />
          )}

          {/* 区切り線 */}
          <div className="relative flex flex-col min-w-0">
            <div
              className="absolute left-0 top-2 bottom-2 w-px"
              style={{ background: 'rgba(255,255,255,0.25)', marginLeft: -6 }}
              aria-hidden
            />

            {/* RIGHT: クイズ CTA */}
            <div className="flex flex-col justify-between min-w-0 h-full">
              <div>
                <div className="text-[10px] opacity-90 font-bold tracking-wider uppercase">
                  Today's Quest
                </div>
                {welcomeBack ? (
                  <>
                    <div className="text-base md:text-lg font-black mt-1 leading-tight">
                      おかえり
                    </div>
                    <div className="text-[11px] opacity-90 font-bold leading-tight">
                      {welcomeBack.gapDays}日ぶり。まず覚えていた{welcomeBack.warmupCount}語から
                    </div>
                    <div className="flex items-baseline gap-1 mt-1.5">
                      <span className="text-3xl font-black">{welcomeBack.warmupCount + todayTotal}</span>
                      <span className="text-xs opacity-90">語・2〜3分</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-base md:text-lg font-black mt-1 leading-tight">
                      今日の分
                    </div>
                    <div className="text-[11px] opacity-90 font-bold leading-tight truncate">
                      {todayDone
                        ? '今日の分は終わり'
                        : todayPreview.fresh === 0 && !dataError
                        ? `${rangeLabel} は全部解いた・復習 ${todayPreview.review}語`
                        : todayPreview.review > 0
                        ? `復習 ${todayPreview.review}語 ＋ 新しく ${todayPreview.fresh}語`
                        : `${rangeLabel} から、未着手を優先`}
                    </div>
                    <div className="flex items-baseline gap-1 mt-1.5">
                      {todayStarted && <span className="text-xs opacity-90">あと</span>}
                      <span className="text-3xl font-black">{todayTotal}</span>
                      <span className="text-xs opacity-90">{todayStarted ? '語' : '語・2〜3分'}</span>
                    </div>
                  </>
                )}
              </div>
              <div className="mt-2 inline-block self-start bg-rw-paper text-rw-primary text-xs font-black px-3.5 py-1.5 rounded-full tracking-wide group-hover:translate-x-1 transition-transform">
                {welcomeBack ? 'おかえり ▶' : todayDone ? 'もう1セット ▶' : todayStarted ? 'つづき ▶' : '今日の分 ▶'}
              </div>
            </div>
          </div>
        </div>
      </button>
      </div>

      {/* 4 タイル */}
      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <Tile
          emoji="📚"
          label="単語"
          stat={currentMode === 'word' ? '選択中' : 'クイズ'}
          onClick={() => onSwitchMode('word')}
          iconBg="var(--rw-accent-soft)"
          fgColor="var(--rw-accent)"
          active={currentMode === 'word'}
        />
        {/* 多義語のタイルは 2026-11-06 に外した（クイズ画面の「多義語モード」タブから行ける）。
            右隣は単語の一覧（/vocab。旧ラベル「単語ホーム」）。
            2026-11-15 ユーザー指示「ホームから直で索引できるといい」「検索窓を出すことできる？単語一覧のところに」で、
            タイルの中に検索窓を入れた（入れて🔍で /vocab?q=… が絞り込んだ状態で開く。空なら一覧へ） */}
        <TileVocabSearch />

        <TileLink href="/read" emoji="📖" label="読解" stat="本文を読む" iconBg="var(--rw-pop)" fgColor="var(--rw-ink)" />
        <TileLink
          href="/read/grammar"
          emoji="⚔️"
          label="文法道場"
          stat="ドリル＋識別"
          iconBg="var(--rw-primary)"
          fgColor="var(--rw-paper)"
        />
      </div>

      {/* 苦手復習と学び始めは横に並べた小さいボタン（2026-12-15 ユーザー指示「横に並べて。ボタン小さくていい」）。
          苦手復習は苦手が無いときは押せない。学び始めは、どこから始めればいいかわからない生徒の入口（旧名 学び直し） */}
      <div className="grid grid-cols-2 gap-2.5 mb-2.5">
        <button
          type="button"
          onClick={() => weakWordsCount > 0 && onStartReview()}
          disabled={weakWordsCount === 0}
          className="flex items-center gap-2 min-h-[44px] bg-rw-paper border border-rw-rule rounded-xl px-3 py-2 hover:border-rw-ink-soft transition text-rw-ink text-left disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-rw-rule"
        >
          <span aria-hidden>🔁</span>
          <span className="flex-1 text-sm font-black tracking-tight whitespace-nowrap">苦手復習</span>
          <span className="text-[11px] font-bold text-rw-ink-soft whitespace-nowrap">
            {weakWordsCount > 0 ? `${weakWordsCount}語` : 'まだなし'}
          </span>
        </button>
        <Link
          to="/manabinaoshi"
          className="flex items-center gap-2 min-h-[44px] bg-rw-paper border border-rw-rule rounded-xl px-3 py-2 hover:border-rw-ink-soft transition no-underline text-rw-ink"
          style={{ textDecoration: 'none' }}
        >
          <span aria-hidden>🧭</span>
          <span className="flex-1 text-sm font-black tracking-tight whitespace-nowrap">学び始め</span>
          <span aria-hidden className="text-rw-ink-soft text-sm">→</span>
        </Link>
      </div>

      {/* みんなの平安京（2026-12-15 ユーザー指示。代みんなで造る京都の段階と自分の今週の数。順位は出さない。押すと /ranking） */}
      <HomeKyotoRow />

      {/* 学習履歴・テーマの行は 2026-11-15 に外した（ユーザー指示「ホーム画面に学習履歴とテーマはなくてもいい」）。
          学習履歴は上の肖像・位階名をタップ、テーマは右上の 🎨 から開ける */}

      {/* 記録の引き継ぎ（匿名なら登録を促す）。お試しの端末には出さない（登録へつながない）。
          登録済みの状態の行と、先生用の「教員管理画面」の行は 2026-11-15 にホームから外した（ユーザー指示「ホームにいらない」）。
          登録の状態はいちばん下の「アカウント」、管理画面は /teacher を直接開く */}
      {account && account.isAnonymous && !isGuest() && (
        <Link
          to="/account"
          className="block bg-rw-paper border border-rw-rule rounded-2xl px-4 py-2.5 mb-4 hover:border-rw-ink-soft transition no-underline text-rw-ink"
          style={{ textDecoration: 'none' }}
        >
          <div className="flex items-center gap-3">
            <span className="text-lg">📮</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] font-black tracking-tight">
                {AUTH_REQUIRED ? 'はじめに登録' : '記録を引き継ぐ'}
              </span>
              <span className="block text-[10.5px] text-rw-ink-soft font-semibold truncate">
                学校のメールで登録すると、別の端末・別のブラウザでも続きから
              </span>
            </span>
            <span className="text-rw-ink-soft text-sm">→</span>
          </div>
        </Link>
      )}

      {/* 気になってる単語 */}
      {vocab.length > 0 && (
        <div className="mb-4">
          <div className="text-xs font-bold text-rw-ink-soft mb-2">気になってる単語</div>
          <div className="flex gap-2 flex-wrap">
            {vocab.slice(0, 5).map((v) => (
              <Link
                key={`${v.baseForm}:${v.pos}`}
                to="/read/vocab"
                className="inline-block text-sm font-bold px-3 py-1.5 bg-rw-paper border-[1.5px] border-rw-ink rounded-full hover:bg-rw-primary-soft no-underline text-rw-ink"
                style={{ textDecoration: 'none' }}
              >
                {v.baseForm}
              </Link>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}

function Tile({
  emoji,
  label,
  stat,
  onClick,
  iconBg,
  fgColor,
  active,
  disabled,
}: {
  emoji: string;
  label: string;
  stat: string;
  onClick: () => void;
  iconBg: string;
  fgColor: string;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`text-left bg-rw-paper border rounded-2xl p-3.5 min-h-[96px] transition-all ${
        disabled
          ? 'border-rw-rule opacity-60 cursor-not-allowed'
          : active
          ? 'border-2 border-rw-ink shadow-md -translate-y-0.5'
          : 'border-rw-rule hover:border-rw-ink-soft'
      }`}
    >
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center text-xl"
        style={{ background: iconBg, color: fgColor }}
      >
        {emoji}
      </div>
      <div className="text-base font-black mt-2 tracking-tight text-rw-ink">{label}</div>
      <div className="text-[11px] font-bold mt-0.5" style={{ color: fgColor }}>
        {stat}
      </div>
    </button>
  );
}

/** 単語一覧のタイル（検索窓つき）。見た目は TileLink にそろえ、説明の行の代わりに検索窓を置く */
function TileVocabSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const go = () => {
    const key = q.trim();
    navigate(key ? `/vocab?q=${encodeURIComponent(key)}` : '/vocab');
  };
  return (
    <div className="text-left bg-rw-paper border border-rw-rule rounded-2xl p-3.5 min-h-[96px] hover:border-rw-ink-soft transition text-rw-ink">
      <Link to="/vocab" className="flex items-center gap-2 no-underline" style={{ textDecoration: 'none' }}>
        <span
          className="w-9 h-9 rounded-xl flex items-center justify-center text-xl shrink-0"
          style={{ background: 'var(--rw-accent)', color: 'var(--rw-paper)' }}
        >
          🗂️
        </span>
        <span className="text-base font-black tracking-tight text-rw-ink">単語一覧</span>
      </Link>
      <form
        role="search"
        className="mt-2 flex items-center rounded-lg border border-rw-rule bg-rw-bg focus-within:border-rw-ink"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="語・意味で引く"
          aria-label="単語一覧を検索"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-[13px] text-rw-ink outline-none"
        />
        <button type="submit" aria-label="検索" className="shrink-0 px-2 text-sm">
          🔍
        </button>
      </form>
    </div>
  );
}

function TileLink({
  href,
  emoji,
  label,
  stat,
  iconBg,
  fgColor,
}: {
  href: string;
  emoji: string;
  label: string;
  stat: string;
  iconBg: string;
  fgColor: string;
}) {
  return (
    <Link
      to={href}
      className="text-left bg-rw-paper border border-rw-rule rounded-2xl p-3.5 min-h-[96px] hover:border-rw-ink-soft transition no-underline text-rw-ink block"
      style={{ textDecoration: 'none' }}
    >
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center text-xl"
        style={{ background: iconBg, color: fgColor }}
      >
        {emoji}
      </div>
      <div className="text-base font-black mt-2 tracking-tight text-rw-ink">{label}</div>
      <div className="text-[11px] font-bold mt-0.5 text-rw-ink-soft">{stat}</div>
    </Link>
  );
}
