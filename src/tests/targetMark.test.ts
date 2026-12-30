import { describe, it, expect } from 'vitest';
import { cueSpansOf, findInflectedSpan, resolveTargetSpans, splitBySpans, NO_MATCH_QIDS, type Span } from '../lib/targetMark';
import type { Word } from '../types';
import slimJson from '../data/kobunQ.v2.slim.json';
import corpusJson from '../../public/corpus-examples.json';
import v2Json from '../data/kobunQ.v2.json';

// 実データ（kobunQ.v2.slim）。mark は scripts/build-kobunq-slim.py が jpBlank との差分から生成する。
type SlimWord = Pick<Word, 'qid' | 'lemma' | 'pos' | 'examples'>;
const slim = slimJson as unknown as SlimWord[];
const byQid = (qid: string): SlimWord => {
  const w = slim.find((x) => x.qid === qid);
  if (!w) throw new Error(`qid ${qid} が slim に無い`);
  return w;
};
const cut = (text: string, spans: Span[]) => spans.map(([s, n]) => text.slice(s, s + n));

describe('splitBySpans', () => {
  it('範囲が無ければ全文を1つで返す', () => {
    expect(splitBySpans('夢なりけり', [])).toEqual([{ text: '夢なりけり', marked: false }]);
  });

  it('先頭・末尾の範囲', () => {
    expect(splitBySpans('おどろきて見れば', [[0, 4]])).toEqual([
      { text: 'おどろき', marked: true },
      { text: 'て見れば', marked: false },
    ]);
    expect(splitBySpans('山見ゆ', [[1, 2]])).toEqual([
      { text: '山', marked: false },
      { text: '見ゆ', marked: true },
    ]);
  });

  it('複数範囲は全部に印を付ける（順不同でも昇順に直す）', () => {
    expect(splitBySpans('えあはず。', [[3, 1], [0, 1]])).toEqual([
      { text: 'え', marked: true },
      { text: 'あは', marked: false },
      { text: 'ず', marked: true },
      { text: '。', marked: false },
    ]);
  });

  it('範囲外・重なり・長さ0は捨てる', () => {
    expect(splitBySpans('あいうえお', [[1, 2], [2, 2], [4, 5], [-1, 2], [3, 0]])).toEqual([
      { text: 'あ', marked: false },
      { text: 'いう', marked: true },
      { text: 'えお', marked: false },
    ]);
  });
});

describe('findInflectedSpan', () => {
  it('動詞は語幹＋同じ行の1字。ウ段＋「る／れ」は含める', () => {
    expect(cut('おどろきて涙をおとす（源氏物語）', [findInflectedSpan('おどろきて涙をおとす（源氏物語）', 'おどろく', '動詞')!])).toEqual(['おどろき']);
    expect(cut('めでたうおぼゆるに（源氏物語）', [findInflectedSpan('めでたうおぼゆるに（源氏物語）', 'おぼゆ', '動詞')!])).toEqual(['おぼゆる']);
    expect(cut('いたはしうこそおぼゆれ', [findInflectedSpan('いたはしうこそおぼゆれ', 'おぼゆ', '動詞')!])).toEqual(['おぼゆれ']);
  });

  it('形容詞はシク活用の語尾まで伸ばす。形容動詞は語幹＋語尾', () => {
    const a = '野分のまたの日こそ、いみじうあはれにをかしけれ（枕草子）';
    expect(cut(a, [findInflectedSpan(a, 'をかし', '形容詞')!])).toEqual(['をかしけれ']);
    expect(cut(a, [findInflectedSpan(a, 'いみじ', '形容詞')!])).toEqual(['いみじう']);
    expect(cut('散ればこそいとど桜はめでたけれ', [findInflectedSpan('散ればこそいとど桜はめでたけれ', 'めでたし', '形容詞')!])).toEqual(['めでたけれ']);
    expect(cut('おろかに思さるるにやあらむ', [findInflectedSpan('おろかに思さるるにやあらむ', 'おろかなり', '形容動詞')!])).toEqual(['おろかに']);
  });

  it('併記と「～」入りの見出し語は分解して試す', () => {
    expect(cut('などかくは仰せらるる。', [findInflectedSpan('などかくは仰せらるる。', 'など・などか', '副詞')!])).toEqual(['などか']);
    expect(cut('人目しげければ、えあはず。', [findInflectedSpan('人目しげければ、えあはず。', 'え～打消', '副詞')!])).toEqual(['え']);
    expect(cut('言忌みもしあへず。', [findInflectedSpan('言忌みもしあへず。', '～あへず', '連体詞・連語')!])).toEqual(['あへず']);
  });

  it('語幹が1文字以下の語は活用照合をしない（完全一致は可）', () => {
    expect(findInflectedSpan('よき人はあやしきことを語らず。', 'よし', '形容詞')).toBeNull();
    expect(findInflectedSpan('男、縁にのぼりてゐぬ。', 'ゐる', '動詞')).toBeNull();
    expect(findInflectedSpan('尼になる（源氏物語）', 'なる', '動詞')).toEqual([2, 2]);
  });

  it('名詞・副詞は完全一致のみ。末尾の出典括弧の中には当てない', () => {
    expect(findInflectedSpan('つひに本意のごとくあひにけり。', 'ほい', '名詞')).toBeNull();
    expect(findInflectedSpan('昔、男ありけり（伊勢物語）', 'ものがたり', '名詞')).toBeNull();
    expect(findInflectedSpan('昔の人のこと（伊勢ものがたり）', 'ものがたり', '名詞')).toBeNull();
  });
});

describe('resolveTargetSpans', () => {
  it('データの位置を優先する（活用した形のまま）', () => {
    const w = byQid('1-1');
    const jp = w.examples[0].jp;
    expect(jp).toBe('秋来ぬと目にはさやかに見えねども風の音にぞおどろかれぬる（古今和歌集）');
    const r = resolveTargetSpans(jp, w);
    expect(r.source).toBe('data');
    expect(r.spans).toEqual([[21, 4]]);
    expect(cut(jp, r.spans)).toEqual(['おどろか']);
  });

  it('呼応の語は2つの範囲を返す', () => {
    const w = byQid('47-1');
    const jp = w.examples[1].jp;
    expect(jp).toBe('人目しげければ、えあはず。（伊勢物語）');
    const r = resolveTargetSpans(jp, w);
    expect(r.source).toBe('data');
    expect(cut(jp, r.spans)).toEqual(['え', 'ず']);
  });

  it('データに無い例文は活用照合で決める', () => {
    const jp = 'おどろきて見れば、夢なりけり（更級日記）';
    const r = resolveTargetSpans(jp, byQid('1-1'));
    expect(r).toEqual({ spans: [[0, 4]], source: 'match' });
  });

  it('どちらも無ければ印なし', () => {
    expect(resolveTargetSpans('海の中にはつかに山見ゆ（竹取物語）', byQid('7-1'))).toEqual({ spans: [], source: 'none' });
    expect(resolveTargetSpans('', byQid('1-1'))).toEqual({ spans: [], source: 'none' });
  });

  it('除外表の語は照合での印を付けない（データの位置は使う）', () => {
    const w = byQid('48-1');
    expect(NO_MATCH_QIDS.has('48-1')).toBe(true);
    expect(resolveTargetSpans('身も亡びなむ、かくなせそ（伊勢物語）', w).source).toBe('none');
    const jp = w.examples[0].jp;
    expect(resolveTargetSpans(jp, w).source).toBe('data');
  });

  it('明示の位置（例文に付いてきた mark）を最優先する', () => {
    const w = byQid('1-1');
    const jp = w.examples[0].jp; // slim の mark は [[21, 4]]
    expect(resolveTargetSpans(jp, w, [[0, 2]])).toEqual({ spans: [[0, 2]], source: 'data' });
    // 照合で当たる文でも明示の位置が勝つ
    const jp2 = 'おどろきて見れば、夢なりけり（更級日記）';
    expect(resolveTargetSpans(jp2, w, [[9, 1], [5, 2]])).toEqual({ spans: [[9, 1], [5, 2]], source: 'data' });
    // 除外表の語でも明示の位置は使う
    expect(resolveTargetSpans('身も亡びなむ、かくなせそ（伊勢物語）', byQid('48-1'), [[9, 1], [11, 1]]).source).toBe('data');
  });

  it('明示の位置が文に収まらなければ使わず、次の順位へ進む', () => {
    const w = byQid('1-1');
    const jp = w.examples[0].jp;
    for (const bad of [[[0, 0]], [[-1, 2]], [[jp.length - 1, 2]], [[0, 3], [2, 2]], [[0.5, 1]]] as Span[][]) {
      expect(resolveTargetSpans(jp, w, bad)).toEqual({ spans: [[21, 4]], source: 'data' });
    }
    expect(resolveTargetSpans('おどろきて見れば', w, [[50, 1]])).toEqual({ spans: [[0, 4]], source: 'match' });
  });

  it('mark が空の配列なら「確かめたうえで印を付けない」（照合もしない。2026-10-25〜）', () => {
    const w = byQid('1-1');
    expect(resolveTargetSpans(w.examples[0].jp, w, [])).toEqual({ spans: [], source: 'none' });
    expect(resolveTargetSpans('おどろきて見れば', w, [])).toEqual({ spans: [], source: 'none' });
    const w2 = { ...w, examples: [{ jp: 'おどろきて見れば', translation: '', mark: [] as Span[] }] };
    expect(resolveTargetSpans('おどろきて見れば', w2)).toEqual({ spans: [], source: 'none' });
  });
});

// 空欄の無い例文（旧 kobunQ 由来）の mark。scripts/target_marks.py の decide_marks が
// 手の表 data/enrich/target-marks-manual.jsonl → 照合（候補が1か所のときだけ）で生成する（2026-10-25〜）。
describe('空欄の無い例文の mark', () => {
  it('漢字表記の活用形に印が付く（あふ「会ひ」）', () => {
    const w = byQid('8-2');
    const jp = w.examples[0].jp;
    expect(jp).toBe('すずろなるめを見ることと思ふに、修行者会ひたり。（伊勢物語）');
    const r = resolveTargetSpans(jp, w);
    expect(r.source).toBe('data');
    expect(cut(jp, r.spans)).toEqual(['会ひ']);
  });

  it('語幹1字の語・漢字1字の表記・呼応も位置が付く', () => {
    const pick = (qid: string, i = 0) => {
      const w = byQid(qid);
      const jp = w.examples[i].jp;
      return cut(jp, resolveTargetSpans(jp, w).spans);
    };
    expect(pick('354-2')).toEqual(['出で']); // 月の出でたるに
    expect(pick('355-1')).toEqual(['いひ']); // と人のいひければ
    expect(pick('299-2')).toEqual(['心']); // 旅の心を詠め
    expect(pick('181-3')).toEqual(['知る', '知ら']); // 知る知らぬ
    const w = byQid('48-1');
    const jp = w.examples.find((e) => e.jp.startsWith('身も亡びなむ'))!.jp;
    const r = resolveTargetSpans(jp, w);
    expect(r.spans).toEqual([[9, 1], [11, 1]]); // 「亡びなむ」の な ではなく「なせそ」の な・そ
  });

  it('単語帳の例文はすべて mark を持つ（空欄の差分か、空欄の無い例文の生成）', () => {
    const missing = slim.flatMap((w) => w.examples.filter((e) => !e.mark).map((e) => `${w.qid} ${e.jp}`));
    expect(missing).toEqual([]);
  });
});

// 実戦例文（public/corpus-examples.json）の mark。位置は scripts/build-corpus-examples.py が
// data/enrich/corpus-additions.jsonl の target（出現形）から計算する。形の検査は scripts/check-target-marks.py にもある。
type CorpusRow = { jp: string; translation: string; mark?: Span[] };
const corpus = corpusJson as unknown as Record<string, CorpusRow[]>;

describe('実戦例文の mark: 全件', () => {
  const rows = Object.entries(corpus).flatMap(([qid, rs]) => rs.map((r) => ({ qid, ...r })));
  const marked = rows.filter((r) => r.mark && r.mark.length > 0);

  it('mark はすべて例文の内側にあり、重ならず、そのまま印になる', () => {
    // 2026-10-06: 追加98件。2026-10-25: 教材由来の例文にも手の表と照合で位置を付けた（+667件）
    expect(marked.length).toBe(662); // 2026-11-06: 355-2「なよ竹のかぐや姫といふ」を本文と合わない用例として外した（data/enrich/example-denylist.jsonl）。同日 347-1 の sense を〔 最後に 〕にして「つひに」の割り当てが −1＋2、増えた2文（出典を確かめられない）は除外表へ（−2）。346-1 の sense を〔 たった 〕にして〈ちょうど〉の2文が外れた（−2）。2026-12-27: 11-1〔 満足する 〕に付いていた打消の3文（あかなくに・飽かざりし・あかず）を外し、11-2 に2文を足した（−1）。同日、全件を確かめ、別の意味・別の語の文、本文に無い文、同じ文の重なりを外した（−97）。2026-12-30: 349-2〔 まったく 〕の方丈記の1文を、「もっぱら」とも読めるので外した（−1）
    for (const r of marked) {
      const w = byQid(r.qid);
      const res = resolveTargetSpans(r.jp, w, r.mark);
      expect(res.source, `${r.qid} ${r.jp}`).toBe('data');
      expect(res.spans).toEqual(r.mark);
      const parts = splitBySpans(r.jp, r.mark!);
      expect(parts.filter((p) => p.marked).length).toBe(r.mark!.length);
      expect(parts.map((p) => p.text).join('')).toBe(r.jp);
    }
  });

  it('基本動詞の追加例文: 照合では前の「といふ」に付く 355-1-① が「いはく」に付く', () => {
    const r = corpus['355-1'].find((x) => x.jp.startsWith('それを見て、ある人のいはく'))!;
    const w = byQid('355-1');
    expect(cut(r.jp, resolveTargetSpans(r.jp, w).spans)).toEqual(['いふ']); // 位置なし（従来）
    expect(cut(r.jp, resolveTargetSpans(r.jp, w, r.mark).spans)).toEqual(['いはく']);
  });

  it('教材由来の例文: 漢字表記に印が付き、別の語に当たる文は印を付けない', () => {
    const find = (qid: string, head: string) => corpus[qid].find((x) => x.jp.startsWith(head))!;
    const a = find('7-1', '海の中にはつかに山見ゆ');
    expect(cut(a.jp, resolveTargetSpans(a.jp, byQid('7-1'), a.mark).spans)).toEqual(['見ゆ']);
    const b = find('34-1', 'つひに本意のごとく');
    expect(cut(b.jp, resolveTargetSpans(b.jp, byQid('34-1'), b.mark).spans)).toEqual(['本意']);
    // 「いと」＋「もの悲し」で、「いとも」の例文ではないので出題しない。印なしの指定なら、照合もしない
    const c = 'つれづれといともの悲しくておはしましければ（伊勢物語）';
    expect(corpus['338-1'].map((x) => x.jp)).not.toContain(c);
    expect(resolveTargetSpans(c, byQid('338-1'), [])).toEqual({ spans: [], source: 'none' });
  });
});

// 全件の回帰検査: データの位置（単一範囲）を正解として、活用照合が「別の場所」を指さないことを固定する。
// 2026-10-05 の実測（1,246 件）: 一致 869 / 短い 70 / 長い 1 / 内側 13 / 見つからない 291 / 別の場所 2
// 2026-10-05 単語データ修正（見出し語3語の綴り・第2例文のずれ直し）後の実測（1,245 件）:
//   一致 882 / 一部重なる 89（短い・長い・内側の内訳は数え直していない）/ 見つからない 271 / 別の場所 3
// 2026-10-06 単語データ修正・第2弾（第2例文の付け替え。別語の例文など5組を外した）後の実測（1,240 件）:
//   一致 882 / 一部重なる 86 / 見つからない 269 / 別の場所 3
describe('findInflectedSpan: 全件の回帰検査', () => {
  // 正解に使うのは空欄つき例文（jpBlank）の差分から作った位置だけ。2026-10-25 から空欄の無い例文にも
  // 照合・手の表で mark が付くが、照合と同じ規則で作った位置を正解にすると検査にならないので外す
  const blankKeys = new Set(
    (v2Json as unknown as { qid: string; examples: { jp: string; jpBlank?: string }[] }[]).flatMap((w) =>
      w.examples.filter((e) => e.jpBlank && /〔[\s　]*[〕\]]/.test(e.jpBlank)).map((e) => `${w.qid}\t${e.jp}`)
    )
  );
  // 正解の範囲と交わらない位置を返す既知の件
  //   211-1 さかし   …「さかしうて、まことにさかしき人」の手前の「さかしう」に当たる
  //   297-1 ことなり …「同じことなれども聞き耳ことなるもの」の手前の「ことなれ」（事なれ）に当たる
  //   297-2 ことなり …「まことにこと人」の「ことに」に当たる
  const KNOWN_ELSEWHERE = ['211-1', '297-1', '297-2'];

  it('正解と交わらない位置を返すのは既知の件だけ', () => {
    const count = { same: 0, overlap: 0, none: 0, elsewhere: 0 };
    const elsewhere: string[] = [];
    let total = 0;
    for (const w of slim) {
      for (const e of w.examples) {
        if (!e.mark || e.mark.length !== 1 || !blankKeys.has(`${w.qid}\t${e.jp}`)) continue;
        total++;
        const [ts, tl] = e.mark[0];
        const found = findInflectedSpan(e.jp, w.lemma, w.pos);
        if (!found) {
          count.none++;
        } else if (found[0] === ts && found[1] === tl) {
          count.same++;
        } else if (found[0] + found[1] <= ts || found[0] >= ts + tl) {
          count.elsewhere++;
          elsewhere.push(w.qid);
        } else {
          count.overlap++;
        }
      }
    }
    expect(elsewhere).toEqual(KNOWN_ELSEWHERE);
    expect(total).toBe(1237); // 2026-12-30: あぢきなし 91-1 の第2例文と、おぼろけなり 244-1 の第1例文を外した（-2）。2026-11-06: 64-1 の第2例文を 64-4 へ移す行を足し、64-1 に別の例を入れた（空欄つき例文 +1）。2026-12-20: めす 167-3 の第2例文を外した（-1）。2026-12-22: そらごと 263-1 の第2例文（別語「そらに」の文）を外した（-1）
    expect(count.same + count.overlap + count.none + count.elsewhere).toBe(total);
    // 照合が正解と同じ範囲になる割合が落ちていないこと
    expect(count.same).toBeGreaterThanOrEqual(882);
  });

  it('データの位置はすべて例文の内側にあり、重ならない', () => {
    for (const w of slim) {
      for (const e of w.examples) {
        if (!e.mark) continue;
        const parts = splitBySpans(e.jp, e.mark);
        expect(parts.filter((p) => p.marked).length).toBe(e.mark.length);
        expect(parts.map((p) => p.text).join('')).toBe(e.jp);
      }
    }
  });
});

describe('cueSpansOf（意味を決める手がかり）', () => {
  const jp = '風の音にぞおどろかれぬる';
  it('例文のとおりの語句の位置を、前から順に返す', () => {
    expect(cueSpansOf(jp, ['ぬる', '風の音に'], [[5, 4]])).toEqual([[0, 4], [10, 2]]);
  });
  it('文に無いもの・問われている語に重なるもの・手がかり同士で重なるものは付けない', () => {
    expect(cueSpansOf(jp, ['夢', 'ぞおど', ''], [[5, 4]])).toEqual([]);
    expect(cueSpansOf(jp, ['風の音', '音に'], [])).toEqual([[0, 3]]);
    expect(cueSpansOf(jp, undefined, [])).toEqual([]);
  });
});
