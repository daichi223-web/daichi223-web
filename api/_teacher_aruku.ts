// 先生だけが見られる「清涼殿・東三条殿を歩く」。/api/teacher の束ね口から呼ぶ。設計 = docs/aruku.md
//
//   GET /api/teacher?action=aruku                       → { items: [{ id, na, v, bytes, parts }] }
//   GET /api/teacher?action=aruku&id=seiryoden&part=0   → HTML を分けた1つ（1回の返事は 4.5MB までなので、3MB ずつ）
//
// 全校の人と、招待された学校の先生のどちらにも同じものを返す（学校の情報は含まない）。
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireScope } from "./_staffAccess.js";
import { hiraku, hirakuKagi, kumiAu, sha256 } from "./_arukuFile.js";

export type ArukuEntry = { id: string; na: string; sha256: string; bytes: number };

export const BUN = 3 * 1024 * 1024;
const oku = (f: string) => path.join(process.env.ARUKU_DIR || path.join(process.cwd(), "aruku"), f);
const ichiran = async (): Promise<ArukuEntry[]> => JSON.parse(await readFile(oku("ichiran.json"), "utf8"));

/** ひらいたもの。動いているあいだだけ覚えておく */
const aita = new Map<string, Promise<Buffer>>();
function html(e: ArukuEntry): Promise<Buffer> {
  let p = aita.get(e.sha256);
  if (!p) {
    p = readFile(oku(`${e.id}.bin`)).then((f) => {
      const b = hiraku(f, hirakuKagi(process.env.ARUKU_KEY ?? ""));
      if (sha256(b) !== e.sha256) throw new Error("中身が一覧と合いません");
      return b;
    });
    p.catch(() => aita.delete(e.sha256));
    aita.set(e.sha256, p);
  }
  return p;
}

/** 鍵とファイルがそろっているか（公開したあと、先生のログインなしで確かめるため。中身は返さない） */
async function junbi(): Promise<boolean> {
  try {
    await Promise.all((await ichiran()).map((e) => readFile(oku(`${e.id}.bin`))));
    return kumiAu(hirakuKagi(process.env.ARUKU_KEY ?? ""), await readFile(oku("public-key.txt"), "utf8"));
  } catch {
    return false;
  }
}

export default async function aruku(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "GET だけを受けます" });
  try {
    await requireScope(req);
  } catch (e) {
    if (e instanceof Error && e.message === "PERMISSION_DENIED") return res.status(401).json({ error: "unauthorized", junbi: await junbi() });
    return res.status(500).json({ error: "権限を確かめられませんでした" });
  }
  try {
    const items = await ichiran();
    if (req.query.id === undefined) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ items: items.map((e) => ({ id: e.id, na: e.na, v: e.sha256.slice(0, 16), bytes: e.bytes, parts: Math.ceil(e.bytes / BUN) })) });
    }
    const e = items.find((x) => x.id === req.query.id);
    const n = Number(req.query.part ?? 0);
    if (!e || !Number.isInteger(n) || n < 0 || n >= Math.ceil(e.bytes / BUN)) return res.status(404).json({ error: "見つかりません" });
    const b = await html(e);
    // 端末には残してよいが、途中の中継には残さない。ログインの違う人へは使い回さない
    res.setHeader("Cache-Control", "private, max-age=604800");
    res.setHeader("Vary", "x-admin-token, x-owner-token, x-staff-token, cookie");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.status(200).send(b.subarray(n * BUN, (n + 1) * BUN));
  } catch (e) {
    console.error("aruku", e);
    return res.status(503).json({ error: "いまは開けません" });
  }
}
