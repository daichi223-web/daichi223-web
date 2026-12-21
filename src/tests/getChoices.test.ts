import { describe, it, expect, vi } from 'vitest';

// API ハンドラが読み込むサーバ用の接続は、純粋関数の検査には要らない
vi.mock('../../api/_supabaseAdmin.js', () => ({ supabaseAdmin: {} }));

import { buildChoices, type QRow } from '../../api/getChoices';
import { indexByLemma, isSameLemma, isSameMeaning, siblingSenseClash, trapOverlapsHeadword } from '../lib/senseEquivalence';
import { isOverlapPair } from '../lib/senseOverlap';
import { trapsOf } from '../lib/quiz/modernTraps';
import slimJson from '../data/kobunQ.v2.slim.json';

const slim = slimJson as unknown as (QRow & { group: number })[];
const qmap = new Map<string, QRow>(slim.map((w) => [w.qid, w]));
const byLemma = indexByLemma(slim);
const seeded = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const build = (w: QRow, mode: string, rng: () => number) =>
  buildChoices({ correct: w, qmap, candidateRows: [], traps: [], excludeQids: [], mode, rng }).choices;

describe('buildChoices（API の選択肢）', () => {
  it('意味が2つ以上ある語は、全件で4つそろう（word-meaning）', () => {
    const rng = seeded(11);
    for (const [, meanings] of byLemma) {
      if (meanings.length < 2) continue;
      for (const w of meanings) expect(build(w, 'word-meaning', rng), w.qid).toHaveLength(4);
    }
  });

  // 意味が2つ以上ある語は「この語の意味を選ぶ」でも例文を最初から出す（WordQuizContent の contextRequired）ので、
  // どちらの形式でも同じ語の別の意味を1つ入れて、例文で区別させる
  it('word-meaning・sentence-meaning とも、同じ語の別の意味を1つ入れる', () => {
    const w = qmap.get('1-1')!; // おどろく（気づく／目を覚ます）
    for (const mode of ['word-meaning', 'sentence-meaning']) {
      const choices = build(w, mode, seeded(12));
      expect(choices.some((c) => c.qid !== w.qid && c.lemma === w.lemma), mode).toBe(true);
    }
  });

  it('ランダム枠は番号が前後10以内の語から先に選ぶ', () => {
    const rng = seeded(13);
    for (const w of slim.filter((_, i) => i % 7 === 0)) {
      for (const c of build(w, 'word-reverse', rng)) {
        expect(Math.abs((qmap.get(c.qid) as unknown as { group: number }).group - w.group), `${w.qid}→${c.qid}`).toBeLessThanOrEqual(10);
      }
    }
  });

  it('正解の位置がほぼ均等（偏ったシャッフルを使っていない）', () => {
    const rng = seeded(14);
    const w = qmap.get('50-1')!;
    const counts = [0, 0, 0, 0];
    const N = 4000;
    for (let i = 0; i < N; i++) counts[build(w, 'word-meaning', rng).findIndex((c) => c.qid === w.qid)]++;
    for (const c of counts) expect(Math.abs(c / N - 0.25)).toBeLessThan(0.04);
  });
});

// 2026-12-22 別の語から取る誤答は、正解の語のほかの意味とも照らす（生徒の報告：ものす 67-3「来る」に、わたる 64-4「いらっしゃる」が
// 出ていた。ものすには 67-6「いらっしゃる」がある。9回出て6回選ばれた）
describe('buildChoices：別の語の誤答が、正解の語のほかの意味と同じ意味にならない', () => {
  const SENSE_MODES = ['word-meaning', 'sentence-meaning'];
  const buildT = (w: QRow, mode: string, rng: () => number) =>
    buildChoices({ correct: w, qmap, candidateRows: [], traps: trapsOf(w.lemma ?? ''), excludeQids: [], mode, rng }).choices;

  it('ものす 67-3 に、わたる 64-4「いらっしゃる」を出さない（種を変えて200回）', () => {
    const w = qmap.get('67-3')!;
    for (let seed = 0; seed < 100; seed++) {
      for (const mode of SENSE_MODES) {
        expect(buildT(w, mode, seeded(seed)).map((c) => c.qid), `${mode} seed=${seed}`).not.toContain('64-4');
      }
    }
  });

  it('全データ・全意味・5つの種：4つそろい、重ならず、別の語の誤答はその語のどの意味とも同じ意味でない', () => {
    const bad: string[] = [];
    for (const w of slim) {
      for (const mode of SENSE_MODES) {
        for (const seed of [1, 2, 3, 4, 5]) {
          const choices = buildT(w, mode, seeded(seed * 1000 + Number(w.group)));
          const qids = choices.map((c) => c.qid);
          if (choices.length !== 4 || new Set(qids).size !== 4 || !qids.includes(w.qid)) {
            bad.push(`${w.qid} ${mode} ${seed}: ${qids.join(',')}`);
            continue;
          }
          for (const c of choices) {
            if (c.qid === w.qid || c.qid.startsWith('trap:') || isSameLemma(c, w)) continue;
            const clash = siblingSenseClash(c, w, byLemma);
            if (clash) bad.push(`${w.qid} ${mode} ← ${c.qid} ≒ ${clash.qid}`);
          }
        }
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it('siblingSenseClash は、その語のほかの意味と同じ意味・重なる組の表で組の意味を拾う', () => {
    const w = qmap.get('67-3')!;
    expect(siblingSenseClash(qmap.get('64-4')!, w, byLemma)?.qid).toBe('67-6');
    // 同じ語の意味そのものは対象外（同じ語の別の意味を誤答に入れるかは別に決める）
    expect(siblingSenseClash(qmap.get('67-6')!, w, byLemma)).toBeUndefined();
    // 拾ったものは、同じ意味か重なる組のどちらか
    for (const x of slim.slice(0, 120)) {
      const hit = siblingSenseClash(x, w, byLemma);
      if (hit) expect(isSameMeaning(x, hit) || isOverlapPair(x.qid, hit.qid), x.qid).toBe(true);
    }
  });

  it('現代語の罠は、正解の語の本当の意味と同じ言葉なら出さない（つれなし 89-1 の罠「冷淡だ」＝89-2）', () => {
    const w = qmap.get('89-1')!;
    expect(trapOverlapsHeadword('冷淡だ・よそよそしい', w, byLemma)).toBe(true);
    for (let seed = 0; seed < 50; seed++) {
      expect(buildT(w, 'word-meaning', seeded(seed)).some((c) => c.qid.startsWith('trap:')), `seed=${seed}`).toBe(false);
    }
  });
});
