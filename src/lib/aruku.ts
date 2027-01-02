// 先生だけが見られる「清涼殿・東三条殿を歩く」（/teacher/aruku）の取り寄せ。設計 = docs/aruku.md
// 中身は、API が先生のログインを確かめてから、分けて返す（api/_teacher_aruku.ts）。

export type ArukuItem = { id: string; na: string; v: string; bytes: number; parts: number };
/** 先生だと示すヘッダ。学校の先生のトークンは切れることがあるので、呼ぶたびに作る */
export type SenseiHeaders = () => Promise<Record<string, string>>;

/** 都の地図（/kyoto。平安京）の名所から、歩く作品への入口。先生の画面にだけ出す（KyotoPage の SpotCard）。kara＝「戻る」で地図へ帰る印 */
export const MIYAKO_IRIGUCHI: Partial<Record<string, string>> = {
  朱雀大路: '/teacher/aruku/seiryoden?kara=miyako&basho=m:suzakuoji',
  大内裏: '/teacher/aruku/seiryoden?kara=miyako&basho=m:suzakuoji',
  内裏: '/teacher/aruku/seiryoden?kara=miyako',
  東三条殿: '/teacher/aruku/higashisanjo?kara=miyako',
};
/** 作品の「戻る」の行き先 */
export const modoruSakiOf = (search: string): string => (new URLSearchParams(search).get('kara') === 'miyako' ? '/kyoto' : '/teacher/aruku');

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

/**
 * 作品を、枠（iframe）に入れず、いまのページそのものと入れ替えて出す。
 * iPhone では、画面に固定した枠の中だと、横に回したあとに触れた位置がずれることがある（2026-12-31 ユーザー指摘「タップの位置がズレる」）。
 * アドレスは変わらないので、読み込み直すと、またログインを確かめてから出る。
 */
export function arukuDasu(html: string, modoruSaki: string): void {
  document.open();
  document.write(html);
  document.close();
  // 朱雀門を出て大路を南へ歩くと、作品が「みんなの平安京へ」を出す。その行き先（作品の側は、これが無ければ出さない）
  (window as { arukuMiyako?: () => void }).arukuMiyako = () => window.location.assign('/kyoto');
  // 作品の上の帯（#bar）の左はしに「戻る」を足す。幅の狭い画面では、「歩く／空から」のうち、いま選んでいる方を隠して場所を空ける
  const bar = document.querySelector('#bar');
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'modoru';
  b.textContent = '戻る';
  b.setAttribute('aria-label', modoruSaki === '/kyoto' ? '都の地図へ戻る' : '作品の一覧へ戻る');
  b.onclick = () => window.location.replace(modoruSaki);
  const st = document.createElement('style');
  st.textContent = bar
    ? '#modoru{flex:none;visibility:visible;white-space:nowrap}@media(max-width:480px){#bar .sw button[aria-pressed=true]{display:none}#bar .sw button{border:1px solid var(--line);border-radius:3px}}'
    : '#modoru{position:absolute;left:12px;top:12px;z-index:99}';
  document.head.append(st);
  (bar ?? document.body).prepend(b);
  // 入れ替えたあとは、アプリの画面の切り替えが働かない。ブラウザーの「戻る」では、行き先を読み込み直す
  window.addEventListener('popstate', () => window.location.reload());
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
