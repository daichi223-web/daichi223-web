/** 置く絵の型と、大きさを変えて使う建物（world.ts と ieArt.ts が使う） */
import { A, hall, shrink, type HallOpts, type Rect } from "./art";

/** 絵の控えの鍵・範囲・描き方・細かさ */
export type Art = readonly [string, Rect, () => void, number?];
export const H = (w: number, d: number, o?: HallOpts): Art => [
  "hall" + [w, d, JSON.stringify(o || {})],
  [
    (-(w + d) * A) / 1.6 - 16,
    (-(w + d) * A) / 4 - 72,
    ((w + d) * A) / 1.6 + 16,
    ((w + d) * A) / 4 + 22,
  ],
  () => hall(-w / 2, -d / 2, w / 2, d / 2, o),
];
/** 縮めて描く絵（k 倍で描いて 1/k に） */
export const small = (k: number, [key, b, fn]: Art): Art => [
  `s${k}${key}`,
  [b[0] / k, b[1] / k, b[2] / k, b[3] / k],
  () => shrink(k, fn),
  3 * k,
];
