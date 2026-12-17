-- 031: 出家した人の修行の進み（2026-12-17 ユーザー指示「だれがどんな修行をしているかは教員側で見たい」）
--
-- 出家した生徒は、次の段に上がるたびに修行（安居・竪義・読経・写経）を1つ自分で選んでやり遂げる（端末の src/lib/gyo.ts）。
-- 端末は、進みが変わったときだけ api/ranking.ts の action "shugyo" で送る。前の控えとの合わせ方は _rankingInput.ts の mergeShugyo。
-- 使う所＝教員の「みんなの頑張り」タブの「出家」の表と、本人のほかの端末（続きから始める）。
-- 中身＝{rev, cur, prog, goal, ok, day, dayN, done:{ango,ryugi,dokkyo,shakyo,mae}}（進みの番号・いまの修行・進み・最後に答えた日とその日の
-- 問題数・やり遂げた数。src/lib/gyo.ts の GyoReport）。答えの中身は持たない。
-- 列を足すだけ。今ある行は null のまま（出家している人の分は、本人が次に開いたときに api が作る）。

alter table ranking_members add column if not exists shugyo jsonb;
alter table ranking_members add column if not exists shugyo_at timestamptz;

notify pgrst, 'reload schema';
