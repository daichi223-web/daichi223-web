import { describe, expect, it } from 'vitest';
import { teacherEntryOf, type StaffStatus } from '../lib/teacherEntry';

const teacher = (cohort: string | null, failed = false): StaffStatus => ({ teacher: true, cohort, email: 't@spec.ed.jp', ...(failed ? { failed } : {}) });
const student: StaffStatus = { teacher: false, cohort: null, email: 's@st.spec.ed.jp' };
const none = { asStaff: false, adminSession: false };

describe('teacherEntryOf（/teacher の入口）', () => {
  it('招待を受け取った先生は、その学校の画面', () => {
    expect(teacherEntryOf(teacher('nishi'), none)).toEqual({ cohort: 'nishi' });
    expect(teacherEntryOf(teacher('nishi'), { asStaff: true, adminSession: true })).toEqual({ cohort: 'nishi' });
  });

  it('全校の管理者のアカウントは、共通のログインが無くても全校の画面', () => {
    for (const asStaff of [true, false]) for (const cohort of [null, 'nishi']) expect(teacherEntryOf({ ...teacher(cohort), owner: true }, { asStaff, adminSession: false })).toBe('ownerAccount');
  });

  it('招待の無い先生用のアカウントには、共通のログインではなく招待の案内を出す', () => {
    expect(teacherEntryOf(teacher(null), none)).toBe('invite');
    expect(teacherEntryOf(teacher(null, true), none)).toBe('invite');
  });

  it('アカウントを確かめられなかったときは、共通のログインではなく、もう一度の案内', () => {
    expect(teacherEntryOf({ teacher: false, cohort: null, email: null, failed: true }, none)).toBe('invite');
    expect(teacherEntryOf({ teacher: false, cohort: null, email: null, failed: true }, { asStaff: true, adminSession: false })).toBe('denied');
  });

  it('全校のログインが残っている端末は、先生用のアカウントでも全校の画面', () => {
    expect(teacherEntryOf(teacher(null), { asStaff: false, adminSession: true })).toBe('owner');
  });

  it('/account から来て権限が無いときは開けない（今までどおり）', () => {
    expect(teacherEntryOf(teacher(null), { asStaff: true, adminSession: false })).toBe('denied');
    expect(teacherEntryOf(student, { asStaff: true, adminSession: false })).toBe('denied');
    expect(teacherEntryOf(null, { asStaff: true, adminSession: false })).toBe('denied');
  });

  it('ログインしていない・生徒のアカウント・問い合わせの失敗は、今までどおり共通のログイン', () => {
    expect(teacherEntryOf(null, none)).toBe('owner');
    expect(teacherEntryOf(student, none)).toBe('owner');
    expect(teacherEntryOf({ teacher: false, cohort: null, email: null }, none)).toBe('owner');
  });
});
