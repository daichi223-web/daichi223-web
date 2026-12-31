// /teacher の入口でどの画面を開くか（2026-12-22）。通信しない純関数だけを置く（テストで読み込めるように）。

/** ログイン中のアカウントが先生用か、扱える学校（cohort）はどこか */
export type StaffStatus = {
  /** 先生のメール（@spec.ed.jp）でログインしている */
  teacher: boolean;
  /** 扱える学校。権限が無い・先生用でないときは null */
  cohort: string | null;
  email: string | null;
  /** 全校の管理者（表 staff_owners）。自分のアカウントのまま全校の画面に入れる */
  owner?: boolean;
  /** アカウントか権限を問い合わせられなかった */
  failed?: boolean;
};

/** /teacher で開く画面。ownerAccount＝自分のアカウントで入る全校の画面。invite＝先生用のアカウントだが招待をまだ受け取っていない（共通のログインは出さない） */
export type TeacherEntry = 'owner' | 'ownerAccount' | 'denied' | 'invite' | { cohort: string };

/**
 * /teacher の入口の決め方。
 * - 全校の管理者のアカウント → 全校の画面（共通の ID は要らない。2026-12-31）
 * - 招待を受け取った先生 → その学校の画面
 * - /account から来た（?staff=1）のに権限が無い → 開けない
 * - 問い合わせに失敗した → もう一度の案内（下に全校の担当の人のログインへの小さな入口）
 * - 先生用のアカウントで、全校のログインが残っていない → 招待が要るという案内（2026-12-22 ユーザー指示。
 *   共通の教員ログインを出すと、ほかの学校の先生が全校の画面に入ってしまう）
 * - それ以外（ログインしていない・生徒のアカウント・全校のログインが残っている）→ 全校の画面（ログインの欄）
 */
export function teacherEntryOf(st: StaffStatus | null, o: { asStaff: boolean; adminSession: boolean }): TeacherEntry {
  if (st?.owner) return 'ownerAccount';
  if (st?.cohort) return { cohort: st.cohort };
  if (o.asStaff) return 'denied';
  if (st?.failed) return 'invite';
  if (st?.teacher && !o.adminSession) return 'invite';
  return 'owner';
}
