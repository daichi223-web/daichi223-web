import { WEEK_BONUS } from '@/lib/rankingRules';
import { useWeekBonus } from '@/lib/weekBonus';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { writeShukke } from '@/lib/shugyo';
import { STAGES, rankFullName } from '@/lib/nobleData';
import { readMyScore } from '@/lib/myStage';
import NicknameCheckSheet from '@/components/ranking/NicknameCheckSheet';
import { ShukkeButton } from '@/components/ranking/ShukkeButtons';
import BadgeChip from '@/components/ranking/BadgeChip';
import BadgeButton, { CloseMark, MyRecords } from '@/components/ranking/BadgeButton';
import { BADGE_HOW, BADGE_WORD, TIER_NAMES, nextText, type Badge, type BadgeKind } from '@/lib/rankingBadges';
import { ATO_WORDS, MAE_WORDS, maeHow, ownsAto, ownsMae } from '@/lib/rankingFutatsuna';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import {
  BAND_COLOR, BOARD_TOP, CHART_NEAR_ABOVE, CHART_NEAR_BELOW, CHART_TOP, STAGE_ABOVE, STAGE_BELOW, stageWindow, MAX_RIVALS, NICKNAME_MAX, RankingError, STAGE_LIST_TOP, chartLayout, checkNickname, fetchBoard,
  countOf, findOvertakes, readBoardCache, jimokuText, jstMonthDay, recordLabel, type Records, type BestWeek, neighborsOf, rankBoard, readRivals, syncRankingProgress, toggleRival, updateRanking,
  visibleRows, weeklyJimoku, writeRivals, classNumberLabel,
  type Board, type BoardKind, type LineRole, type RankMe, type RankPerson, type RankedRow,
} from '@/lib/ranking';

// 出家した人の画面（修行の道）は、出家した人と先生の見本だけが使うので、開いたときに読み込む
const ShugyoView = lazy(() => import('@/components/ranking/ShugyoView'));

/**
 * ランキング（/ranking。2026-12-09 ユーザー指示。設計 = docs/ranking-design.md）。
 * 同じ学校・同じ学年で、今週の正解数／累計の正解数／出世争い（位階）を比べる。出るのは名前・位・点数・正解数だけ。
 * 登録した生徒は全員が自動で参加し、ニックネームを入れるまでは「匿名 N」で出る（2026-12-09 ユーザー指示）。
 * 一覧は上位 BOARD_TOP 人（出世争いの名簿は STAGE_LIST_TOP 人）＋自分、自分の順位はタブの下にいつも出す。
 * 出世争いは国語便覧の「貴族の出世の例」の図のように、縦＝位（上が正一位）・横＝日付の階段の線で見せる。
 * 出家した人（visible=false）には、一覧の代わりに修行の道（components/ranking/ShugyoView.tsx）を出す。
 */

const SERIF = { fontFamily: '"Noto Serif JP", serif' };
const TABS: { id: BoardKind; label: string }[] = [
  { id: 'week', label: '今週' },
  { id: 'month', label: '今月' },
  { id: 'total', label: '累計' },
  { id: 'stage', label: '出世争い' },
];

const rankName = (n: number) => rankFullName(STAGES[n - 1]?.rank ?? '');

export default function RankingPage() {
  // 最後に読んだ板をすぐ出し、裏で読み直す（2026-12-09 ユーザー「ランキングの読み込みに時間がかかる」）
  const [board, setBoard] = useState<Board | null>(() => readBoardCache());
  const [refreshing, setRefreshing] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<BoardKind>('week');
  const [rivals, setRivals] = useState<string[]>(() => readRivals());
  const [note, setNote] = useState<string | null>(null);
  /** 先生：出家した生徒の画面（見本）を見ている */
  const [sample, setSample] = useState(false);

  const load = useCallback(async (grade?: number) => {
    setErr(null);
    setRefreshing(true);
    try {
      const b = await fetchBoard(grade);
      setBoard(b);
      // ホームの位階を修行の段に替えるかを端末に覚える（ほかの端末で進めた修行も合わせる）
      if (b.status === 'joined') writeShukke(!b.me.visible, b.me.shugyo);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // 進みの送信と板の読み込みを同時に始める（待ち合わせない）。進みを送れたら、自分の位を新しくするためにもう一度読む
    void (async () => {
      const [sent] = await Promise.all([syncRankingProgress(readMyScore()).catch(() => 'fail' as const), load()]);
      if (sent === 'sent') await load();
    })();
  }, [load]);

  const onRival = (pid: string) => {
    const r = toggleRival(rivals, pid);
    if (r.full) {
      setNote(`好敵手は${MAX_RIVALS}人までです。ほかの人の☆を外してから選んでください`);
      return;
    }
    setNote(null);
    setRivals(r.rivals);
    writeRivals(r.rivals);
  };

  const michi = board?.status === 'joined' ? !board.me.visible : board?.status === 'viewer' && sample;

  return (
    <div className="min-h-dvh bg-rw-bg pb-40">
      <div className="max-w-2xl mx-auto px-4 pt-4">
        <div className="flex items-center gap-3 mb-3">
          <Link to="/stats" className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border-2 border-rw-ink text-rw-ink font-black" aria-label="学習履歴へ戻る">
            ←
          </Link>
          <div>
            <p className="text-[10px] font-black tracking-widest text-rw-ink-soft">{!michi ? '同じ学校・同じ学年' : sample ? '出家した生徒の画面' : '出家して修行中'}</p>
            <h1 className="text-lg font-black text-rw-ink" style={SERIF}>{michi ? '修行の道' : 'みんなの頑張り'}</h1>
          </div>
        </div>

        {err && (
          <div className="rounded-xl border border-rw-rule bg-rw-paper px-3 py-3 mb-3">
            <p className="text-[13px] text-rw-ink">読み込めませんでした。時間をおいてもう一度開いてください。</p>
            <button type="button" onClick={() => void load()} className="mt-2 text-[12px] font-bold px-3 py-1 rounded-full border-2 border-rw-rule text-rw-ink-soft">
              もう一度
            </button>
          </div>
        )}
        {!board && !err && <p className="text-[13px] text-rw-ink-soft">読み込み中…</p>}
        {board && refreshing && !err && !michi && <p className="text-[11px] text-rw-ink-soft mb-2" role="status">新しい順位を読み込み中…（前に開いたときの順位を出しています）</p>}
        {board?.status === 'ineligible' && <Ineligible />}
        {board?.status === 'joined' && (
          <Joined board={board} tab={tab} setTab={setTab} rivals={rivals} onRival={onRival} note={note} reload={load} />
        )}
        {board?.status === 'viewer' && (
          <Viewer board={board} tab={tab} setTab={setTab} onGrade={(g) => void load(g)} sample={sample} setSample={setSample} />
        )}
      </div>
    </div>
  );
}

function Ineligible() {
  return (
    <div className="rounded-2xl border border-rw-rule bg-rw-paper px-4 py-4">
      <p className="text-[14px] font-black text-rw-ink" style={SERIF}>登録した生徒だけが参加できます</p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-rw-ink-soft">
        学校のメールで登録すると、同じ学年の人と正解数や位を比べられます（登録した生徒は全員が匿名で並び、ニックネームを入れると名前を出して参加できます）。お試しの端末では参加できません。
      </p>
      <Link to="/account" className="inline-block mt-3 text-[12px] font-bold px-3 py-1.5 rounded-full border-2" style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}>
        登録の画面へ
      </Link>
    </div>
  );
}

type JoinedBoard = Extract<Board, { status: 'joined' }>;

function Joined({ board, tab, setTab, rivals, onRival, note, reload }: {
  board: JoinedBoard;
  tab: BoardKind;
  setTab: (t: BoardKind) => void;
  rivals: string[];
  onRival: (pid: string) => void;
  note: string | null;
  reload: () => Promise<void>;
}) {
  const { me } = board;
  // 自分が「出ない」でも自分の画面には出す（サーバーが me を people に入れて返す）
  const people = useMemo(() => (board.people.some((p) => p.pid === me.pid) ? board.people : [...board.people, me]), [board.people, me]);
  // 出世争いは位が届いた人だけ（今週・累計は登録した生徒の全員）
  // 出世争いも全員（2026-12-09 ユーザー指示「出世争いも全員」）。位がまだ届いていない人は無位・0点で並ぶ
  const stagePeople = people;
  const rows = useMemo(() => rankBoard(tab === 'stage' ? stagePeople : people, tab), [people, stagePeople, tab]);
  const stageRows = useMemo(() => rankBoard(stagePeople, 'stage'), [stagePeople]);
  // 出世争いは自分の上20人・下10人だけ。その外は人数だけ（2026-12-09 ユーザー指示）
  const win = useMemo(() => stageWindow(stageRows, me.pid), [stageRows, me.pid]);
  const winPeople = useMemo(() => win.rows.map((r) => r.person), [win]);
  const myRow = rows.find((r) => r.person.pid === me.pid) ?? null;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLElement>(null);
  const openSettings = () => {
    setSettingsOpen(true);
    requestAnimationFrame(() => settingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  // 出家（本人が外れた）＝順位表の代わりに修行の道（2026-12-09 ユーザー指示「修行という位置づけに」）。
  // ニックネームの設定は並ぶときだけ要るので出さない。戻るのは修行の道の下のボタン
  if (!me.visible)
    return (
      <>
        <Suspense fallback={<p className="text-[13px] text-rw-ink-soft">読み込み中…</p>}>
          <ShugyoView score={Math.max(me.score, readMyScore())} reload={reload} />
        </Suspense>
        <GradeUpNote monk />
      </>
    );

  return (
    <MyRecords.Provider value={board.records ?? null}>
      {!me.named && me.nicknameReset && (
        <div className="mb-3 rounded-xl border-2 px-3 py-2.5 bg-rw-paper" style={{ borderColor: 'var(--rw-ng)' }} role="status">
          <p className="text-[12.5px] leading-relaxed text-rw-ink">
            <span className="font-bold">先生があなたのニックネームを外しました。</span>
            {!me.hiddenByTeacher && (
              <>
                いまは「<span className="font-bold">{me.nickname}</span>」で出ています。
              </>
            )}
            みんなが見て困らない、ほかの名前を入れ直せます。
          </p>
          <button type="button" onClick={openSettings} className="mt-1.5 text-[12px] font-bold px-3 py-1 rounded-full border-2" style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}>
            ニックネームを入れ直す
          </button>
        </div>
      )}
      {!me.named && !me.nicknameReset && !me.hiddenByTeacher && (
        <div className="mb-3 rounded-xl border border-rw-rule bg-rw-paper px-3 py-2.5">
          <p className="text-[12px] leading-relaxed text-rw-ink">
            登録した生徒は全員が匿名で並んでいます。いまのあなたは「<span className="font-bold">{me.nickname}</span>」です。ニックネームを入れると、名前を出して参加できます。
          </p>
          <button type="button" onClick={openSettings} className="mt-1.5 text-[12px] font-bold px-3 py-1 rounded-full border-2" style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}>
            名前を出して参加する
          </button>
        </div>
      )}
      {me.hiddenByTeacher && (
        <div className="mb-3 rounded-xl border border-rw-rule bg-rw-paper px-3 py-2 text-[11.5px] leading-relaxed text-rw-ink-soft">
          {me.nicknameReset && !me.named ? '先生が、あなたをほかの人の画面に出さないようにしています。' : '先生があなたのニックネームを表示しないようにしています。ほかの人の画面には出ていません。'}
        </div>
      )}

      <LastWeekResult board={board} openSettings={openSettings} />
      <ShukkeButton reload={reload} />
      <Tabs tab={tab} setTab={setTab} />

      {myRow && <MyRank row={myRow} kind={tab} count={rows.length} />}

      <p className="text-[11px] text-rw-ink-soft mb-2">
        {tab === 'week' && `今週（${jstMonthDay(Date.parse(board.weekStart))}（月）から）の正解数。もう一度の練習は数えません。`}
        {tab === 'month' && `${monthLabel(board.monthStart)}の正解数。もう一度の練習は数えません。`}
        {tab === 'total' && '始めてからの正解数。もう一度の練習は数えません。'}
        {tab === 'stage' && `位の高い順。同じ位は点数の順。あなたの上${STAGE_ABOVE}人と下${STAGE_BELOW}人を出します。${unsyncedNote(people)}`}
        <span className="ml-1">☆で好敵手を選べます（{MAX_RIVALS}人まで）。</span>
        {people.some((p) => p.badge) && <span>称号の札を押すと、もらい方が出ます。</span>}
      </p>
      <TensuNote />
      {note && <p className="text-[11.5px] font-bold mb-2" style={{ color: 'var(--rw-ng)' }}>{note}</p>}

      {tab === 'stage' && (
        <ShusseChart people={winPeople} stageRows={win.rows} me={me} rivals={rivals} />
      )}

      {tab === 'stage' && (
        <h2 className="mt-5 mb-1.5 text-[14px] font-black text-rw-ink" style={SERIF}>任官の名簿</h2>
      )}
      {tab === 'stage' ? (
        <StageWindowList win={win} mePid={me.pid} rivals={rivals} onRival={onRival} />
      ) : (
        <BoardList rows={rows} kind={tab} mePid={me.pid} rivals={rivals} onRival={onRival} top={BOARD_TOP} />
      )}

      {tab === 'stage' && <Jimoku people={winPeople} weekStart={board.weekStart} />}
      {(tab === 'week' || tab === 'month') && <RecordsSection records={board.records} kind={tab} best={board.best} />}

      {/* 名前が外された・入れ直したときは入力欄を作り直す（前に読んだ板の名前が欄に残らないように） */}
      <Settings key={`${me.named}|${!!me.nicknameReset}`} me={me} reload={reload} open={settingsOpen} setOpen={setSettingsOpen} sectionRef={settingsRef} />
      <GradeUpNote />
    </MyRecords.Provider>
  );
}

/** 点数のしくみ（2026-12-26 生徒の要望「点数はどういう仕組みで増えるのか」）。★の条件は lib/fieldMastery.ts の computeTier。条件を変えたらここも直す */
const HOSHI_NOTE: [string, string][] = [
  ['★1〜4', '正解を重ねる。4回以上解いて、7割以上正解すると★4'],
  ['★5', '別の日の復習でも正解する'],
  ['★6〜9', '記述や、多義語モードでも正解する'],
  ['★10〜12', '2週間ほどかけて何度も復習し、9割近く正解する'],
];
function TensuNote() {
  const bonus = useWeekBonus();
  return (
    <details className="mb-3 rounded-xl border border-rw-rule bg-rw-paper px-3 py-2 text-[12px] leading-relaxed text-rw-ink">
      <summary className="cursor-pointer font-bold">点数はどうすると増える？</summary>
      <p className="mt-2"><b>今週・今月・累計</b>は、単語・文法・教材の問題に正解した数です。</p>
      <p className="mt-2"><b>出世争い</b>の点数は、単語330語についた★の合計に、週のボーナスを足したものです。★は1語につき12までで、満点は3960点です。</p>
      <ul className="mt-1 space-y-0.5">
        {HOSHI_NOTE.map(([k, t]) => (
          <li key={k} className="flex gap-2"><span className="w-[58px] flex-shrink-0 font-bold">{k}</span><span>{t}</span></li>
        ))}
      </ul>
      <p className="mt-2">1日にたくさん解いた分も、1語につき★4まで増えます。★5から先は、別の日に復習すると増えます。一度ついた★は減りません。</p>
      <p className="mt-2"><b>週のボーナス</b>は、1週間（月曜から）の正解数で決まります。12月21日の週から数えています。もう一度の練習は数えません。</p>
      <table className="mt-1 text-center tabular-nums">
        <tbody>
          <tr><th className="pr-2 text-left font-bold">正解数</th>{WEEK_BONUS.map(([n]) => <td key={n} className="px-1.5">{n}</td>)}</tr>
          <tr><th className="pr-2 text-left font-bold">点数</th>{WEEK_BONUS.map(([n, p]) => <td key={n} className="px-1.5">+{p}</td>)}</tr>
        </tbody>
      </table>
      {bonus > 0 && <p className="mt-1">あなたのこれまでのボーナスは{bonus}点です。</p>}
    </details>
  );
}

/** 2026-12-09 ユーザー指示「学年が上がったらもう一度学年を登録」 */
function GradeUpNote({ monk }: { monk?: boolean }) {
  return (
    <p className="mt-3 px-1 text-[11px] leading-relaxed text-rw-ink-soft">
      学年が上がったら、<Link to="/account" className="font-bold underline">登録の画面</Link>で学年・組・番号を登録し直してください。{!monk && 'みんなの頑張りも新しい学年に移ります。'}
    </p>
  );
}

function Tabs({ tab, setTab }: { tab: BoardKind; setTab: (t: BoardKind) => void }) {
  return (
    <div className="flex gap-1.5 mb-3" role="tablist">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          onClick={() => setTab(t.id)}
          className="flex-1 px-2 py-2 rounded-xl border-2 text-[13px] font-black"
          style={{
            borderColor: tab === t.id ? 'var(--rw-primary)' : 'var(--rw-rule)',
            background: tab === t.id ? 'var(--rw-primary-soft)' : 'var(--rw-paper)',
            color: tab === t.id ? 'var(--rw-primary)' : 'var(--rw-ink)',
            ...SERIF,
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

type ViewerBoard = Extract<Board, { status: 'viewer' }>;

/** 先生が見る（2026-12-09 ユーザー決定「先生は見るだけで入れる」）。自分の学校の学年を選ぶ。先生は並ばない */
function Viewer({ board, tab, setTab, onGrade, sample, setSample }: {
  board: ViewerBoard;
  tab: BoardKind;
  setTab: (t: BoardKind) => void;
  onGrade: (grade: number) => void;
  sample: boolean;
  setSample: (v: boolean) => void;
}) {
  const people = board.people;
  const stagePeople = people;
  const rows = useMemo(() => rankBoard(tab === 'stage' ? stagePeople : people, tab), [people, stagePeople, tab]);
  const stageRows = useMemo(() => rankBoard(stagePeople, 'stage'), [stagePeople]);
  const grades = board.grades.includes(board.grade) ? board.grades : [...board.grades, board.grade].sort((a, b) => a - b);
  // 先生は出家できないので、出家した生徒の画面（修行の道）を切り替えて見る（2026-12-17 ユーザー指示「教員は出家の画面と切り替えられるようにして」）
  const modeSwitch = (
    <div className="mb-3 flex rounded-xl border border-rw-rule bg-rw-paper overflow-hidden" role="group" aria-label="見る画面">
      {[false, true].map((v) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={sample === v}
          onClick={() => setSample(v)}
          className="flex-1 min-h-[44px] text-[13px] font-black"
          style={sample === v ? { background: 'var(--rw-primary)', color: '#fff' } : undefined}
        >
          {v ? '出家した生徒の画面' : 'みんなの頑張り'}
        </button>
      ))}
    </div>
  );
  if (sample)
    return (
      <>
        {modeSwitch}
        <Suspense fallback={<p className="text-[13px] text-rw-ink-soft">読み込み中…</p>}>
          <ShugyoView score={readMyScore()} />
        </Suspense>
      </>
    );
  return (
    <>
      {modeSwitch}
      <div className="mb-3 rounded-xl border border-rw-rule bg-rw-paper px-3 py-2.5">
        <p className="text-[12px] leading-relaxed text-rw-ink">
          先生は見るだけで、みんなの頑張りには並びません。生徒の画面と同じものを、学年を選んで見られます（{board.school}）。
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {grades.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onGrade(g)}
              aria-pressed={g === board.grade}
              className="px-3 py-1 rounded-full border-2 text-[12px] font-black"
              style={{
                borderColor: g === board.grade ? 'var(--rw-primary)' : 'var(--rw-rule)',
                background: g === board.grade ? 'var(--rw-primary-soft)' : 'var(--rw-paper)',
                color: g === board.grade ? 'var(--rw-primary)' : 'var(--rw-ink)',
              }}
            >
              {g}年
            </button>
          ))}
        </div>
        {people.length > 0 && (
          <p className="mt-1.5 text-[10.5px] text-rw-ink-soft">
            {people.some((p) => classNumberLabel(p))
              ? '名前の横の組・番号は、先生の画面だけに出ています（生徒の画面には出ません）。'
              : '組・番号は、教員管理画面にログインすると30日間出ます。消えたら、教員管理画面でログアウトしてから、もう一度ログインしてください。'}
          </p>
        )}
      </div>

      <Tabs tab={tab} setTab={setTab} />

      <p className="text-[11px] text-rw-ink-soft mb-2">
        {tab === 'week' && `今週（${jstMonthDay(Date.parse(board.weekStart))}（月）から）の正解数。もう一度の練習は数えません。`}
        {tab === 'month' && `${monthLabel(board.monthStart)}の正解数。もう一度の練習は数えません。`}
        {tab === 'total' && '始めてからの正解数。もう一度の練習は数えません。'}
        {tab === 'stage' && `位の高い順。同じ位は点数の順。${unsyncedNote(people)}`}
        {tab !== 'stage' && <span className="ml-1">{people.length}人</span>}
      </p>

      {tab === 'stage' && stagePeople.length > 0 && <ShusseChart people={stagePeople} stageRows={stageRows} me={null} rivals={[]} />}
      {tab === 'stage' && <h2 className="mt-5 mb-1.5 text-[14px] font-black text-rw-ink" style={SERIF}>任官の名簿</h2>}
      <BoardList rows={rows} kind={tab} mePid="" rivals={[]} top={tab === 'stage' ? STAGE_LIST_TOP : BOARD_TOP} />
      {tab === 'stage' && <Jimoku people={stagePeople} weekStart={board.weekStart} />}
      {(tab === 'week' || tab === 'month') && <RecordsSection records={board.records} kind={tab} best={board.best} />}
    </>
  );
}

/** 位がまだ届いていない人の案内（いなければ空） */
function unsyncedNote(people: readonly { unsynced?: boolean }[]): string {
  const n = people.filter((p) => p.unsynced).length;
  return n > 0
    ? `「（推定）」の${n}人は、アプリの新しい版をまだ開いていないので、学習の記録から位を推定しています（記述・多義語の分は入らず、低めに出ることがあります）。開くと本当の位になります。`
    : '';
}

/** 今月の見出し（"12月"）。古い API で monthStart が無ければ「今月」 */
function monthLabel(monthStart: string | undefined): string {
  if (!monthStart) return '今月';
  const d = new Date(Date.parse(monthStart) + 9 * 3600e3);
  return `今月（${d.getUTCMonth() + 1}月1日から）`;
}

/** 週間・月間の上位10人の記録（2026-12-09 ユーザー指示「週間、月間単語上位10名は記録として残しておく」） */
function RecordsSection({ records, kind, best }: { records?: Records; kind: 'week' | 'month'; best?: BestWeek | null }) {
  const list = records?.[kind] ?? [];
  const what = kind === 'week' ? '週' : '月';
  return (
    <section className="mt-6" aria-label={`${what}間の記録`}>
      <h2 className="mb-1.5 text-[14px] font-black text-rw-ink" style={SERIF}>
        これまでの記録（{what}間の上位10人）
      </h2>
      {kind === 'week' && best && (
        <p className="mb-2 rounded-xl border border-rw-rule bg-rw-paper px-3 py-2 text-[12px] text-rw-ink" style={best.mine ? { background: 'var(--rw-primary-soft)' } : undefined}>
          <span className="font-black" style={SERIF}>1週間の最高記録</span>
          <span className="ml-2 font-black tabular-nums">{best.correct}</span>
          <span className="text-[10px] ml-0.5 font-bold text-rw-ink-soft">問</span>
          <span className="ml-2 font-bold">{best.name}</span>
          <span className="ml-1.5 text-[11px] text-rw-ink-soft">{recordLabel('week', best.start)}</span>
        </p>
      )}
      {list.length === 0 ? (
        <p className="text-[11.5px] text-rw-ink-soft">{what}が終わると、その{what}の上位10人がここに記録として残ります。</p>
      ) : (
        <div className="space-y-2">
          {list.map((p, i) => (
            <details key={p.start} open={i === 0} className="rounded-2xl border border-rw-rule bg-rw-paper overflow-hidden">
              <summary className="px-3 py-2 text-[12.5px] font-bold text-rw-ink cursor-pointer">
                {recordLabel(kind, p.start)}
                {p.close && <CloseMark close={p.close} />}
              </summary>
              {p.rows.length === 0 ? (
                <p className="px-3 pb-2 text-[11.5px] text-rw-ink-soft">この{what}は、正解した人がいませんでした。</p>
              ) : (
                <ol className="border-t border-rw-rule">
                  {p.rows.map((r, j) => (
                    <li
                      key={j}
                      className="flex items-center gap-2 px-3 py-1.5 border-t border-rw-rule first:border-t-0 text-[12.5px]"
                      style={r.mine ? { background: 'var(--rw-primary-soft)' } : undefined}
                    >
                      <span className="w-6 text-right font-black text-rw-ink" style={SERIF}>{r.place}</span>
                      <span className="flex-1 font-bold text-rw-ink truncate">
                        {r.name}
                        {r.mine && <span className="ml-1 text-[10px] font-black" style={{ color: 'var(--rw-primary)' }}>自分</span>}
                      </span>
                      <span className="font-black text-rw-ink">
                        {r.correct}
                        <span className="text-[10px] ml-0.5 font-bold text-rw-ink-soft">問</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

/** 出世争いの名簿：自分の上20人・自分・下10人。その外は人数だけ */
function StageWindowList({ win, mePid, rivals, onRival }: {
  win: { rows: RankedRow[]; hiddenAbove: number; hiddenBelow: number };
  mePid: string;
  rivals: string[];
  onRival: (pid: string) => void;
}) {
  if (win.rows.length === 0) return <p className="text-[12px] text-rw-ink-soft">まだ誰もいません。</p>;
  const more = (n: number, where: string) => (
    <li className="px-3 py-2 text-center text-[12px] font-bold text-rw-ink-soft border-t border-rw-rule first:border-t-0 bg-rw-bg">
      {where}に {n}人
    </li>
  );
  return (
    <ol className="rounded-2xl border border-rw-rule bg-rw-paper overflow-hidden">
      {win.hiddenAbove > 0 && more(win.hiddenAbove, 'さらに上')}
      {win.rows.map((r) => (
        <Row key={r.person.pid} r={r} kind="stage" mine={r.person.pid === mePid} rival={rivals.includes(r.person.pid)} onRival={onRival} />
      ))}
      {win.hiddenBelow > 0 && more(win.hiddenBelow, 'さらに下')}
    </ol>
  );
}

/** 自分の順位（どのタブでもいちばん上に出す） */
function MyRank({ row, kind, count }: { row: RankedRow; kind: BoardKind; count: number }) {
  const p = row.person;
  const value = kind === 'stage' ? `${rankName(p.stageN)}・${p.score}点` : `${countOf(p, kind)}問`;
  return (
    <div className="mb-3 rounded-2xl border-2 px-4 py-3 flex items-center gap-3" style={{ borderColor: 'var(--rw-primary)', background: 'var(--rw-primary-soft)' }}>
      <div className="shrink-0 text-center">
        <p className="text-[10px] font-black tracking-widest text-rw-ink-soft">あなたの順位</p>
        <p className="text-[26px] leading-none font-black tabular-nums" style={{ color: 'var(--rw-primary)', ...SERIF }}>
          {row.rank}
          <span className="text-[13px] ml-0.5">位</span>
        </p>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] text-rw-ink-soft">{count}人中</p>
        <p className="truncate text-[14px] font-black text-rw-ink" style={SERIF}>{value}</p>
        <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-rw-ink-soft">
          <span className="min-w-0 truncate">{p.nickname}</span>
          {p.badge && <BadgeButton badge={p.badge} name={p.nickname} mine />}
          {p.futatsuna && <span style={SERIF}>{p.futatsuna}</span>}
        </div>
      </div>
    </div>
  );
}

function BoardList({ rows, kind, mePid, rivals, onRival, top: topN }: {
  rows: RankedRow[];
  kind: BoardKind;
  mePid: string;
  rivals: string[];
  /** 無ければ☆を出さない（先生の画面） */
  onRival?: (pid: string) => void;
  top: number;
}) {
  const { top, me } = visibleRows(rows, mePid, topN);
  if (rows.length === 0) return <p className="text-[12px] text-rw-ink-soft">まだ誰もいません。</p>;
  return (
    <ol className="rounded-2xl border border-rw-rule bg-rw-paper overflow-hidden">
      {top.map((r) => (
        <Row key={r.person.pid} r={r} kind={kind} mine={r.person.pid === mePid} rival={rivals.includes(r.person.pid)} onRival={onRival} />
      ))}
      {me && (
        <>
          <li className="px-3 py-0.5 text-center text-[12px] text-rw-ink-soft border-t border-rw-rule" aria-hidden>⋮</li>
          <Row r={me} kind={kind} mine rival={false} onRival={onRival} />
        </>
      )}
    </ol>
  );
}

function Row({ r, kind, mine, rival, onRival }: { r: RankedRow; kind: BoardKind; mine: boolean; rival: boolean; onRival?: (pid: string) => void }) {
  const p = r.person;
  return (
    <li
      className="flex items-center gap-2 px-3 py-2 border-t border-rw-rule first:border-t-0"
      style={mine ? { background: 'var(--rw-primary-soft)' } : undefined}
    >
      <span className="w-7 shrink-0 text-right text-[13px] font-black text-rw-ink tabular-nums" style={SERIF}>{r.rank}</span>
      <span className="flex-1 min-w-0">
        <span className="flex flex-wrap items-center gap-x-1.5 text-[13.5px] font-bold text-rw-ink">
          <span className="min-w-0 truncate">{p.nickname}</span>
          {p.badge && <BadgeButton badge={p.badge} name={p.nickname} mine={mine} />}
          {classNumberLabel(p) && <span className="text-[11px] font-bold text-rw-ink-soft tabular-nums">{classNumberLabel(p)}</span>}
          {mine && <span className="text-[9.5px] font-black px-1.5 py-px rounded-full" style={{ background: 'var(--rw-primary)', color: '#fff' }}>自分</span>}
        </span>
        {kind !== 'stage' && p.futatsuna && <span className="block truncate text-[10.5px] text-rw-ink-soft" style={SERIF}>{p.futatsuna}</span>}
        {kind === 'stage' && (
          <span className="block truncate text-[11px] text-rw-ink-soft">
            <span className="font-bold text-rw-ink" style={SERIF}>{rankName(p.stageN)}</span>
            <span className="mx-1">・</span>
            {p.post}
            {p.unsynced && <span className="ml-1 text-[10px]">（推定）</span>}
          </span>
        )}
      </span>
      <span className="shrink-0 text-right tabular-nums">
        {kind === 'stage' ? (
          <span className="text-[12px] font-bold text-rw-ink-soft">{p.score}<span className="text-[10px] ml-0.5">点</span></span>
        ) : (
          <span className="text-[14px] font-black text-rw-ink">{countOf(p, kind)}<span className="text-[10px] ml-0.5 font-bold text-rw-ink-soft">問</span></span>
        )}
      </span>
      {!onRival ? null : mine ? (
        <span className="w-7 shrink-0" />
      ) : (
        <button
          type="button"
          onClick={() => onRival(p.pid)}
          aria-pressed={rival}
          aria-label={rival ? `${p.nickname} を好敵手から外す` : `${p.nickname} を好敵手にする`}
          className="w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-full text-[16px] leading-none"
          style={{ color: rival ? '#b58800' : 'var(--rw-ink-soft)', opacity: rival ? 1 : 0.55 }}
        >
          {rival ? '★' : '☆'}
        </button>
      )}
    </li>
  );
}

const ROLE_STYLE: Record<LineRole, { color: string; width: number; dash?: string; label: string }> = {
  me: { color: 'var(--rw-primary)', width: 3.5, label: '自分' },
  above: { color: '#2e4d6b', width: 1.8, label: 'すぐ上' },
  below: { color: '#2e5c3a', width: 1.8, label: 'すぐ下' },
  rival: { color: '#8a5a00', width: 1.8, dash: '5 3', label: '好敵手' },
  top: { color: '#7b8494', width: 1.1, label: '近くの人' },
};

const BAND_TINT = 0.16;
const LABEL_W = 58;

/** me が null＝先生の画面（自分・すぐ上・すぐ下の線は無く、上位の人の線だけ） */
function ShusseChart({ people, stageRows, me, rivals }: { people: RankPerson[]; stageRows: RankedRow[]; me: RankMe | null; rivals: string[] }) {
  const nowMs = useMemo(() => Date.now(), []);
  const input = useMemo(() => {
    const list: { person: RankPerson; role: LineRole }[] = [];
    const seen = new Set<string>();
    const add = (p: RankPerson | null | undefined, role: LineRole) => {
      if (!p || seen.has(p.pid)) return;
      seen.add(p.pid);
      list.push({ person: p, role });
    };
    if (me) {
      const { above, below } = neighborsOf(stageRows, me.pid);
      add(me, 'me');
      add(above, 'above');
      add(below, 'below');
    }
    for (const pid of rivals) add(people.find((p) => p.pid === pid), 'rival');
    if (me) {
      // 自分の近くの人（細く薄い線。窓の中で、すぐ上 CHART_NEAR_ABOVE 人・すぐ下 CHART_NEAR_BELOW 人）
      const i = stageRows.findIndex((r) => r.person.pid === me.pid);
      for (const r of stageRows.slice(Math.max(0, i - CHART_NEAR_ABOVE), i)) add(r.person, 'top');
      for (const r of stageRows.slice(i + 1, i + 1 + CHART_NEAR_BELOW)) add(r.person, 'top');
    } else {
      // 先生の画面：上位の人（線が読める数として CHART_TOP 人）
      for (const r of stageRows.slice(0, CHART_TOP)) add(r.person, 'top');
    }
    return list;
  }, [stageRows, me, rivals, people]);
  // タップで選んだ人（線か名前）。選んだ人の線の角には官職をすべて出し、図の下に今の位・官職を出す。もう一度タップで自分に戻る
  const [focus, setFocus] = useState<string | null>(null);
  const focusPid = focus && input.some((i) => i.person.pid === focus) ? focus : null;
  const toggleFocus = (pid: string) => setFocus((f) => (f === pid || pid === me?.pid ? null : pid));
  const focusPerson = focusPid ? input.find((i) => i.person.pid === focusPid)?.person ?? null : null;
  const L = useMemo(() => chartLayout(input, { nowMs, focusPid: focusPid ?? me?.pid ?? null }), [input, nowMs, focusPid, me?.pid]);
  const overtakes = useMemo(() => findOvertakes(input.map((i) => i.person), nowMs).slice(0, 3), [input, nowMs]);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [L.width]);

  // 上位の薄い線を先に、自分を後に、選んだ人を最後に描いていちばん上に
  const layer = (l: { role: LineRole; pid: string }) => (l.pid === focusPid ? 3 : l.role === 'top' ? 0 : l.role === 'me' ? 2 : 1);
  const drawOrder = [...L.lines].sort((a, b) => layer(a) - layer(b));

  return (
    <section aria-label="出世争いの図" className="rounded-2xl border border-rw-rule bg-rw-paper overflow-hidden">
      <div className="flex">
        {/* 位の列（送っても残す） */}
        <svg width={LABEL_W} height={L.height} className="shrink-0 border-r border-rw-rule" aria-hidden>
          {L.rows.map((r) => (
            <g key={r.n}>
              <rect x={0} y={r.yTop} width={LABEL_W} height={L.rowH} fill={BAND_COLOR[r.band]} opacity={BAND_TINT + 0.08} />
              <text x={LABEL_W - 5} y={r.y + 3.5} textAnchor="end" fontSize={10.5} fontWeight={r.n === me?.stageN ? 900 : 700} fill="var(--rw-ink)" style={SERIF}>
                {r.label}
              </text>
            </g>
          ))}
        </svg>
        <div ref={scrollRef} className="flex-1 min-w-0 overflow-x-auto">
          <svg width={L.width} height={L.height} role="img" aria-label="昇進の階段の図">
            {L.rows.map((r) => (
              <rect key={r.n} x={0} y={r.yTop} width={L.width} height={L.rowH} fill={BAND_COLOR[r.band]} opacity={r.n % 2 ? BAND_TINT : BAND_TINT * 0.6} />
            ))}
            {L.ticks.map((t, i) => (
              <g key={i}>
                <line x1={t.x} x2={t.x} y1={L.top} y2={L.axisY} stroke="var(--rw-rule)" strokeWidth={1} />
                <text x={t.x} y={L.axisY + 13} textAnchor={t.x < 14 ? "start" : "middle"} fontSize={9.5} fill="var(--rw-ink-soft)">{t.label}</text>
              </g>
            ))}
            <line x1={L.nowX} x2={L.nowX} y1={L.top} y2={L.axisY} stroke="var(--rw-ink-soft)" strokeDasharray="2 3" strokeWidth={1} />
            {drawOrder.map((line) => {
              const s = ROLE_STYLE[line.role];
              const focused = line.pid === focusPid;
              const dim = focusPid !== null && !focused && line.role !== 'me';
              const w = focused ? Math.max(s.width, 2.4) : s.width;
              return (
                <g key={line.pid} opacity={dim ? 0.35 : 1} onClick={() => toggleFocus(line.pid)} style={{ cursor: 'pointer' }}>
                  <path d={line.d} fill="none" stroke="var(--rw-paper)" strokeWidth={w + 3} strokeLinejoin="round" opacity={0.9} />
                  <path d={line.d} fill="none" stroke={s.color} strokeWidth={w} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />
                  {/* 指で押しやすいよう、見えない太い線を重ねる */}
                  <path d={line.d} fill="none" stroke="transparent" strokeWidth={14} style={{ pointerEvents: 'stroke' }} />
                  <text
                    x={line.end.x + 5}
                    y={line.nameY + 3.5}
                    fontSize={10}
                    fontWeight={line.role === 'me' || focused ? 900 : 700}
                    fill={s.color}
                    stroke="var(--rw-paper)"
                    strokeWidth={2.5}
                    style={{ paintOrder: 'stroke' }}
                    textDecoration={focused ? 'underline' : undefined}
                  >
                    {line.nickname.length > 6 ? `${line.nickname.slice(0, 6)}…` : line.nickname}
                  </text>
                </g>
              );
            })}
            {L.labels.map((lb, i) => (
              <text
                key={i}
                x={lb.x}
                y={lb.y}
                textAnchor="end"
                fontSize={8.5}
                fontWeight={lb.role === 'me' ? 800 : 600}
                fill={ROLE_STYLE[lb.role].color}
                pointerEvents="none"
                stroke="var(--rw-paper)"
                strokeWidth={2.5}
                style={{ writingMode: 'vertical-rl', textOrientation: 'upright', paintOrder: 'stroke', ...SERIF }}
              >
                {lb.text}
              </text>
            ))}
            {L.marks.map((m, i) => (
              <g key={i}>
                <circle cx={m.x} cy={m.y} r={4.5} fill="#b58800" stroke="var(--rw-paper)" strokeWidth={1.5} />
                <title>{m.text}</title>
              </g>
            ))}
          </svg>
        </div>
      </div>
      {focusPerson && (
        <div className="px-3 py-2 border-t border-rw-rule flex items-center gap-2 bg-rw-bg">
          <p className="flex-1 min-w-0 text-[12.5px] leading-snug text-rw-ink">
            <span className="font-black" style={SERIF}>{focusPerson.nickname}</span>
            {classNumberLabel(focusPerson) && <span className="ml-1 text-[11px] font-bold text-rw-ink-soft tabular-nums">{classNumberLabel(focusPerson)}</span>}
            <span className="mx-1.5 text-rw-ink-soft">いま</span>
            <span className="font-bold" style={SERIF}>{rankName(focusPerson.stageN)}</span>
            <span className="mx-1 text-rw-ink-soft">・</span>
            <span className="font-bold" style={SERIF}>{focusPerson.post}</span>
            {focusPerson.unsynced && <span className="ml-1 text-[10.5px] text-rw-ink-soft">（推定）</span>}
            <span className="ml-1.5 text-[11px] text-rw-ink-soft tabular-nums">{focusPerson.score}点</span>
          </p>
          <button type="button" onClick={() => setFocus(null)} className="shrink-0 text-[11px] font-bold text-rw-ink-soft underline">
            {me ? '自分に戻す' : '選ぶのをやめる'}
          </button>
        </div>
      )}
      <div className="px-3 py-2 border-t border-rw-rule">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-rw-ink-soft">
          {(['me', 'above', 'below', 'rival', 'top'] as LineRole[])
            .filter((r) => L.lines.some((l) => l.role === r))
            .map((r) => (
              <span key={r} className="inline-flex items-center gap-1">
                <svg width={18} height={6} aria-hidden>
                  <line x1={0} x2={18} y1={3} y2={3} stroke={ROLE_STYLE[r].color} strokeWidth={ROLE_STYLE[r].width} strokeDasharray={ROLE_STYLE[r].dash} />
                </svg>
                {ROLE_STYLE[r].label}
              </span>
            ))}
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#b58800' }} />追い越し
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-rw-ink-soft">
          帯の色は袍の色：<span style={{ color: BAND_COLOR.kuro }}>■</span>四位以上＝黒・<span style={{ color: BAND_COLOR.hi }}>■</span>五位＝緋・<span style={{ color: BAND_COLOR.hanada }}>■</span>六位以下＝縹。角の小さな字はそのとき名乗った官職（自分の線に出ます）。線か名前をタップすると、その人の官職の移り変わりと、いまの位・官職が出ます。
        </p>
        {overtakes.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">
            {overtakes.map((o, i) => (
              <li key={i} className="text-[11.5px] text-rw-ink">
                <span className="text-rw-ink-soft mr-1.5 tabular-nums">{jstMonthDay(o.at)}</span>
                {o.byName}が{o.overName}を追い越した
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Jimoku({ people, weekStart }: { people: RankPerson[]; weekStart: string }) {
  const items = useMemo(() => weeklyJimoku(people, weekStart), [people, weekStart]);
  return (
    <section className="mt-5">
      <h2 className="mb-1.5 text-[14px] font-black text-rw-ink" style={SERIF}>今週の除目</h2>
      {items.length === 0 ? (
        <p className="text-[12px] text-rw-ink-soft">今週はまだ昇進した人がいません。</p>
      ) : (
        <ul className="rounded-2xl border border-rw-rule bg-rw-paper px-3 py-2 space-y-1">
          {items.slice(0, 30).map((it) => (
            <li key={it.pid} className="text-[12.5px] leading-relaxed text-rw-ink" style={SERIF}>
              <span className="text-[10.5px] text-rw-ink-soft mr-1.5 tabular-nums" style={{ fontFamily: 'inherit' }}>{jstMonthDay(it.at)}</span>
              {jimokuText(it)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Settings({ me, reload, open, setOpen, sectionRef }: {
  me: RankMe;
  reload: () => Promise<void>;
  open: boolean;
  setOpen: (f: (o: boolean) => boolean) => void;
  sectionRef: React.RefObject<HTMLElement>;
}) {
  const [name, setName] = useState(me.named ? me.nickname : '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /** 決める前の確かめのシートに出している名前（2026-12-10 ユーザー指示：公序良俗に反しないかを考えさせる） */
  const [pending, setPending] = useState<string | null>(null);
  const closePending = useCallback(() => setPending(null), []);

  /** 「決める／変える」：機械の検査を通ったら、保存の前に確かめのシートを開く */
  const askNickname = () => {
    const c = checkNickname(name);
    if (!c.ok) {
      setMsg({ ok: false, text: c.error });
      return;
    }
    setMsg(null);
    setPending(c.nickname);
  };

  const save = async (nickname: string | null) => {
    if (nickname === null) {
      setName('');
    } else {
      const c = checkNickname(nickname);
      if (!c.ok) {
        setMsg({ ok: false, text: c.error });
        return;
      }
      nickname = c.nickname;
    }
    setBusy(true);
    setMsg(null);
    try {
      await updateRanking({ nickname });
      setMsg({ ok: true, text: '変えました' });
      await reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof RankingError ? e.message : '変えられませんでした' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section ref={sectionRef} className="mt-6 rounded-2xl border border-rw-rule bg-rw-paper scroll-mt-4">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-4 py-2.5 text-[12px] font-bold text-rw-ink-soft">
        <span>ニックネーム・称号・二つ名の設定</span>
        <span>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-rw-rule pt-3 space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-rw-ink-soft" htmlFor="rk-rename">
              {me.named ? 'ニックネームを変える' : 'ニックネームを入れて、名前を出して参加する'}（{NICKNAME_MAX}字まで。入れるまでは「{me.named ? '匿名' : me.nickname}」で出ます）
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="rk-rename"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={NICKNAME_MAX * 2}
                autoComplete="off"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border-2 border-rw-rule bg-rw-bg text-[13px] text-rw-ink"
                placeholder="例：朧月夜"
              />
              <button
                type="button"
                disabled={busy || name.trim() === '' || (me.named && name === me.nickname)}
                onClick={askNickname}
                className="shrink-0 px-3 py-1.5 rounded-xl border-2 text-[12px] font-bold disabled:opacity-50"
                style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}
              >
                {me.named ? '変える' : '決める'}
              </button>
            </div>
            <p className="mt-1 text-[10.5px] text-rw-ink-soft">本名や、誰か分かる名前は使わないでください。先生は、ふさわしくないニックネームを外したり、表示しないようにしたりできます。</p>
            {me.named && (
              <button type="button" disabled={busy} onClick={() => void save(null)} className="mt-1.5 text-[11px] font-bold text-rw-ink-soft underline disabled:opacity-50">
                ニックネームを消して、匿名に戻す
              </button>
            )}
          </div>
          {msg && <p className="text-[12px] font-bold" style={{ color: msg.ok ? 'var(--rw-ok)' : 'var(--rw-ng)' }}>{msg.text}</p>}
          <BadgeSettings me={me} reload={reload} />
          <FutatsunaSettings key={`${me.futatsunaChoice?.mae}|${me.futatsunaChoice?.ato}`} me={me} reload={reload} />
        </div>
      )}
      {pending !== null && (
        <NicknameCheckSheet
          nickname={pending}
          onClose={closePending}
          onConfirm={() => {
            const nickname = pending;
            setPending(null);
            void save(nickname);
          }}
        />
      )}
    </section>
  );
}

/** 称号の説明（持っていない人にも、もらい方が分かるように）。名前の下に読みを付ける */
const BADGE_NOTE: [string, keyof typeof BADGE_HOW][] = [
  ['一の人', 'ichi'],
  ['時めく人', 'tokimeku'],
  ['名勝負', 'meishobu'],
  ['千度', 'sendo'],
  ['百度', 'hyakudo'],
  ['月の一の人', 'tsuki'],
];

/** 称号の一覧と、名前の横に出す1つの選び直し（2026-12-30 ユーザー決定「自分で選び直せる」） */
function BadgeSettings({ me, reload }: { me: RankMe; reload: () => Promise<void> }) {
  const badges: Badge[] = me.badges ?? [];
  const choice = me.badgeChoice ?? null;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pick = async (badge: BadgeKind | 'none' | null) => {
    setBusy(true);
    setErr(null);
    try {
      await updateRanking({ badge });
      await reload();
    } catch (e) {
      setErr(e instanceof RankingError ? e.message : '変えられませんでした');
    } finally {
      setBusy(false);
    }
  };
  const option = (value: BadgeKind | 'none' | null, label: React.ReactNode, sub?: string, badge?: Badge) => (
    <li key={value ?? 'auto'} className="flex items-center gap-2">
      <label className="flex min-w-0 flex-1 items-center gap-2 py-1 text-[12.5px] text-rw-ink">
        <input type="radio" name="rk-badge" checked={choice === value} disabled={busy} onChange={() => void pick(value)} />
        <span className="font-bold">{label}</span>
        {sub && <span className="text-[10.5px] text-rw-ink-soft">{sub}</span>}
      </label>
      {badge && <BadgeButton badge={badge} name={me.nickname} mine className="text-[11px] font-bold text-rw-ink-soft underline">説明</BadgeButton>}
    </li>
  );
  return (
    <div>
      <p className="text-[11px] font-bold text-rw-ink-soft">称号（名前の横に1つ出ます）</p>
      {badges.length === 0 ? (
        <p className="mt-1 text-[12px] text-rw-ink">まだ称号はありません。週間の上位10人に入ると、もらえます。</p>
      ) : (
        <ul className="mt-1">
          {option(null, 'おまかせ', '色のいちばん上のものを出す')}
          {badges.map((b) => option(b.kind, <BadgeChip badge={b} />, [TIER_NAMES[b.tier], nextText(b)].filter(Boolean).join('・'), b))}
          {option('none', '付けない')}
        </ul>
      )}
      {err && <p className="text-[12px] font-bold" style={{ color: 'var(--rw-ng)' }}>{err}</p>}
      <details className="mt-1.5 text-[11px] leading-relaxed text-rw-ink-soft">
        <summary className="cursor-pointer font-bold">称号のもらい方</summary>
        <ul className="mt-1 space-y-0.5">
          {BADGE_NOTE.map(([k, t]) => (
            <li key={k} className="flex gap-2">
              <span className="w-[82px] flex-shrink-0 font-bold leading-snug text-rw-ink">{k}<span className="block text-[9.5px] font-normal text-rw-ink-soft">{BADGE_WORD[t].yomi}</span></span>
              <span>{BADGE_HOW[t]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1">回数が増えると、色が 白→銅→銀→金 と上がります。一度上がった色は下がりません。週が終わると決まります。</p>
      </details>
    </div>
  );
}

/** 先週の結果（2026-12-30 ユーザー決定）。週が明けて最初に開いたときに出し、閉じたらその週の分はもう出さない（端末に覚える） */
function LastWeekResult({ board, openSettings }: { board: JoinedBoard; openSettings: () => void }) {
  const last = board.records?.week[0];
  const mine = last?.rows.find((r) => r.mine);
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.rankingResultSeen);
    } catch {
      return null;
    }
  });
  // 先週（今の週の1つ前）の記録だけ。何週も前の記録は知らせない
  const isLastWeek = !!last && Date.parse(board.weekStart) - Date.parse(`${last.start}T00:00:00+09:00`) === 7 * 864e5;
  if (!last || !mine || !isLastWeek || seen === last.start) return null;
  const close = () => {
    try {
      localStorage.setItem(STORAGE_KEYS.rankingResultSeen, last.start);
    } catch {
      /* 覚えられなくても閉じる */
    }
    setSeen(last.start);
  };
  const badges = board.me.badges ?? [];
  return (
    <div className="mb-3 rounded-2xl border-2 px-4 py-3 bg-rw-paper" style={{ borderColor: 'var(--rw-primary)' }} role="status">
      <p className="text-[10px] font-black tracking-widest text-rw-ink-soft">先週の結果</p>
      <p className="mt-0.5 text-[15px] font-black text-rw-ink" style={SERIF}>
        {mine.place}位<span className="ml-2 tabular-nums">{mine.correct}</span>
        <span className="text-[11px] ml-0.5 font-bold text-rw-ink-soft">問</span>
        {last.close && <span className="ml-2 text-[12px]" style={{ color: 'var(--rw-primary)' }}>{last.close === 'tie' ? '名勝負（持）の週' : '名勝負の週'}</span>}
      </p>
      {badges.length > 0 && (
        <p className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-rw-ink-soft">
          いまの称号
          {badges.map((b) => <BadgeButton key={b.kind} badge={b} name={board.me.nickname} mine />)}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => { close(); openSettings(); }} className="text-[12px] font-bold px-3 py-1 rounded-full border-2" style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}>
          称号を選ぶ
        </button>
        <button type="button" onClick={close} className="text-[12px] font-bold px-3 py-1 rounded-full border-2 border-rw-rule text-rw-ink-soft">
          閉じる
        </button>
      </div>
    </div>
  );
}

/** 二つ名（2026-12-30 ユーザー指示「スプラトゥーンのように組み合わせられるといい」）。持っている言葉から前と後ろを選ぶ。言葉 = lib/rankingFutatsuna.ts */
function FutatsunaSettings({ me, reload }: { me: RankMe; reload: () => Promise<void> }) {
  const maeOwned = MAE_WORDS.filter((w) => ownsMae(w, me.badges));
  const atoOwned = ATO_WORDS.filter((w) => ownsAto(w, me.stageN));
  const saved = me.futatsunaChoice ?? null;
  const [mae, setMae] = useState(saved?.mae ?? maeOwned[0].id);
  const [ato, setAto] = useState(saved?.ato ?? atoOwned[0].id);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const maeWord = MAE_WORDS.find((w) => w.id === mae);
  const atoWord = ATO_WORDS.find((w) => w.id === ato);
  const send = async (futatsuna: { mae: string; ato: string } | null) => {
    setBusy(true);
    setMsg(null);
    try {
      await updateRanking({ futatsuna });
      setMsg({ ok: true, text: futatsuna ? '決めました' : '外しました' });
      await reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof RankingError ? e.message : '変えられませんでした' });
    } finally {
      setBusy(false);
    }
  };
  const select = 'min-w-0 flex-1 px-2 py-1.5 rounded-xl border-2 border-rw-rule bg-rw-bg text-[13px] text-rw-ink';
  const maeLocked = MAE_WORDS.filter((w) => !maeOwned.includes(w));
  const atoLocked = ATO_WORDS.filter((w) => !atoOwned.includes(w));
  return (
    <div>
      <p className="text-[11px] font-bold text-rw-ink-soft">二つ名（言葉を2つ組み合わせて、名前の下に出せます）</p>
      <div className="mt-1 flex gap-2">
        <select aria-label="前の言葉" value={mae} onChange={(e) => setMae(e.target.value)} className={select}>
          {maeOwned.map((w) => <option key={w.id} value={w.id}>{w.text}</option>)}
        </select>
        <select aria-label="後ろの言葉" value={ato} onChange={(e) => setAto(e.target.value)} className={select}>
          {atoOwned.map((w) => <option key={w.id} value={w.id}>{w.text}</option>)}
        </select>
      </div>
      <p className="mt-1.5 text-[15px] font-black text-rw-ink" style={SERIF}>{maeWord?.text}{atoWord?.text}</p>
      <p className="text-[11px] leading-relaxed text-rw-ink-soft">
        {maeWord?.text}＝{maeWord?.imi}<br />{atoWord?.text}＝{atoWord?.imi}
      </p>
      <div className="mt-1.5 flex gap-2">
        <button
          type="button"
          disabled={busy || (saved?.mae === mae && saved?.ato === ato)}
          onClick={() => void send({ mae, ato })}
          className="px-3 py-1.5 rounded-xl border-2 text-[12px] font-bold disabled:opacity-50"
          style={{ borderColor: 'var(--rw-primary)', color: 'var(--rw-primary)' }}
        >
          {saved ? '変える' : 'この二つ名にする'}
        </button>
        {saved && (
          <button type="button" disabled={busy} onClick={() => void send(null)} className="text-[11px] font-bold text-rw-ink-soft underline disabled:opacity-50">
            二つ名を外す
          </button>
        )}
      </div>
      {msg && <p className="mt-1 text-[12px] font-bold" style={{ color: msg.ok ? 'var(--rw-ok)' : 'var(--rw-ng)' }}>{msg.text}</p>}
      {(maeLocked.length > 0 || atoLocked.length > 0) && (
        <details className="mt-1.5 text-[11px] leading-relaxed text-rw-ink-soft">
          <summary className="cursor-pointer font-bold">まだ持っていない言葉（{maeLocked.length + atoLocked.length}）</summary>
          <ul className="mt-1 space-y-0.5">
            {maeLocked.map((w) => (
              <li key={w.id}><span className="font-bold text-rw-ink">{w.text}</span>（{w.imi}）… {maeHow(w)}でもらえる</li>
            ))}
            {atoLocked.map((w) => (
              <li key={w.id}><span className="font-bold text-rw-ink">{w.text}</span>（{w.imi}）… {rankName(w.stageN)}になるともらえる</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
