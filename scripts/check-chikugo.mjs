#!/usr/bin/env node
/**
 * 逐語訳（public/chikugo/<教材ID>.json）を検査する（2026-10-25〜）。
 *   node scripts/check-chikugo.mjs [<教材ID> ...]
 * - 各文の原文の区切りをつなぐと、texts-v3 の originalText と一致する
 * - texts-v3 に無い文の id が無い・空の訳が無い
 * - （ ）の開き閉じがそろっている
 * - 本文の名詞の漢字が訳の（ ）の中にだけある（本文の語は（ ）の外の訳に入れる）
 * - 区切りが語（トークン）の途中で切れている／助詞・助動詞・補助動詞がほかの語と同じ区切りにある（2026-10-27〜：これらは1語で区切る。訳さない語の訳は「―」）
 * - 注意（終了コードには入れない）：区切りに推量・断定・完了の助動詞が無いのに「だろう」「のだ」「てしまう」がある
 * NG があれば終了コード1
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DIR = join(ROOT, 'public', 'chikugo');
const only = process.argv.slice(2);
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json') && (!only.length || only.includes(f.slice(0, -5)))) : [];
let bad = 0, sents = 0, segs = 0, warns = 0;
const ng = (m) => { bad++; console.log('NG ' + m); };
const warn = (m) => { warns++; console.log('注意 ' + m); };
for (const f of files) {
  const id = f.slice(0, -5);
  const ck = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  const v3p = join(ROOT, 'public', 'texts-v3', f);
  if (!existsSync(v3p)) { ng(`${id}: texts-v3 が無い`); continue; }
  const doc = JSON.parse(readFileSync(v3p, 'utf8'));
  const byId = new Map(doc.sentences.map((s) => [s.id, s]));
  for (const [sid, pairs] of Object.entries(ck.sentences || {})) {
    const s = byId.get(sid);
    if (!s) { ng(`${id} ${sid}: texts-v3 に無い文`); continue; }
    sents++;
    const joined = pairs.map((p) => p[0]).join('');
    if (joined !== s.originalText) ng(`${id} ${sid}: 原文の区切りが本文と合わない\n   区切り: ${joined}\n   本文　: ${s.originalText}`);
    // 区切りごとに、その範囲に入る語（トークン）を出す
    let pos = 0;
    const toks = [];
    for (const tk of s.tokens) { toks.push({ tk, s: pos, e: pos + tk.text.length }); pos += tk.text.length; }
    // 助詞・助動詞・補助動詞は1語で区切る（2026-10-27 ユーザー指示「助動詞や助詞の現代語訳が点線で切れていない」）。句読点・「」は同じ区切りに付いてよい
    const isFunc = (tk) => /助詞|助動詞|補助動詞/.test(tk.grammarTag?.pos || '');
    const isPunct = (tk) => !(tk.grammarTag?.pos) && /^[、。，．・！？!?「」『』（）()〔〕\s　]+$/.test(tk.text);
    const bounds = new Set(toks.map((x) => x.s));
    let at = 0;
    // 3つ目の数＝訳を後ろへ送る区切りの数（疑問・反語のや・かの訳は結びの後ろ。2026-10-27 ユーザー指示）。負は前へ（強意の「きっと」）
    pairs.forEach((p, i) => {
      if (p.length < 3) return;
      const k = p[2];
      if (!Number.isInteger(k) || k === 0 || i + k < 0 || i + k >= pairs.length) ng(`${id} ${sid}: 後ろへ送る数が文の外を指す「${p[0]}」${k}`);
      else if (pairs[i + k].length > 2) ng(`${id} ${sid}: 送った先「${pairs[i + k][0]}」も送られている`);
    });
    // 意志・推量の「よう」を「しよ｜う」「見よ｜う」と切らない（「う」は五段などに、「よう」は一段・サ変・カ変に付く。2026-12-16 ユーザー指摘）
    const shown = pairs.filter((p) => p.length < 3 && p[1] !== '―');
    shown.forEach((p, i) => {
      const next = shown[i + 1];
      if (next && /よ$/.test(p[1]) && /^う($|[とか。、」』？！])/.test(next[1])) ng(`${id} ${sid}: 「${p[1]}｜${next[1]}」は「${p[1].slice(0, -1)}｜よ${next[1]}」と切る`);
    });
    for (const [o, t, k] of pairs) {
      segs++;
      if (!o || !t) ng(`${id} ${sid}: 空の区切り「${o}」「${t}」`);
      // 品詞の付いた語の途中で切らない。品詞の無い長い1語（人名の並び・語のデータが壊れた文）は中で切ってよい
      const cut = at + o.length;
      if (!bounds.has(cut) && toks.some(({ tk, s: ts, e: te }) => ts < cut && cut < te && tk.grammarTag?.pos)) ng(`${id} ${sid}: 区切りが語の途中で切れている「${o}」`);
      const inSeg = toks.filter(({ s: ts, e: te }) => ts >= at && te <= at + o.length && te > ts).filter(({ tk }) => !isPunct(tk));
      if (inSeg.length > 1 && inSeg.some(({ tk }) => isFunc(tk))) ng(`${id} ${sid}: 助詞・助動詞・補助動詞が1語で区切られていない「${o}」（${inSeg.map(({ tk }) => tk.text).join('｜')}）→「${t}」`);
      // 完了・存続・強意（確述）は品詞の意味どおりに訳す（2026-10-27 ユーザー指示「確述は確述の訳になるように」「完了は完了の訳、存続は存続の訳で」）
      //   強意＝「きっと」を負の数で述語の前へ／存続＝「ている」の形／完了＝「ている」の形にしない（「た」「てしまう」）
      if (inSeg.length === 1 && inSeg[0].tk.grammarTag?.pos === '助動詞') {
        const mean = inSeg[0].tk.grammarTag.meaning || '';
        const tt = t.replace(/（[^（）]*）/g, '').replace(/[、。，．」』！？!?\s　]+$/, '');
        const ZONZOKU = /(てい|でい|ている|でいる|ていた|でいた|てある|である|てあっ|であっ|てあり|ておい|ており|ておりま|ております|ていらっしゃ|ておいで|ておられ)$/;
        //   2026-12-09 確述は場面で訳し分ける（ユーザー指示「きっと、必ず、てしまうなど状況に応じる」。学研全訳古語辞典 てむ・なむ①＝…てしまおう）：
        //   推量など＝「きっと」／意志・命令＝「てしまお」「てしまえ」（送らない）、てしまうが不自然・尊敬をはさむ意志や命令＝「必ず」（負の数で前へ）
        const kyoiOk = ((tt === 'きっと' || tt === '必ず') && k < 0) || (/^[てで]しま[おえ]/.test(tt) && !k);
        if (mean === '強意' && !kyoiOk) ng(`${id} ${sid}: 強意（確述）の「${o}」は「きっと／必ず」を述語の前へ（負の数）、意志・命令なら「てしまお／てしまえ」→「${t}」`);
        if (mean === '存続' && !ZONZOKU.test(tt)) ng(`${id} ${sid}: 存続の「${o}」が存続の訳（〜ている）になっていない→「${t}」`);
        if (/^完了/.test(mean) && ZONZOKU.test(tt)) ng(`${id} ${sid}: 完了の「${o}」が存続の訳（〜ている）になっている→「${t}」`);
      }
      // 逆接の訳に「が」は使わない（2026-12-16 ユーザー指示。「けれど（も）」「のに」。「が」は単純な接続に残し、訳で見分けられるようにする）
      if (inSeg.length === 1 && inSeg[0].tk.grammarTag?.pos === '接続助詞') {
        const bare = t.replace(/（[^（）]*）/g, '').replace(/[、。，．」』\s　]+$/, '');
        if (/が$/.test(bare) && (/^(ど|ども)$/.test(inSeg[0].tk.text) || /^逆接/.test(inSeg[0].tk.grammarTag.meaning || ''))) ng(`${id} ${sid}: 逆接の「${o}」を「が」と訳している→「${t}」（「けれど」「のに」）`);
        // 接続助詞「に・を・が・ど・ども」は、品詞分解の札（逆接・順接・単純・添加）と訳をそろえる（2026-12-17 ユーザー指示）
        if (/^(に|を|が|ど|ども)$/.test(inSeg[0].tk.text)) {
          const fuda = inSeg[0].tk.grammarTag.meaning || '';
          const want = /(けれど|けれども|[^うえ]のに)$/.test(bare) || /^のに$/.test(bare) ? /逆/ : /ので$/.test(bare) ? /順/ : null;
          if (!fuda) ng(`${id} ${sid}: 接続助詞「${o}」に札（逆接・順接・単純・添加）が無い`);
          else if (want && !want.test(fuda)) ng(`${id} ${sid}: 接続助詞「${o}」の札「${fuda}」と訳「${t}」が合わない`);
        }
      }
      const open = (t.match(/（/g) || []).length, close = (t.match(/）/g) || []).length;
      if (open !== close) ng(`${id} ${sid}: 訳の（ ）がそろわない「${t}」`);
      // 本文の語は（ ）の外の訳に入れる（2026-10-25 ユーザー指示。特に名詞）。
      // 名詞（品詞が空・名詞・代名詞）の漢字が、訳の（ ）の中にだけ出て外に無ければ誤り
      const outside = t.replace(/（[^（）]*）/g, '');
      const inside = (t.match(/（[^（）]*）/g) || []).join('');
      for (const { tk, s: ts, e: te } of toks) {
        if (ts < at || te > at + o.length) continue;
        const p = tk.grammarTag?.pos || '';
        if (!(p === '' || p === '名詞' || p === '代名詞')) continue;
        for (const ch of tk.text.match(/[一-鿿]/g) || []) {
          if (inside.includes(ch) && !outside.includes(ch)) ng(`${id} ${sid}: 本文の名詞「${tk.text}」の「${ch}」が訳の（ ）の中にだけある「${o}」→「${t}」`);
        }
      }
      // 補いすぎの注意（NG にはしない）：区切りに推量・断定・完了の助動詞が無いのに、訳の（ ）の外に「だろう」「のだ」「てしまう」がある
      //   [[kobun-hango-chokuyaku]]（本文に無い推量・断定・完了を補わない）
      const auxes = toks.filter(({ s: ts, e: te, tk }) => ts >= at && te <= at + o.length && tk.grammarTag?.pos === '助動詞').map(({ tk }) => tk.grammarTag?.meaning || '');
      const has = (re) => auxes.some((m) => re.test(m));
      if (/(だろう|でしょう|であろう)/.test(outside) && !has(/推量|意志|推定|婉曲|仮定|当然|適当|可能|反実仮想/) && !/[むけらべまじ]/.test(o.slice(-3))) warn(`${id} ${sid}: 推量の助動詞が無いのに「だろう」類「${o}」→「${t}」`);
      if (/(のだ(?!ろう)|のです|のである|のであった)/.test(o.includes("もの") ? outside.replace(/もの(だ|です|である)/g, "") : outside) && !has(/断定/)) warn(`${id} ${sid}: 断定の助動詞が無いのに「のだ」類「${o}」→「${t}」`);
      if (/てしま[うっいわえ]/.test(outside) && !has(/完了|強意/)) warn(`${id} ${sid}: 完了の助動詞が無いのに「てしまう」「${o}」→「${t}」`);
      at += o.length;
    }
  }
  const missing = doc.sentences.filter((s) => !(ck.sentences || {})[s.id]).map((s) => s.id);
  if (missing.length) console.log(`   ${id}（${doc.title}）: 逐語訳の無い文 ${missing.length}（${missing.slice(0, 8).join(' ')}${missing.length > 8 ? ' …' : ''}）`);
}
console.log(`検査: ${files.length} 本 / ${sents} 文 / ${segs} 区切り / NG ${bad} / 注意 ${warns}`);
process.exit(bad ? 1 : 0);
