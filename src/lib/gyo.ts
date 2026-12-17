/**
 * 修行（2026-12-17 ユーザー指示「修行をしないと昇級できない仕組みを」「実際の修行でないか」「または修行することで得られる立場」
 * 「どの修行に挑戦するかは自分で決められる」「だれがどんな修行をしているかは教員側で見たい」→ 選択：安居・竪義・読経・写経の4つ、
 * 選んだ修行で段を上がる）。
 * - 次の段へは、単語の点数（位階と同じ）に加えて、自分で選んだ修行を1つやり遂げる（成就）。段ごとに選び直せる。
 * - 史実（デジタル大辞泉・日本国語大辞典・世界大百科事典。コトバンクで 2026-12-17 に確認）：
 *   安居＝夏の90日（陰暦4月16日〜7月15日）1か所にこもる修行。終えるたびに僧の年数（法臘）が1つ増える。
 *   竪義＝維摩会などの法会で学僧を試験した問答（探題が問いを出し、竪者が答え、精義者が及第・落第を決める）。
 *   読経＝声を出して経を読むこと。写経＝経文を書き写すこと（奈良時代の官立の写経所＝日本大百科全書「写経」・世界大百科事典「写経所」）。
 * - ゲームの決まり（量は AI の案。2026-12-17 ユーザー承認）：安居＝お勤めの日（1日10問以上）を5日、竪義＝受けている間の10問で8割（8問）以上、
 *   読経＝読解テストで15問正解、写経＝記述で10問正解。
 * - 出家しているあいだだけ数える。端末に置き、進みはサーバーにも控える（ranking.ts の maybeSyncShugyo）。
 *   控えは、教員の画面と、ほかの端末で続きから始めるとき（mergeSaved）に使う。端末とサーバーで違うときは、
 *   やり遂げた数は大きい方、挑んでいる修行と進みは進んでいる方（gyoAhead.ts）を残す。前の段の分（mae）はサーバーが1度だけ決める。
 * learningEvents.ts から呼ぶので、重いデータを import しない。
 */
import { isAhead } from './gyoAhead';
import { STORAGE_KEYS } from './storageKeys';
import { DAILY_MIN } from './teacherBondDays';

export type GyoKind = 'ango' | 'ryugi' | 'dokkyo' | 'shakyo';
export const GYO_KINDS: readonly GyoKind[] = ['ango', 'ryugi', 'dokkyo', 'shakyo'];

/** goal＝やり遂げるまでの数（竪義は及第の回数）・unit＝画面に出す進みの単位（gyoView） */
export type GyoInfo = { name: string; yomi: string; goal: number; unit: '日' | '問'; what: string; how: string; link: string; linkLabel: string };
export const GYO: Record<GyoKind, GyoInfo> = {
  ango: {
    name: '安居',
    yomi: 'あんご',
    goal: 5,
    unit: '日',
    what: '夏の90日、寺にこもって修行した。終えるたびに僧の年数（法臘）が1つ増えた。',
    how: `挑んでから1日${DAILY_MIN}問以上答えた日を、お勤めの日として5日。何の問題でもよい。`,
    link: '/',
    linkLabel: 'ホームへ',
  },
  ryugi: {
    name: '竪義',
    yomi: 'りゅうぎ',
    goal: 1,
    unit: '問',
    what: '維摩会などの法会で、学僧を試験した問答。問いに答え、及第・落第を決められた。',
    how: '挑んでから答える10問で、8問以上正解すれば及第。単語でも文法でもよい。落第したら、次の10問でまた受けられる。',
    link: '/?mode=word',
    linkLabel: '単語クイズへ',
  },
  dokkyo: {
    name: '読経',
    yomi: 'どきょう',
    goal: 15,
    unit: '問',
    what: '声を出して経を読む修行。',
    how: '教材の読解テストで15問正解する。',
    link: '/read',
    linkLabel: '読解の教材へ',
  },
  shakyo: {
    name: '写経',
    yomi: 'しゃきょう',
    goal: 10,
    unit: '問',
    what: '経文を書き写す修行。奈良時代には国の写経所があった。',
    how: '単語クイズの「意味を書いて答える」で10問正解する。',
    link: '/?mode=word&type=meaning-writing',
    linkLabel: '意味を書く問題へ',
  },
};

/** 竪義の1回の問題数と、及第に要る正解 */
export const RYUGI_N = 10;
export const RYUGI_PASS = 8;

type Count = Record<GyoKind, number>;
export type GyoDone = { k: GyoKind | 'mae'; at: string };
export type GyoState = {
  /** 修行が1つ進むたび・選ぶたびに1つ増える番号。端末を2台使うとき、どちらが進んでいるかを見分ける（関係のない答えでは増えない） */
  rev: number;
  /** これまでの数（挑んでいる修行の分だけ増える。安居＝お勤めの日・竪義＝及第の回数・読経・写経＝正解の数） */
  cnt: Count;
  /** 安居：最後に答えた日と、その日の問題数（10問で1日ぶん。それより多くは数えない） */
  day: string;
  dayN: number;
  /** 挑んでいる修行。from＝挑んだときの数 */
  cur: { k: GyoKind; from: number; at: string } | null;
  /** 竪義の受けている回（n＝答えた数・ok＝正解） */
  exam: { n: number; ok: number } | null;
  /** 前の竪義の結果 */
  lastExam: { ok: number; pass: boolean; at: string } | null;
  /** やり遂げた修行（mae＝この仕組みより前に上がっていた段の分） */
  done: GyoDone[];
};

export const GYO_EVENT = 'kobun:gyo';
const zero = (): Count => ({ ango: 0, ryugi: 0, dokkyo: 0, shakyo: 0 });
const dayKey = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const isKind = (v: unknown): v is GyoKind => typeof v === 'string' && (GYO_KINDS as readonly string[]).includes(v);

export function emptyGyo(): GyoState {
  return { rev: 0, cnt: zero(), day: '', dayN: 0, cur: null, exam: null, lastExam: null, done: [] };
}

export function readGyoRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.shugyoGyo);
  } catch {
    return null;
  }
}
/** 端末の記録（無ければ null＝まだ始めていないか、控えがまだ届いていない） */
export const readGyo = (): GyoState | null => parseGyo(readGyoRaw());

export function parseGyo(raw: string | null): GyoState | null {
  if (raw == null) return null;
  try {
    const v = JSON.parse(raw) as Partial<GyoState> | null;
    const c = (v?.cnt ?? {}) as Partial<Count>;
    const cur = v?.cur && isKind(v.cur.k) ? { k: v.cur.k, from: num(v.cur.from), at: String(v.cur.at ?? '') } : null;
    return {
      rev: num(v?.rev),
      cnt: { ango: num(c.ango), ryugi: num(c.ryugi), dokkyo: num(c.dokkyo), shakyo: num(c.shakyo) },
      day: typeof v?.day === 'string' ? v.day : '',
      dayN: num(v?.dayN),
      cur,
      exam: v?.exam ? { n: num(v.exam.n), ok: num(v.exam.ok) } : null,
      lastExam: v?.lastExam ? { ok: num(v.lastExam.ok), pass: !!v.lastExam.pass, at: String(v.lastExam.at ?? '') } : null,
      done: Array.isArray(v?.done)
        ? v.done.filter((d) => d && (isKind(d.k) || d.k === 'mae')).map((d) => ({ k: d.k, at: String(d.at ?? '') }))
        : [],
    };
  } catch {
    return null;
  }
}

export function writeGyo(s: GyoState): void {
  try {
    localStorage.setItem(STORAGE_KEYS.shugyoGyo, JSON.stringify(s));
    window.dispatchEvent(new Event(GYO_EVENT));
  } catch {
    /* 覚えられなくても学習は止めない */
  }
}

/** 挑んでいる修行の進み（数え方のまま。竪義は及第の回数） */
export const gyoProgress = (s: GyoState): number => (s.cur ? Math.max(0, s.cnt[s.cur.k] - s.cur.from) : 0);

/** 画面に出す進み（竪義は、受けている10問の何問目か）。挑んでいなければ null */
export function gyoView(s: GyoState): { n: number; goal: number; unit: string } | null {
  if (!s.cur) return null;
  const g = GYO[s.cur.k];
  return s.cur.k === 'ryugi'
    ? { n: s.exam?.n ?? 0, goal: RYUGI_N, unit: g.unit }
    : { n: Math.min(gyoProgress(s), g.goal), goal: g.goal, unit: g.unit };
}

/** 進みが目標に届いていたら、やり遂げた修行に入れる（純関数） */
export function settleGyo(s: GyoState, now: Date): GyoState {
  if (!s.cur || gyoProgress(s) < GYO[s.cur.k].goal) return s;
  return { ...s, done: [...s.done, { k: s.cur.k, at: now.toISOString() }], cur: null, exam: null };
}

/** retry＝解説を見たあとの答え直し（「もう一度」） */
type Answer = { correct?: boolean; format?: string; targetType: string; retry?: boolean };

/**
 * 1つの答えを数える（純関数）。挑んでいる修行が進んだときだけ新しい記録を返し、関係のない答えなら同じものを返す。
 * 番号（rev）を答えた数ではなく進んだ数で増やすのは、ほかの問題をたくさん解いた端末が、もう1台で進めた修行を消さないようにするため。
 * 安居の10問に届く前は、番号を変えずにその日の問題数だけを増やす
 */
export function countAnswer(s: GyoState, a: Answer, now: Date): GyoState {
  const k = s.cur?.k;
  const step = (more: Partial<GyoState>, done: boolean): GyoState =>
    settleGyo({ ...s, ...more, rev: s.rev + 1, cnt: k && done ? { ...s.cnt, [k]: s.cnt[k] + 1 } : s.cnt }, now);
  if (k === 'ango') {
    const day = dayKey(now);
    const dayN = s.day === day ? s.dayN + 1 : 1;
    if (dayN > DAILY_MIN) return s;
    return dayN === DAILY_MIN ? step({ day, dayN }, true) : { ...s, day, dayN };
  }
  if (!k || a.retry || typeof a.correct !== 'boolean') return s;
  if (k === 'ryugi') {
    const e = { n: (s.exam?.n ?? 0) + 1, ok: (s.exam?.ok ?? 0) + (a.correct ? 1 : 0) };
    if (e.n < RYUGI_N) return step({ exam: e }, false);
    const pass = e.ok >= RYUGI_PASS;
    return step({ exam: null, lastExam: { ok: e.ok, pass, at: now.toISOString() } }, pass);
  }
  const mine = k === 'dokkyo' ? a.targetType === 'readq' : !!a.format?.endsWith('-writing');
  return a.correct && mine ? step({}, true) : s;
}

/** 答えるたびに（learningEvents.ts の logEvent の answer）。修行が進んだら true */
export function noteGyoAnswer(a: Answer, now: Date = new Date()): boolean {
  try {
    if (localStorage.getItem(STORAGE_KEYS.rankingShukke) !== '1') return false;
    // 記録が無い＝サーバーの控えがまだ届いていない。届くまで数えない
    const s = readGyo();
    const next = s && countAnswer(s, a, now);
    if (!next || next === s) return false;
    writeGyo(next);
    return true;
  } catch {
    return false; // 数えられなくても学習は止めない
  }
}

/** 修行に挑む（挑んでいた修行は、進みを捨てて替える）。その日の問題数も0から＝数えるのは選んだあとの答えだけ */
export function startGyo(s: GyoState, k: GyoKind, now: Date = new Date()): GyoState {
  return { ...s, rev: s.rev + 1, day: '', dayN: 0, cur: { k, from: s.cnt[k], at: now.toISOString() }, exam: k === 'ryugi' ? { n: 0, ok: 0 } : null };
}

/** 修行ごとのやり遂げた数 */
export function doneCounts(s: GyoState): Record<GyoKind | 'mae', number> {
  const r = { ango: 0, ryugi: 0, dokkyo: 0, shakyo: 0, mae: 0 };
  for (const d of s.done) r[d.k] += 1;
  return r;
}

/** サーバーに控える中身（受け取る側の検査＝api/_rankingInput.ts の ShugyoInput）。答えの中身は入れない */
export type GyoReport = {
  rev: number;
  cur: GyoKind | null;
  /** 画面に出す進みと目標（gyoView）。竪義は受けている10問の何問目か、ok はそのうちの正解 */
  prog: number;
  goal: number;
  ok: number;
  /** 安居：最後に答えた日と、その日の問題数（「1日10問」を、ほかの端末でも続きから数える） */
  day: string;
  dayN: number;
  done: Record<GyoKind | 'mae', number>;
};
export type GyoSaved = Partial<Omit<GyoReport, 'done'>> & { done?: Partial<GyoReport['done']> };

export function reportOf(s: GyoState): GyoReport {
  const v = gyoView(s);
  return { rev: s.rev, cur: s.cur?.k ?? null, prog: v?.n ?? 0, goal: v?.goal ?? 0, ok: s.exam?.ok ?? 0, day: s.day, dayN: s.dayN, done: doneCounts(s) };
}

/** 同じ中身かを比べる形（DB から戻ると鍵の並びが変わるので、並びを決めてつなぐ） */
export const savedKey = (r: GyoSaved): string =>
  JSON.stringify([r.rev, r.cur, r.prog, r.goal, r.ok, r.day, r.dayN, r.done?.mae, ...GYO_KINDS.map((k) => r.done?.[k])]);

/**
 * 端末の記録に、サーバーの控えを合わせる（純関数）。
 * - やり遂げた数は、種類ごとに大きい方＝減らさない。前の段の分（mae）だけは、控えの数にする
 * - 挑んでいる修行と進みは、控えの方が進んでいれば（gyoAhead.ts）控えの続きから。そうでなければ端末のまま
 * 変わらなければ同じものを返す
 */
export function mergeSaved(s: GyoState | null, saved: GyoSaved): GyoState {
  const base = s ?? emptyGyo();
  const have = doneCounts(base);
  const want = { ...have };
  for (const k of GYO_KINDS) want[k] = Math.max(have[k], Math.min(100, num(saved.done?.[k])));
  if (typeof saved.done?.mae === 'number') want.mae = Math.min(100, num(saved.done.mae));
  const kinds = ['mae', ...GYO_KINDS] as const;
  const next = kinds.every((k) => want[k] === have[k])
    ? base
    : {
        ...base,
        done: kinds.flatMap((k) => {
          const mine = base.done.filter((d) => d.k === k).slice(0, want[k]);
          return [...mine, ...Array.from({ length: want[k] - mine.length }, (): GyoDone => ({ k, at: '' }))];
        }),
      };
  const mark = { rev: num(saved.rev), day: typeof saved.day === 'string' ? saved.day : '', dayN: num(saved.dayN) };
  if (!isAhead(mark, base)) return next;
  const k = isKind(saved.cur) ? saved.cur : null;
  const n = k ? Math.min(num(saved.prog), (k === 'ryugi' ? RYUGI_N : GYO[k].goal) - 1) : 0;
  return {
    ...next,
    ...mark,
    cnt: k && k !== 'ryugi' ? { ...next.cnt, [k]: n } : next.cnt,
    cur: k ? { k, from: k === 'ryugi' ? next.cnt.ryugi : 0, at: '' } : null,
    exam: k === 'ryugi' ? { n, ok: Math.min(num(saved.ok), n) } : null,
  };
}

/** 届いた控えを端末の記録に合わせる（変わったときだけ書く）。控えの中身も覚え、端末と違えば ranking.ts が送る */
export function adoptSaved(saved: GyoSaved | null | undefined): void {
  if (!saved) return;
  const s = readGyo();
  const next = mergeSaved(s, saved);
  try {
    localStorage.setItem(STORAGE_KEYS.rankingShugyoSent, savedKey(saved));
  } catch {
    /* 覚えられなければ、次にもう一度送るだけ */
  }
  if (next !== s) writeGyo(next);
}
