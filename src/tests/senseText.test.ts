import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import drills from '../../public/hyougen/drills.json';
import { SenseAnswerGuide } from '../components/quiz/SenseAnswerGuide';
import type { Word } from '../types';
import slimJson from '../data/kobunQ.v2.slim.json';
import { grammarNote, listSense, optionSense, trapWord } from '../lib/senseText';

const slim = slimJson as unknown as Array<{ qid: string; senseNorm?: string; trap?: { modern: string } }>;

describe('senseText（（ ）の編集用の補足を画面に出さない）', () => {
  it('前と続きの（ ）は文に溶かし、補足は外し、文法の名前は一覧にだけ残す', () => {
    const cases: [string, string, string][] = [
      ['（心が）移る', '心が移る', '心が移る'],
      ['まったく（〜ない）', 'まったく〜ない', 'まったく〜ない'],
      ['とても（程度）', 'とても', 'とても'],
      ['お仕えする（謙譲・本動詞）', 'お仕えする（謙譲・本動詞）', 'お仕えする'],
      ['いらっしゃる（本動詞・活用違い）', 'いらっしゃる（本動詞）', 'いらっしゃる'],
      ['おっしゃる（のたまはす・最高敬語）', 'おっしゃる（最高敬語）', 'おっしゃる'],
      ['しみじみと心打たれる', 'しみじみと心打たれる', 'しみじみと心打たれる'],
    ];
    for (const [norm, list, option] of cases) expect([listSense(norm), optionSense(norm)]).toEqual([list, option]);
    expect(trapWord('驚く（びっくりする）')).toBe('驚く');
  });
  it('全部の意味と現代語の罠で、（ ）の補足が残らず、空にならない', () => {
    for (const w of slim) {
      const norm = w.senseNorm ?? '';
      if (!norm) continue;
      expect(optionSense(norm), w.qid).toMatch(/^[^（()）]*[^（()）〜～]+[^（()）]*$/);
      const note = listSense(norm).match(/（([^（）]*)）/)?.[1];
      if (note) expect(grammarNote(note), w.qid).toBe(note);
      if (w.trap) expect(trapWord(w.trap.modern), w.qid).toMatch(/^[^（()）]+$/);
    }
  });
  it('記述の正解欄は、文法の名前と続きの言い方だけを添える', () => {
    const shown = (qid: string) => renderToStaticMarkup(createElement(SenseAnswerGuide, { word: slim.find((w) => w.qid === qid) as unknown as Word })).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
    expect(shown('336-2')).toBe('|少しも|「〜ない」と続く|');
    expect(shown('165-1')).toBe('|お仕えする|謙譲・本動詞|');
    expect(shown('14-1')).toBe('|とても|');
    expect(shown('52-2')).toBe('|（心が）|移る|（ ）の中は書かなくてよい|');
  });
  it('表現のクイズの選択肢の（ ）は、用語に訳を添えたものだけ', () => {
    for (const d of drills) for (const c of d.choices) if (/[（）]/.test(c)) expect(c, d.id).toMatch(/^[一-龠・]+（[^（）]*〜[^（）]*）$/);
  });
});
