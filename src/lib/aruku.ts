// 先生だけが見られる「清涼殿・東三条殿を歩く」（/teacher/aruku）の取り寄せ。設計 = docs/aruku.md
// 中身は、API が先生のログインを確かめてから、分けて返す（api/_teacher_aruku.ts）。

export type ArukuItem = { id: string; na: string; v: string; bytes: number; parts: number };
/** 先生だと示すヘッダ。学校の先生のトークンは切れることがあるので、呼ぶたびに作る */
export type SenseiHeaders = () => Promise<Record<string, string>>;

/** 先生のログインが無い・効いていない */
export class ArukuDenied extends Error {}

async function yobu(query: string, h: SenseiHeaders, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(`/api/teacher?action=aruku${query}`, { ...init, headers: await h(), credentials: 'include' });
  if (r.status === 401 || r.status === 403) throw new ArukuDenied();
  if (!r.ok) throw new Error(`サーバエラー（${r.status}）`);
  return r;
}

export async function arukuIchiran(h: SenseiHeaders): Promise<ArukuItem[]> {
  return ((await (await yobu('', h, { cache: 'no-store' })).json()) as { items: ArukuItem[] }).items;
}

/** 分かれた全部を取り寄せて、1つの HTML にする。susumi には 0〜1 を渡す */
export async function arukuYomu(item: ArukuItem, h: SenseiHeaders, susumi: (x: number) => void, signal?: AbortSignal): Promise<Blob> {
  let n = 0;
  const parts = await Promise.all(
    Array.from({ length: item.parts }, async (_, i) => {
      const b = await (await yobu(`&id=${encodeURIComponent(item.id)}&part=${i}&v=${item.v}`, h, { signal })).arrayBuffer();
      n += b.byteLength;
      susumi(n / item.bytes);
      return b;
    }),
  );
  const html = new Blob(parts, { type: 'text/html;charset=utf-8' });
  if (html.size !== item.bytes) throw new Error('途中で切れました');
  return html;
}
