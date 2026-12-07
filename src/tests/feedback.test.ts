import { describe, it, expect, beforeEach } from 'vitest';
import {
  showsFeedbackLink, setFeedbackContext, clearFeedbackContext, getFeedbackContext, describeContext,
} from '../lib/feedback';
import { validateFeedback, cleanContext, isValidPage, senderLabel } from '../../api/_feedbackInput';

describe('showsFeedbackLink', () => {
  it('ふつうのページには出す', () => {
    for (const p of ['/', '/read', '/read/grammar', '/read/texts/abc123', '/read/texts/abc123/guide', '/read/texts/abc123/test', '/vocab', '/word/あり', '/kanni', '/garden'])
      expect(showsFeedbackLink(p), p).toBe(true);
  });
  it('教員・登録・お試しの入口・認証・採点・印刷には出さない', () => {
    for (const p of ['/teacher', '/account', '/guest', '/auth/callback', '/test-grading', '/read/texts/abc123/print', '/read/texts/abc123/print/'])
      expect(showsFeedbackLink(p), p).toBe(false);
  });
});

describe('いま画面に出ているものの登録', () => {
  beforeEach(() => clearFeedbackContext(Object.keys(getFeedbackContext()) as never[]));
  it('足して、鍵を指定して消せる', () => {
    setFeedbackContext({ screen: 'word-quiz', qid: 'q1', wordNo: 12 });
    setFeedbackContext({ lemma: 'あはれ' });
    expect(getFeedbackContext()).toEqual({ screen: 'word-quiz', qid: 'q1', wordNo: 12, lemma: 'あはれ' });
    clearFeedbackContext(['qid', 'lemma']);
    expect(getFeedbackContext()).toEqual({ screen: 'word-quiz', wordNo: 12 });
  });
  it('返す値を書き換えても本体は変わらない', () => {
    setFeedbackContext({ screen: 'a' });
    getFeedbackContext().screen = 'zzz';
    expect(getFeedbackContext().screen).toBe('a');
  });
});

describe('サーバ側の入力検査', () => {
  const ok = { kind: 'mistake', body: ' 訳がおかしい ', page: '/read/texts/x?layer=2#t=s1', context: { screen: 'word-quiz' } };
  it('正しい入力は整えて通る（本文は trim）', () => {
    const r = validateFeedback(ok);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.body).toBe('訳がおかしい');
  });
  it('種類は3種だけ', () => {
    for (const k of ['mistake', 'request', 'other']) expect(validateFeedback({ ...ok, kind: k }).ok).toBe(true);
    expect(validateFeedback({ ...ok, kind: 'spam' }).ok).toBe(false);
    expect(validateFeedback({ ...ok, kind: undefined }).ok).toBe(false);
  });
  it('本文は trim して 1〜1000字', () => {
    expect(validateFeedback({ ...ok, body: '   ' }).ok).toBe(false);
    expect(validateFeedback({ ...ok, body: 'あ'.repeat(1000) }).ok).toBe(true);
    expect(validateFeedback({ ...ok, body: 'あ'.repeat(1001) }).ok).toBe(false);
    expect(validateFeedback({ ...ok, body: 5 }).ok).toBe(false);
  });
  it('page は / で始まり、// で始まらず、300字以内', () => {
    expect(isValidPage('/')).toBe(true);
    expect(isValidPage('//evil.example')).toBe(false);
    expect(isValidPage('https://evil.example/')).toBe(false);
    expect(isValidPage('read')).toBe(false);
    expect(isValidPage('/' + 'a'.repeat(299))).toBe(true);
    expect(isValidPage('/' + 'a'.repeat(300))).toBe(false);
    expect(isValidPage(123)).toBe(false);
  });
  it('context は決まった鍵だけ拾い直す', () => {
    const c = cleanContext({
      screen: 'word-quiz', qid: 'q1', lemma: 'あり', wordNo: 3, quizType: 'auto', topicId: 't', drillId: 'd', level: 2, textId: 'x',
      evil: 'x', __proto__: { a: 1 },
    });
    expect(Object.keys(c).sort()).toEqual(['drillId', 'lemma', 'level', 'qid', 'quizType', 'screen', 'textId', 'topicId', 'wordNo']);
  });
  it('context の値は100字以内の文字列か有限の数だけ', () => {
    const c = cleanContext({ screen: 'a'.repeat(101), qid: 'ok', wordNo: NaN, level: Infinity, lemma: { a: 1 }, textId: ['x'], topicId: '', drillId: 7 });
    expect(c).toEqual({ qid: 'ok', drillId: 7 });
  });
  it('context が配列・文字列・null でも空になる', () => {
    expect(cleanContext(null)).toEqual({});
    expect(cleanContext('x')).toEqual({});
    expect(cleanContext([1])).toEqual({});
    const r = validateFeedback({ ...ok, context: undefined });
    expect(r.ok && r.value.context).toEqual({});
  });
});

describe('教員画面の表示用', () => {
  it('送信者：お試し・教員・年組番・不明', () => {
    expect(senderLabel(true, undefined)).toBe('お試し');
    expect(senderLabel(false, undefined)).toBe('不明');
    expect(senderLabel(false, { school: 'KU', grade: null, cls: null, num: null })).toBe('教員');
    expect(senderLabel(false, { school: 'KU', grade: 1, cls: 3, num: 12 })).toBe('KU 1年3組12番');
  });
  it('添えられた情報を1行にする', () => {
    expect(describeContext({})).toBe('');
    expect(describeContext({ screen: 'word-quiz', wordNo: 12, lemma: 'あはれ', qid: 'q1' })).toBe('単語クイズ / No.12 あはれ / qid q1');
    expect(describeContext({ screen: 'grammar-drill', topicId: 'jodoshi-mu', drillId: 'jodoshi-mu-01', level: 2 })).toContain('Lv2');
  });
});
