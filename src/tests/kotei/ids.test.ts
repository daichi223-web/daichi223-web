// 記録の鍵になっている ID・保存の鍵・アドレスが、消えたり替わったりしていないかを見張る。
// 生徒の端末と DB の記録は、この文字列で結び付いている。1字でも替わると、前の記録が読めなくなる。
// 新しい ID を足したら、一覧にも足す： KOTEI=write npx vitest run src/tests/kotei/ids.test.ts
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import kobunQ from '@/data/kobunQ.v2.slim.json';
import texts from '@/data/textsV3Index.json';
import { KYOTO_STAGES } from '@/lib/kyoto';
import { DEKIGOTO } from '@/lib/miyako/dekigoto';
import { IORI } from '@/lib/miyako/iori';
import { TERAS } from '@/lib/miyako/tera';
import { TAMAWARI_ITEMS } from '@/lib/tamawari';
import { TAMAWARI_MUKASHI } from '@/lib/tamawariMukashi';
import { KASANE_COLORS, KASANE_ITEMS } from '@/lib/kasane';
import { GYO_KINDS } from '@/lib/gyo';
import { ALL_TEACHER_IDS } from '@/lib/teachers';
import { STORAGE_KEYS } from '@/lib/storageKeys';

const ROOT = path.resolve(__dirname, '../../..');
const FILE = path.join(__dirname, 'ids.json');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** 文法・表現の問題の ID と単元の ID（supabase/seeds が投入の元） */
function drills(): { ids: string[]; topics: string[] } {
  const ids = new Set<string>();
  const topics = new Set<string>();
  for (const f of fs.readdirSync(path.join(ROOT, 'supabase/seeds'))) {
    if (!/^(grammar|vocab)-.*\.json$/.test(f)) continue;
    for (const r of JSON.parse(read(`supabase/seeds/${f}`)) as { id?: string; topic_id?: string }[]) {
      if (r.id && r.topic_id) {
        ids.add(r.id);
        topics.add(r.topic_id);
      }
    }
  }
  return { ids: [...ids], topics: [...topics] };
}

const now: Record<string, string[]> = {
  単語の意味: (kobunQ as { qid: string }[]).map((q) => q.qid),
  教材: (texts as { id: string }[]).map((t) => t.id),
  文法の問題: drills().ids,
  文法の単元: drills().topics,
  都の段階: KYOTO_STAGES.map((s) => s.id),
  町の出来事: DEKIGOTO.map((d) => d.id),
  山里の庵: IORI.map((i) => i.id),
  住む寺: TERAS.map((t) => `${t.capital}:${t.name}`),
  // 前の32品の id も、前にもらった人の端末に残っている。消さない・いまの品と重ねない
  賜り物: [...TAMAWARI_ITEMS, ...TAMAWARI_MUKASHI].map((t) => t.id),
  襲: KASANE_ITEMS.map((k) => k.id),
  絹の色: Object.keys(KASANE_COLORS),
  修行: [...GYO_KINDS],
  先生: [...ALL_TEACHER_IDS],
  保存の鍵: Object.entries(STORAGE_KEYS).map(([k, v]) => `${k}=${v}`),
  アドレス: [...read('src/main.tsx').matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]),
};

if (process.env.KOTEI === 'write') {
  fs.writeFileSync(FILE, `${JSON.stringify(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, [...v].sort()])), null, 1)}\n`);
}
const fixed = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, string[]>;

describe('記録の鍵になる ID は、消さない・替えない', () => {
  it.each(Object.keys(fixed))('%s', (name) => {
    const have = new Set(now[name]);
    expect(have.size, `${name}に同じ ID が2つある`).toBe(now[name].length);
    expect(fixed[name].filter((id) => !have.has(id)), `${name}の ID が消えたか、替わった`).toEqual([]);
    const added = now[name].filter((id) => !fixed[name].includes(id));
    if (added.length > 0) console.info(`${name}に、一覧に無い ID が${added.length}件ある（${added.slice(0, 3).join('、')} など）。このファイルの先頭の命令で一覧に足す`);
  });
});
