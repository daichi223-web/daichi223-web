// 教員画面の API 束ね口。
//
// Vercel Hobby は Serverless Function 12本が上限のため、7本あった教員用エンドポイントを
// この1本に集約する。中身は元のハンドラをそのまま（api/_teacher_*.ts）呼ぶだけで、
// 認可（requireStaff。学校の先生にも開くものは requireScope）・メソッド判定・入出力はいずれも各ハンドラ側の実装を変えていない。
//
// 呼び方:
//   GET  /api/teacher?action=listRecentAnswers&limit=50
//   POST /api/teacher?action=overrideAnswer     body: { answerId, result }
// action は query（cron から使う）と body の両方を受ける。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import aggregateCandidates from "./_teacher_aggregateCandidates.js";
import exportCandidatesJSON from "./_teacher_exportCandidatesJSON.js";
import listCandidates from "./_teacher_listCandidates.js";
import listRecentAnswers from "./_teacher_listRecentAnswers.js";
import overrideAnswer from "./_teacher_overrideAnswer.js";
import upsertOverride from "./_teacher_upsertOverride.js";
import { getQuizRange, setQuizRange } from "./_teacher_quizRange.js";
import { listHomeworks, setHomework, homeworkProgress } from "./_teacher_homework.js";
import usageData from "./_teacher_usageData.js";
import usageAreas from "./_teacher_usageAreas.js";
import usageStumbles from "./_teacher_usageStumbles.js";
import usageWritingAnswers from "./_teacher_usageWritingAnswers.js";
import { listFeedback, setFeedbackStatus } from "./_teacher_feedback.js";
import { listRankingMembers, setRankingHidden, resetRankingNickname } from "./_teacher_ranking.js";
import { listStaff, createStaffInvite, revokeStaffInvite, setStaffActive, staffMe, acceptStaffInvite } from "./_teacher_staff.js";
import { isSchoolCall } from "./_staffAccess.js";
import { guestLogin, guestCheck, getGuestAccess, setGuestAccess } from "./_guest.js";
import aruku from "./_teacher_aruku.js";

type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown> | unknown;

const ROUTES: Record<string, Handler> = {
  aggregateCandidates,
  exportCandidatesJSON,
  listCandidates,
  listRecentAnswers,
  overrideAnswer,
  upsertOverride,
  getQuizRange,
  setQuizRange,
  // 宿題（学校ごとに出し、組ごとに進み具合を見る）。api/_teacher_homework.ts
  listHomeworks,
  setHomework,
  homeworkProgress,
  usageData,
  usageAreas,
  usageStumbles,
  usageWritingAnswers,
  // まちがい・要望（生徒が全ページ下部から送ったもの）。api/_teacher_feedback.ts
  listFeedback,
  setFeedbackStatus,
  // ランキング（出世争い）の参加者の一覧と、先生による非表示。api/_teacher_ranking.ts
  listRankingMembers,
  setRankingHidden,
  resetRankingNickname,
  // お試し（ゲスト）のパスワード。guestLogin・guestCheck は認証不要、残り2つは教員のみ（api/_guest.ts）
  guestLogin,
  guestCheck,
  getGuestAccess,
  setGuestAccess,
  // ほかの学校の先生の招待・一覧・停止。staffMe・acceptStaffInvite は先生本人、残りは全校の人だけ（api/_teacher_staff.ts）
  listStaff,
  createStaffInvite,
  revokeStaffInvite,
  setStaffActive,
  staffMe,
  acceptStaffInvite,
  // 先生だけが見られる「清涼殿・東三条殿を歩く」（api/_teacher_aruku.ts）
  aruku,
};

/**
 * 学校の先生（x-staff-token）が呼べる操作。ここに無いものは、ハンドラを呼ばずに断る。
 * 足すときは、そのハンドラが requireScope を使い、自分の学校の分だけを扱うことを確かめる（src/tests/staffAccess.test.ts）。
 */
export const SCHOOL_ACTIONS: ReadonlySet<string> = new Set([
  "usageAreas",
  "usageStumbles",
  "usageWritingAnswers",
  "listRankingMembers",
  "setRankingHidden",
  "resetRankingNickname",
  "getQuizRange",
  "setQuizRange",
  "listHomeworks",
  "setHomework",
  "homeworkProgress",
  "staffMe",
  "acceptStaffInvite",
  "aruku",
]);
export const ACTIONS = Object.keys(ROUTES);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const fromQuery = typeof req.query.action === "string" ? req.query.action : undefined;
  const fromBody = (req.body as { action?: string } | undefined)?.action;
  const action = fromQuery ?? fromBody;

  if (!action) return res.status(400).json({ error: "action required" });
  const route = ACTIONS.includes(action) ? ROUTES[action] : undefined;
  if (!route) return res.status(404).json({ error: `unknown action: ${action}` });
  if (isSchoolCall(req) && !SCHOOL_ACTIONS.has(action)) return res.status(403).json({ error: "PERMISSION_DENIED" });

  return await route(req, res);
}
