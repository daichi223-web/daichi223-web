/**
 * 変更の案内（2026-12-15。先生の指示「変更があって初めて使うときに、先生から変更の案内が一度だけ出るようにしたい」）。
 *
 * 画面の作りを変えたとき、その画面を前から使っていた生徒が変更後に初めて開いたときだけ、先生の吹き出しで1〜3文を出し、
 * 二度と出さない。画面の部品は components/ChangeNotice.tsx（useChangeNotice・ChangeNotice）。ここは表と決め方の純関数だけ。
 *
 * - 案内の表（CHANGE_NOTICES）：1件＝id・出す画面・1〜3文・前から使っていた印の鍵。次の変更の案内は表に1行足すだけ。
 *   id は一度出したら変えない（端末に覚えた「見た」が効かなくなる）。
 * - 一度だけ：見た案内の id を端末（localStorage の CHANGE_NOTICE_SEEN_KEY。値は id の配列）に覚える。
 *   「わかった」で閉じたときも、そのまま問題に答え始めたときも、見たことにする（どちらも markNoticeSeen）。
 * - 出す相手：変更の前にその画面を使ったことのある生徒だけ。初めて使う生徒には出さず、見たことにしておく（silent）。
 *   前から使っていたかは、端末に残っている印で決める（usedBefore）。学習の記録（DB）は待たない（問題がすぐ出ることを崩さない）。
 *     1. 案内の priorKeys のどれかに中身がある（hasTrace）
 *     2. 同じ画面の、表で前にある案内を見た（見たことにした）＝その画面をもう開いている
 *     3. 同じ画面の、表で前にある案内が今回「前から使っていた」と決まった
 * - 1回に出すのは1件（表で前のもの）。残りは次に開いたときに出す。
 * - 端末が読めない（localStorage が使えない）ときは出さない（覚えられないので、毎回出てしまうのを避ける）。
 * 学習の出来事の記録（logEvent）には送らない（分析用の学習の記録ではなく、送ると文法の利用の数に混ざるため）。
 */
import { STORAGE_KEYS } from './storageKeys';
import type { TeacherId } from './teachers';

/** 見た（見たことにした）案内の id の配列を置く端末の鍵（storageKeys.ts に登録。バックアップの書き出し・読み込みの対象） */
export const CHANGE_NOTICE_SEEN_KEY: string = STORAGE_KEYS.noticeSeen;

/**
 * 案内を出す所。home＝ホームの先生のあいさつ（components/quiz/TeacherGreeting.tsx）。
 * 2026-12-15 先生の指示「文法道場に案内を出すのではなく、ホームの挨拶のところ。最初の一回だけでいいよ」で、文法道場の画面から移した。
 */
export type NoticeScreen = 'home';

export interface ChangeNoticeEntry {
  /** 端末に覚える名前。一度出したら変えない */
  id: string;
  screen: NoticeScreen;
  /** 先生の声を切ったときの文（1〜3文。中立の言い方＝lib/kobun/teacherGuide.ts と同じ） */
  lines: readonly string[];
  /** 先生ごとの1文（その先生の口調。2026-12-15 先生の指示「文法道場が変わったよぐらいでいい。先生の口調にあわせて」）。無い先生は lines */
  byTeacher?: Partial<Record<TeacherId, string>>;
  /** 変更の前にこの画面（その前身）を使っていたら中身が残っている端末の鍵。変更のあとで初めて書かれる鍵は入れない */
  priorKeys: readonly string[];
}

/** 旧道場ホーム（GrammarDojoHome.tsx の OPEN_KEY）が分類の開閉を覚える鍵。storageKeys には無いのでここに写す */
const OLD_DOJO_HOME_OPEN_KEY = 'kobun-dojo-cats-v1';

/** 画面に出す文（下書き・教員未確認） */
export const CHANGE_NOTICE_TEXT = {
  ok: 'わかった',
} as const;

/**
 * 案内の表（文はすべて下書き・教員未確認）。
 * dojo-entrance-2026-12：文法道場の入口の改訂（S2。/read/grammar が道場ホームから問題の画面に替わった）。
 *   前から使っていた印＝変更の前から本番にある道場の鍵だけ：
 *     kobun.dojo.lastTopic（単元ページでドリルを始めた）・kobun.dojo.startPoint（学び始めで出発点が決まった）・
 *     kobun.dojo.lessonDone（「先生と学ぶ」を終えた）・kobun-dojo-cats-v1（旧道場ホームで分類を開け閉めした）。
 *   kobun.dojo.range・todayDone・lastText は変更と一緒に入る鍵（変更の前の本番には無い）なので入れない。
 */
export const CHANGE_NOTICES: readonly ChangeNoticeEntry[] = [
  {
    id: 'dojo-entrance-2026-12',
    screen: 'home',
    lines: ['文法道場が新しくなりました。'],
    // 口調は lib/teacherLines.ts の各先生の決まり（一人称・語尾・口癖）に合わせた。AI 作成・教員未確認
    byTeacher: {
      sei: '文法道場、新しくなったわ。いとをかし、でしょ？',
      murasaki: '文法道場が新しくなりました。どうぞご覧になって。',
      michizane: '文法道場が新しくなった。励め。',
      tsurayuki: '文法道場が新しくなったよ。のぞいてごらん。',
      teika: '文法道場、改めた。',
      komachi: '文法道場が新しくなったの。ふれてみて。',
      izumi: '文法道場が新しくなったの！見て見て。',
      koshikibu: '文法道場、新しくなったよ！いこう！',
      ukyo: '文法道場が新しくなりました。ゆっくり見てゆきましょう。',
      narihira: '文法道場が新しくなったのさ。気楽にな。',
      kaguya: '文法道場が新しくなりましたよ。解けるかしら。',
      yoshihide: '文法道場が新しくなったってもんだ。よく見ろ。',
      kenko: 'ははあ、文法道場が改まった。まずは見てみよと思え。',
      takasuenomusume: 'わあ、文法道場が新しくなったんだよね！',
      nukata: 'いざ、文法道場が新しくなったぞ。',
      yotsugi: 'ほっほ、文法道場が新しくなったのじゃよ。',
      kazan: 'おお、文法道場が新しくなったなあ。',
      taketorinookina: 'よしよし、文法道場が新しくなったのう。',
      mikado: '文法道場が新しくなったぞよ。',
      ishitsukuri: '文法道場が新しくなったんだ。行こうよ。',
      kuramochi: '文法道場が新しくなったのです。確かめましょう。',
      abenomiushi: '文法道場が新しくなりましたぞ。ご覧なされ。',
      otomonomiyuki: 'えいっ、文法道場が新しくなったのであるぞ！',
      isonokami: '文法道場が新しくなりましたね！行きましょう！',
      kiritsubo: '文法道場が新しくなりました。',
      murasakinoue: 'あらあら、文法道場が新しくなったのですよ。',
      onnasannomiya: '文法道場、新しくなったの。',
      hikaru: 'おや、文法道場が新しくなったよ。',
      akashi: '文法道場が新しくなりました。お試しなさいまし。',
      aoi: '文法道場が新しくなりました。……見てみなさい。',
      kaoru: 'ふむ、文法道場が新しくなったのだね。',
      oigimi: '文法道場が新しくなりましたからね。',
      wakamurasaki: 'ねえねえ、文法道場が新しくなったよ！',
      nakanokimi: 'せんぱい、文法道場が新しくなりましたよ！',
      kinto: 'ほう、文法道場が新しくなりましたな。',
      yukinari: 'はい、文法道場が新しくなりました。',
      norinaga: '文法道場が新しくなったのですよ。',
    },
    priorKeys: [STORAGE_KEYS.dojoLastTopic, STORAGE_KEYS.dojoStartPoint, STORAGE_KEYS.dojoLessonDone, OLD_DOJO_HOME_OPEN_KEY],
  },
];

/** 吹き出しに出す文。先生の声があればその先生の1文、無ければ lines を続けたもの */
export function noticeText(notice: ChangeNoticeEntry, teacher: TeacherId | null): string {
  const own = teacher ? notice.byTeacher?.[teacher] : undefined;
  return own ?? notice.lines.join('');
}

/** 読むだけの端末（localStorage と同じ形。テストでは Map で作る） */
export interface NoticeStore {
  getItem(key: string): string | null;
}
/** 書ける端末 */
export interface NoticeWritableStore extends NoticeStore {
  setItem(key: string, value: string): void;
}

/** この端末の localStorage。使えない環境では null */
export function browserNoticeStore(): NoticeWritableStore | null {
  try {
    return typeof localStorage === 'undefined' || !localStorage ? null : localStorage;
  } catch {
    return null;
  }
}

/** 見た案内の id（文字列だけ・重なりなし）。無い・壊れた値・配列でないときは空 */
export function parseSeenNotices(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0))];
  } catch {
    return [];
  }
}

/** 端末から見た案内の id を読む。読めないときは空 */
export function readSeenNotices(store: NoticeStore | null = browserNoticeStore()): string[] {
  try {
    return store ? parseSeenNotices(store.getItem(CHANGE_NOTICE_SEEN_KEY)) : [];
  } catch {
    return [];
  }
}

/** 鍵の中身が「使った印」になるか。無い・空・空の配列や箱は印にしない。読めない中身（壊れた JSON）は、書かれたことはあるので印にする */
export function hasTrace(raw: string | null | undefined): boolean {
  if (raw == null) return false;
  const s = raw.trim();
  return s !== '' && s !== '[]' && s !== '{}' && s !== 'null' && s !== '""';
}

export interface NoticeDecision {
  /** 今回出す案内（無ければ null） */
  notice: ChangeNoticeEntry | null;
  /** 出さずに見たことにする案内（初めてこの画面を使う生徒の分） */
  silent: string[];
}

const NO_NOTICE: NoticeDecision = { notice: null, silent: [] };

/**
 * この画面で今回どうするか（端末は読むだけ。書くのは呼ぶ側＝markNoticeSeen）。
 * 表の順に、まだ見ていない同じ画面の案内を見る：前から使っていたなら出す候補（最初の1件を出す）、そうでなければ silent。
 * 決めるのは開いたときの端末の値だけ（silent を書いた後の値で、後ろの案内を決め直さない）。
 */
export function pendingNotice(screen: NoticeScreen, local: NoticeStore | null, table: readonly ChangeNoticeEntry[] = CHANGE_NOTICES): NoticeDecision {
  if (!local) return NO_NOTICE;
  try {
    const seen = new Set(parseSeenNotices(local.getItem(CHANGE_NOTICE_SEEN_KEY)));
    let notice: ChangeNoticeEntry | null = null;
    const silent: string[] = [];
    // 同じ画面の前の案内を、見た（見たことにした）か、今回「前から使っていた」と決まったか
    let usedScreen = false;
    for (const n of table) {
      if (n.screen !== screen) continue;
      if (seen.has(n.id)) {
        usedScreen = true;
        continue;
      }
      const used = usedScreen || n.priorKeys.some((k) => hasTrace(local.getItem(k)));
      if (used) {
        usedScreen = true;
        if (!notice) notice = n;
      } else {
        silent.push(n.id);
      }
    }
    return { notice, silent };
  } catch {
    // 端末が読めない：覚えられないので出さない
    return NO_NOTICE;
  }
}

/** 案内を見たことにする（重なりは足さない。壊れた値は正しい配列で書き直す。書けなくても落ちない） */
export function markNoticeSeen(ids: string | readonly string[], store: NoticeWritableStore | null = browserNoticeStore()): void {
  if (!store) return;
  const add = (typeof ids === 'string' ? [ids] : [...ids]).filter((x) => typeof x === 'string' && x.length > 0);
  if (add.length === 0) return;
  try {
    const seen = readSeenNotices(store);
    const next = [...seen];
    for (const id of add) if (!next.includes(id)) next.push(id);
    if (next.length === seen.length && store.getItem(CHANGE_NOTICE_SEEN_KEY) === JSON.stringify(seen)) return;
    store.setItem(CHANGE_NOTICE_SEEN_KEY, JSON.stringify(next));
  } catch {
    /* 覚えられなくても学習は続ける */
  }
}

/**
 * 画面を1回開いた間の案内（useChangeNotice の中身。React を使わずに確かめられるように切り出した）。
 *   notice       … 今回出す案内（無ければ null）
 *   commitSilent … 初めて使う生徒の分を見たことにする（開いたあとに1回呼ぶ）
 *   close        … 出した案内を見たことにする（「わかった」・答え始めた。2回目からは何もしない）。閉じたら true
 */
export interface NoticeVisit {
  notice: ChangeNoticeEntry | null;
  commitSilent(): void;
  close(): boolean;
}

export function startNoticeVisit(
  screen: NoticeScreen,
  store: NoticeWritableStore | null = browserNoticeStore(),
  table: readonly ChangeNoticeEntry[] = CHANGE_NOTICES,
): NoticeVisit {
  const d = pendingNotice(screen, store, table);
  let open = d.notice;
  let committed = false;
  return {
    notice: d.notice,
    commitSilent() {
      if (committed) return;
      committed = true;
      if (d.silent.length) markNoticeSeen(d.silent, store);
    },
    close() {
      if (!open) return false;
      const id = open.id;
      open = null;
      markNoticeSeen(id, store);
      return true;
    },
  };
}
