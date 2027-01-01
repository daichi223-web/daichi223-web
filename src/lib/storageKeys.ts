// 学習履歴・設定で使う localStorage キーの中央レジストリ。
// 新しい key を追加するときは必ずここにも追記し、Export/Import の対象に含めること。
// (キー名を deploy で迂闊に変えると旧データが orphan 化するため、refactor は禁止)
export const STORAGE_KEYS = {
  // === 学習進捗 (絶対に export/import に含める) ===
  yomiProgress: 'kobun-yomi-progress',          // 読解レイヤー進捗 / tokensViewed
  yomiVocab: 'kobun-yomi-vocab',                // 単語帳エントリ
  yomiOpens: 'kobun-yomi-opens',                // ヒント・語注の開閉カウンタ
  streakLastActive: 'kobun.streak.lastActiveDate',
  streakDays: 'kobun.streak.days',
  streakLongest: 'kobun.streak.longest',
  quizTypeCorrect: 'kobun-quiz-type-correct',   // 多義語/記述クイズの per-qid 正答カウント
  noblePeakTiers: 'kobun.noble.peakTiers',      // 単語ごとの最高到達 ★段位 (peak-lock)
  noblePromotionHistory: 'kobun.noble.history', // 段位昇進の記録 (PromotionRecord[])
  noblePeakStage: 'kobun.noble.peakStage',      // 装束 stage の最高到達 (1-21)
  dojoLastTopic: 'kobun.dojo.lastTopic',        // 文法道場: 最後にドリルを始めた単元とレベル（「つづきから」。lib/kobun/dojoLocal）
  dojoStartPoint: 'kobun.dojo.startPoint',      // 文法道場: 学び始めの判定が決めた出発点の単元（「ここから」。lib/kobun/dojoLocal）
  dojoLessonDone: 'kobun.dojo.lessonDone',      // 文法道場: 「先生と学ぶ」レッスンを最後まで終えた単元の ID の一覧（lib/kobun/dojoLocal）
  dojoTodayDone: 'kobun.dojo.todayDone',        // 文法道場: 今日の文法を終えた日と、その日の問題数・一段上がった意味の数（{date, n, promoted}。lib/kobun/todayGrammarData）
  dojoLastText: 'kobun.dojo.lastText',          // 文法道場: 「教材で絞る」で最後に選んだ教材の ID（lib/kobun/todayGrammarData）
  dojoRange: 'kobun.dojo.range',                // 文法道場: 問題の範囲（{kind:'all'}・{kind:'units',from,to}・{kind:'text',textId}。単語の kobun-wordRange に当たる。lib/kobun/dojoLocal・dojoRange）
  gardenRuns: 'kobun.garden.runs',              // 読解の庭: 教材ごとの分類の一覧・花が咲いた日・満開の日（lib/garden.ts）
  manabinaoshiTerms: 'kobun.manabinaoshi.terms', // 学び始め: 「文法用語になれる」48語の済んだカードと最初の正誤（lib/kobun/grammarTerms）
  rankingIneligible: 'kobun.ranking.ineligible', // ランキング: 参加できなかった時刻（ms。lib/ranking.ts。12時間は進みを送らない。参加は自動＝2026-12-09）
  rankingSync: 'kobun.ranking.sync',            // ランキング: 最後に送った進み（{at, stageN, score, post, historySent}。送りすぎ対策。lib/ranking.ts）
  rankingShukke: 'kobun.ranking.shukke',        // ランキング: 出家中なら '1'（ホームと学習履歴の位階を修行の段に替える。RankingPage が板を読んだとき・出家／還俗のときに書く。lib/shugyo.ts）
  rankingBoardCache: 'kobun.ranking.boardCache', // ランキング: 最後に読んだ板（開いた直後にすぐ出し、裏で読み直す。7日まで。lib/ranking.ts）
  rankingHomeSummary: 'kobun.ranking.homeSummary', // みんなの頑張り: ホームの京都の1行の控え（{at, summary}。今週の分だけ使う。2分は読み直さない。lib/ranking.ts）
  nobleWeekBonus: 'kobun.noble.weekBonus',      // 位階: 週のボーナス得点（{from, closed, week}。lib/weekBonus.ts）
  rankingHomeCohort: 'kobun.ranking.homeCohort', // みんなの頑張り: 先生がホームで選んだ代（入学年度。lib/ranking.ts の pickHomeCohort）
  kyotoSeen: 'kobun.kyoto.seen',                // みんなの都（/kyoto）: 代（入学年度）ごとに、完成の知らせを見終えた段階の数（{"2026": 7}。lib/ranking.ts）
  kyotoHome: 'kobun.kyoto.home',                // みんなの都: 自分の家を建てた所（{"平城京":{x,y}}。1町の北西の角。lib/miyako/ie.ts）
  rankingShugyoSent: 'kobun.ranking.shugyoSent',  // 修行の進みの、サーバーの控え（最後に見たもの。端末と同じなら送らない。lib/gyo.ts・ranking.ts）
  shugyoGyo: 'kobun.shugyo.gyo',                // 修行: 出家中の修行（安居・竪義・読経・写経）の数・挑んでいる修行・やり遂げた修行（lib/gyo.ts）
  kyotoTera: 'kobun.kyoto.tera',                // みんなの都: 出家した人が住む寺（{"平城京":"東大寺"}。lib/miyako/tera.ts）
  kyotoIori: 'kobun.kyoto.iori',                // みんなの都: 住んでいる山里の庵の id（都に住んでいれば無し。lib/miyako/iori.ts）
  kyotoDekigoto: 'kobun.kyoto.dekigoto',        // みんなの都: 町で見つけた出来事の id（JSON 配列。図鑑のます。lib/miyako/dekigoto.ts）
  tamawariItems: 'kobun.tamawari.items',        // 賜り物: イベントでもらった物の id と日付（{"kaishi":"2027-01-01"}。書くのは「内裏を歩く」のページ、こちらは読むだけ。id は記録の鍵なので変えない。lib/tamawari.ts）
  tamawariWordStreak: 'kobun.tamawari.wordStreak', // 2027-01-01 から読み書きしない（前の賜り物で、単語クイズの連続正解の数。端末に残っているので、別の意味で使い回さない）
  kasane: 'kobun.kasane',                         // 襲の衣箱（宮仕えの道）: 賜った絹の疋数・仕立てた襲と日付・着ている襲（{"earned":3,"made":{"fuji":"2026-12-22"},"wearing":"fuji"}。id は記録の鍵なので変えない。lib/kasane.ts）
  rankingResultSeen: 'kobun.ranking.resultSeen', // ランキング: 「先週の結果」を閉じた週（JST の日付。pages/RankingPage.tsx の LastWeekResult）
  rankingRivals: 'kobun.ranking.rivals',        // ランキング: 自分で選んだ好敵手（pid の配列・最大2人。lib/ranking.ts）

  // === 表示設定 (任意で export/import) ===
  noblShowKakejiku: 'kobun.noble.showKakejiku', // 装束 (掛軸) ヒーローの開閉状態
  chosenPost: 'kobun.noble.chosenPost',        // 段ごとに選んだ官職 (JSON {段: 名前}。kanshoku.ts)
  chosenPostJosei: 'kobun.noble.chosenPostJosei', // 宮仕えの道で段ごとに選んだ女官の職・后妃 (JSON {段: 名前}。kanshoku.ts)
  kouhiSaid: 'kobun.noble.kouhiSaid',          // 宮仕えの道でお祝いを言った后妃の名 (JSON 配列。teacherPromotionsJosei.ts)
  sugata: 'kobun.noble.sugata',                // 姿 (tenjo=殿上の道/miyazukae=宮仕えの道。選ぶまでは無し。lib/sugata.ts)
  portraitTone: 'kobun.noble.portraitTone',   // 絵の雰囲気 (yuru=ゆるり/pop=いろどり/sharp=しっとり/miyabi=みやび。自分の肖像と先生の絵)
  chatTeacher: 'kobun.chat.teacher',           // 単語クイズの答え合わせの先生 (sei/murasaki/michizane/tsurayuki/teika/komachi/izumi/koshikibu/ukyo/narihira)
  unlockedTeachers: 'kobun.chat.unlockedTeachers', // 教材をクリアして手に入れた先生 (JSON の配列。kaguya ほか。workTeachers.ts)
  readtestCleared: 'kobun.readtest.cleared', // 読解テストで8割以上を取った分類 ({ 教材ID: 分類ID[] }。全部そろうと教材の先生が手に入る。readingClear.ts)
  teacherBond: 'kobun.teacher.bond',         // 先生との親しさ: 先生ごとの日数・問題数・一言を言い終えた段（口調の7段。lib/teacherBond.ts）
  chatBackground: 'kobun.chat.background',   // 単語クイズ画面の和柄 (seigaiha/shippo/asanoha/kikko/ichimatsu/uroko/yagasuri)
  chatBackgroundColor: 'kobun.chat.backgroundColor', // 和柄の色 (kinari/sakura/wakatake/sora/yamabuki/fuji)
  reiwaTheme: 'kobun.reiwaTheme',                       // 令和テーマ
  characterTheme: 'kobun-tan:dashboard-character-theme', // 庭/装束
  wordRange: 'kobun-wordRange',
  polysemyRange: 'kobun-polysemyRange',
  wordQuizType: 'kobun-wordQuizType',
  polysemyQuizType: 'kobun-polysemyQuizType',
  wordNumQuestions: 'kobun-wordNumQuestions',
  polysemyNumQuestions: 'kobun-polysemyNumQuestions',
  currentMode: 'kobun-currentMode',
  categoryFilter: 'kobun-categoryFilter', // 2026-11-16 から書かない（App.tsx が起動時に消す）

  // === ID / フラグ ===
  anonId: 'anonId',                              // legacy 匿名 ID (auth.uid 移行後は削除されてる)
  anonIdMigrated: 'anonId_migrated',            // 移行完了フラグ
  fullAccess: 'kobun:full-access',
  nanoCoach: 'kobun:nano-coach',
  cohort: 'kobun:cohort',                        // 所属コホート (学年・学校・クラス別教材セット)
  guest: 'kobun.guest',                          // お試し（ゲスト）の端末の印。?guest=1 で付く（lib/guest.ts）
} as const;

/** 書き出さない・読み込まない鍵。サーバーから読み直せる控えで、同じ学校のほかの人の表示が入る */
export const NOT_EXPORTED_KEYS: readonly string[] = [STORAGE_KEYS.rankingBoardCache, STORAGE_KEYS.rankingHomeSummary];

// Export/Import で扱うキー一覧 (上記 STORAGE_KEYS の値のうち、NOT_EXPORTED_KEYS のほか全部)
export const EXPORTABLE_KEYS: readonly string[] = Object.values(STORAGE_KEYS).filter((k) => !NOT_EXPORTED_KEYS.includes(k));
