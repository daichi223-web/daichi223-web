/**
 * みんなの都（/kyoto）の地図を canvas に描き、動かす（ドラッグ・2本指・ホイールで移動と拡大）。
 * 置き場所は world.ts、絵の部品は art.ts。画面（pages/KyotoPage.tsx）は MiyakoScene を1つ作り、離れるときに destroy() する。
 * - 人が見える大きさのときだけ毎秒30回ほど描く。都の全体を見ているとき（人を描かない）・動きを減らす設定の端末では、動かしたときだけ描く
 * - 描く物は、画面に入っている分だけ
 * - 都の時刻は現実の時刻（2026-12-15 ユーザー「現実の時間とリンクさせて」）。画面が setClock で渡す。明るさ・大工が働くか・町の人が出ているかに使う
 */
import {
  A,
  C,
  INK,
  P,
  clearSprites,
  gisshaSprite,
  hitoSprite,
  ike,
  kumoSprite,
  line,
  poly,
  put,
  quad,
  withTarget,
  type Pt,
  type Rect,
  type Sprite,
} from "./art";
import { GATE } from "@/lib/jikoku";
import { KYOTO_STAGES } from "@/lib/kyoto";
import { dairiAt } from "./dairi";
import {
  BLDG_SCALE,
  SITES,
  inSite,
  kamoAt,
  makeWorld,
  siteOfStage,
  type Cloud,
  type Item,
  type Label,
  type Site,
  type World,
  type WorldState,
} from "./world";

const SERIF = '"Noto Serif JP","Yu Mincho",serif';
/** これより小さく見ているときは、人を描かない */
const PEOPLE_SCALE = 0.42;
/** タップとみなす動きと長さ */
const TAP_PX = 8;
const TAP_MS = 600;
/** 敷地を外しても、この近さなら押したことにする（px） */
const NEAR_PX = 24;
const FRAME_MS = 30;
const MAX_DPR = 2;
/** いちばん寄れる大きさ（内裏の1棟が見える） */
const MAX_SCALE = 6;
/** 内裏の全体が画面の幅に入る大きさ */
const DAIRI_SCALE = 2;
const MINI_W = 112;
const MINI_H = 66;

const inv = (X: number, Y: number): Pt => [
  (X / A + (2 * Y) / A) / 2,
  ((2 * Y) / A - X / A) / 2,
];

/** 都の今。時刻はどれも 0〜24（lib/jikoku.ts） */
export type Clock = {
  hour: number;
  /** 日の出・日の入り */
  rise: number;
  set: number;
  /** 大工が働いているか（日の出から日の入りまでで、今日の材木がある日） */
  working: boolean;
};
/** 夜の暗さ 0〜1（昼は 0）。日の出の1時間前から明るくなり、日の入りの1時間後に暗くなる */
const darkness = ({ hour, rise, set }: Clock): number =>
  Math.max(0, Math.min(1, Math.max(rise - hour, hour - set)));

type Mover = { x: number; y: number; kind: number; flip: boolean };

export class MiyakoScene {
  private ctx: CanvasRenderingContext2D;
  private W: World;
  private cam = { x: 0, y: 0, s: 1.25 };
  private vw = 0;
  private vh = 0;
  private dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
  private time = 0;
  private last = 0;
  private raf = 0;
  private dirty = true;
  /** 控えの1枚（動かないもの）を描き直すか */
  private stale = true;
  private layer = document.createElement("canvas");
  /** 画面に入っている、動かないもの（奥から順） */
  private seen: Item[] = [];
  private still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private pointers = new Map<number, Pt>();
  private pinch = 0;
  /** 指を置いた所と時刻（タップか、地図を動かしたかの見分け）。動かした・2本指なら null */
  private tap: { p: Pt; t: number } | null = null;
  /** いま出ている、1棟ずつの名札 */
  private tags = new Set<Label>();
  private miniBg: HTMLCanvasElement | null = null;
  private miniK = 1;
  private ro: ResizeObserver;
  /** 上の帯と下の札に隠れない所の真ん中（画面の高さに対する割合） */
  private readonly midY = 0.45;

  constructor(
    private cv: HTMLCanvasElement,
    private mini: HTMLCanvasElement,
    st: WorldState,
    private clock: Clock,
    /** 名所を押した（名札・敷地・まだの雲）。何も無い所なら null */
    private onTap: (name: string | null) => void = () => {},
  ) {
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("canvas を使えません");
    this.ctx = ctx;
    this.W = makeWorld(st);
    this.resize();
    this.lookHome();
    this.drawMini();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(cv);
    cv.addEventListener("pointerdown", this.onDown);
    cv.addEventListener("pointermove", this.onMove);
    cv.addEventListener("pointerup", this.onUp);
    cv.addEventListener("pointercancel", this.onUp);
    cv.addEventListener("wheel", this.onWheel, { passive: false });
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.cv.removeEventListener("pointerdown", this.onDown);
    this.cv.removeEventListener("pointermove", this.onMove);
    this.cv.removeEventListener("pointerup", this.onUp);
    this.cv.removeEventListener("pointercancel", this.onUp);
    this.cv.removeEventListener("wheel", this.onWheel);
    this.layer.width = this.layer.height = 0;
    clearSprites();
  }

  setClock(c: Clock): void {
    this.clock = c;
    this.dirty = true;
  }

  /** 進みが変わったとき（keepView＝今見ている所のまま） */
  setState(st: WorldState, keepView: boolean): void {
    const old = this.W.st;
    this.W = makeWorld(st);
    if (!keepView) this.lookHome();
    if (old.built !== st.built || old.capital !== st.capital) this.drawMini();
    this.dirty = this.stale = true;
  }

  /** 工事中の所へ */
  lookHome(): void {
    const { focus, founded, st } = this.W;
    const bldg = SITES.some((s) => s.bldg && s.cap === st.capital && siteOfStage(KYOTO_STAGES[st.built]?.id ?? "", st.capital) === s);
    this.look(focus, !founded ? 0.5 : st.built >= this.W.cap.last ? 0.8 : bldg ? DAIRI_SCALE : 1.25);
  }
  lookSite(s: Site): void {
    this.look([(s.r[0] + s.r[2]) / 2, (s.r[1] + s.r[3]) / 2], s.bldg ? DAIRI_SCALE : 1.25);
  }
  lookAll(): void {
    const b = this.bounds();
    this.cam = {
      x: (b[0] + b[2]) / 2,
      y: (b[1] + b[3]) / 2,
      s: (this.vw / (b[2] - b[0])) * 1.35,
    };
    this.dirty = this.stale = true;
  }
  zoom(k: number, x = this.vw / 2, y = this.cy()): void {
    const c = this.cam;
    const n = Math.max(0.1, Math.min(MAX_SCALE, c.s * k));
    c.x += (x - this.vw / 2) * (1 / c.s - 1 / n);
    c.y += (y - this.cy()) * (1 / c.s - 1 / n);
    c.s = n;
    this.clamp();
  }

  private look(at: Pt, s: number): void {
    const [x, y] = P(at[0], at[1]);
    this.cam = { x, y: y - 10 / s, s };
    this.clamp();
  }
  private bounds(): Rect {
    const [a, b, c, d] = this.W.cap.bounds;
    return [P(a, d)[0], P(a, b)[1], P(c, b)[0], P(c, d)[1]];
  }
  private clamp(): void {
    const b = this.bounds(),
      c = this.cam;
    c.x = Math.max(b[0], Math.min(b[2], c.x));
    c.y = Math.max(b[1], Math.min(b[3], c.y));
    this.dirty = this.stale = true;
  }
  private cy(): number {
    return this.vh * this.midY;
  }
  private resize(): void {
    this.vw = this.cv.clientWidth;
    this.vh = this.cv.clientHeight;
    this.cv.width = Math.round(this.vw * this.dpr);
    this.cv.height = Math.round(this.vh * this.dpr);
    this.dirty = this.stale = true;
  }

  // ---- 指・マウス ----
  private local(e: { clientX: number; clientY: number }): Pt {
    const r = this.cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  private onDown = (e: PointerEvent): void => {
    this.cv.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.local(e));
    this.pinch = 0;
    this.tap =
      this.pointers.size === 1 ? { p: this.local(e), t: e.timeStamp } : null;
  };
  private onMove = (e: PointerEvent): void => {
    const old = this.pointers.get(e.pointerId);
    if (!old) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (
      this.tap &&
      Math.hypot(p[0] - this.tap.p[0], p[1] - this.tap.p[1]) > TAP_PX
    )
      this.tap = null;
    if (this.pointers.size === 1) {
      this.cam.x -= (p[0] - old[0]) / this.cam.s;
      this.cam.y -= (p[1] - old[1]) / this.cam.s;
      this.clamp();
      return;
    }
    const [a, b] = [...this.pointers.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (this.pinch > 0)
      this.zoom(d / this.pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    this.pinch = d;
  };
  private onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.pinch = 0;
    const t = this.tap;
    this.tap = null;
    if (t && e.type === "pointerup" && e.timeStamp - t.t < TAP_MS)
      this.onTap(this.nameAt(t.p));
  };
  /** 画面のその点にある名所の名（名札 → 敷地の小さい順 → 雲 → 朱雀大路 → 近くの名所） */
  nameAt([px, py]: Pt): string | null {
    const { W, cam } = this,
      cap = W.st.capital;
    const toScreen = ([x, y]: Pt): Pt => [
      (x - cam.x) * cam.s + this.vw / 2,
      (y - cam.y) * cam.s + this.cy(),
    ];
    const clean = (t: string) => (t.endsWith("へ遷都") ? cap : t);
    for (const a of [...W.labels].reverse()) {
      if (!this.shows(a)) continue;
      if (a.min) {
        if (!this.tags.has(a)) continue; // 重なって出していない名札
      }
      const [x, y] = toScreen(a.p),
        h = [...a.t.replace(/（.*）/, "")].length * (a.now ? 15 : a.min ? 11 : 13) + 13;
      if (Math.abs(px - x) < 18 && py > y - h - 6 && py < y + 4)
        return clean(a.t);
    }
    if (!W.founded) return cap;
    const dairi = SITES.find((s) => s.bldg && s.cap === cap);
    if (dairi && cam.s >= BLDG_SCALE)
      // 1棟ずつ。屋根の分だけ上に描かれるので、少し下の地面も見る
      for (const [z, m] of [
        [4, 0],
        [0, 0],
        [9, 0],
        [4, 0.02],
      ]) {
        const q = inv(
          (px - this.vw / 2) / cam.s + cam.x,
          (py - this.cy()) / cam.s + cam.y + z,
        );
        const name = dairiAt(q[0], q[1], m);
        if (name) return name;
      }
    const size = (s: Site) => (s.r[2] - s.r[0]) * (s.r[3] - s.r[1]);
    const sites = SITES.filter((s) => s.cap === cap).sort(
      (a, b) => size(a) - size(b),
    );
    const mx = (px - this.vw / 2) / cam.s + cam.x,
      my = (py - this.cy()) / cam.s + cam.y;
    // 高い建物は敷地より上に描かれるので、押した点の少し下の地面も見る
    for (const z of [0, 35, 70]) {
      const x = (mx / P(1, 0)[0] + (my + z) / P(1, 0)[1]) / 2,
        y = ((my + z) / P(1, 0)[1] - mx / P(1, 0)[0]) / 2;
      for (const s of sites)
        if (
          (z === 0 || !!s.parts) &&
          !(z > 0 && s.palace) &&
          x >= s.r[0] &&
          x <= s.r[2] &&
          y >= s.r[1] &&
          y <= s.r[3]
        )
          return s.name;
      if (z === 0 && Math.abs(x - 16) < 0.6 && y > 8 && y < 36)
        return "朱雀大路";
    }
    // 全体を見ているときは小さいので、近くの名所
    let best: string | null = null,
      d = NEAR_PX;
    for (const s of sites) {
      const [x, y] = toScreen(P((s.r[0] + s.r[2]) / 2, (s.r[1] + s.r[3]) / 2));
      const q = Math.hypot(x - px, y - py);
      if (q < d) {
        d = q;
        best = s.name;
      }
    }
    return best;
  }
  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const [x, y] = this.local(e);
    this.zoom(e.deltaY < 0 ? 1.12 : 0.89, x, y);
  };

  // ---- 描く ----
  private loop = (t: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    if (t - this.last < FRAME_MS) return;
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    if (!this.still && this.cam.s >= PEOPLE_SCALE) this.time += dt;
    else if (!this.dirty) return;
    this.dirty = false;
    withTarget(this.ctx, () => this.render());
    this.drawMiniView();
  };

  /** 画面に入っている範囲（地図の座標） */
  private view(): Rect {
    const { cam, vw, vh } = this,
      cy = this.cy();
    return [
      cam.x - vw / 2 / cam.s,
      cam.y - cy / cam.s,
      cam.x + vw / 2 / cam.s,
      cam.y + (vh - cy) / cam.s,
    ];
  }
  private toMap(g: CanvasRenderingContext2D): void {
    const s = this.cam.s * this.dpr;
    g.setTransform(
      s,
      0,
      0,
      s,
      (this.vw / 2) * this.dpr - this.cam.x * s,
      this.cy() * this.dpr - this.cam.y * s,
    );
  }

  /** 動かないもの（地面・家・名所・木）を1枚に描いて控える。見る所か進みが変わったときだけ描き直す */
  private drawStill(view: Rect): void {
    if (!this.stale) return;
    this.stale = false;
    const cv = this.layer;
    if (cv.width !== this.cv.width || cv.height !== this.cv.height) {
      cv.width = this.cv.width;
      cv.height = this.cv.height;
    }
    const g = cv.getContext("2d");
    if (!g) return;
    const [l, t, r, b] = view;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = C.kusa;
    g.fillRect(0, 0, cv.width, cv.height);
    this.toMap(g);
    const q = [inv(l, t), inv(r, t), inv(l, b), inv(r, b)];
    const xs = q.map((p) => p[0]),
      ys = q.map((p) => p[1]);
    this.seen = this.W.items.filter(
      ({ p, s }) =>
        p &&
        s &&
        p[0] > l - 110 &&
        p[0] < r + 110 &&
        p[1] > t - 40 &&
        p[1] < b + 150,
    );
    withTarget(g, () => {
      this.drawGround(
        [
          Math.min(...xs),
          Math.min(...ys),
          Math.max(...xs) + 1,
          Math.max(...ys) + 1,
        ],
        view,
      );
      for (const i of this.seen) this.drawItem(g, i);
    });
  }
  private drawItem(g: CanvasRenderingContext2D, i: Item): void {
    if (i.rise !== undefined) this.drawRise(g, i);
    else if (i.s && i.p) put(i.s, i.p[0], i.p[1]);
  }

  private render(): void {
    const { ctx: g, cam, dpr: D, W, vw, vh } = this;
    const cy = this.cy(),
      view = this.view();
    const [l, t, r, b] = view;
    this.drawStill(view);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.layer, 0, 0);
    this.toMap(g);

    // 人と牛車。奥から順に描き、手前にある家や木をその人のまわりだけ上から描き直す（家のかげに入って見える）
    if (cam.s >= PEOPLE_SCALE) {
      const { working: work, hour: h, rise, set } = this.clock;
      const who: {
        d: number;
        p: Pt;
        sp: Sprite;
        sx: number;
        sy: number;
        dy: number;
      }[] = [];
      for (const i of W.items) {
        const col = i.col ?? 0;
        if (i.hito && i.p && work) {
          const dy = this.still
            ? 0
            : Math.max(0, Math.sin(this.time * 7 + (i.ham ?? 0) * 1.9)) * 2;
          who.push({
            d: i.d,
            p: i.p,
            sp: hitoSprite(...i.hito),
            sx: 1.3 * (i.hs ?? 1),
            sy: 1.3 * (i.hs ?? 1),
            dy: dy * (i.hs ?? 1),
          });
        } else if (
          (i.route && work) ||
          (i.walk &&
            h >= rise - GATE + i.walk.out[0] &&
            h <= set + GATE + i.walk.out[1])
        ) {
          const m = this.mover(i),
            d = m.x + m.y,
            p = P(m.x, m.y);
          if (i.ox)
            who.push({
              d,
              p,
              sp: gisshaSprite(),
              sx: m.flip ? 1.2 : -1.2,
              sy: 1.2,
              dy: 0,
            });
          else
            who.push({
              d,
              p,
              sp: hitoSprite(m.kind, col),
              sx: m.flip ? -1.3 : 1.3,
              sy: 1.3,
              dy: this.still ? 0 : Math.abs(Math.sin(this.time * 6 + col)),
            });
        }
      }
      who.sort((a, c) => a.d - c.d);
      for (const { d, p, sp, sx, sy, dy } of who) {
        const [x0, x1] = [sp.b[0] * sx, sp.b[2] * sx].sort((a, c) => a - c);
        const R: Rect = [
          p[0] + x0,
          p[1] - dy + sp.b[1] * sy,
          p[0] + x1,
          p[1] - dy + sp.b[3] * sy,
        ];
        if (R[2] < l || R[0] > r || R[3] < t || R[1] > b) continue;
        g.save();
        g.translate(p[0], p[1] - dy);
        g.scale(sx, sy);
        put(sp, 0, 0);
        g.restore();
        const front = this.seen.filter((i) => {
          if (i.d <= d || !i.p || !i.s) return false;
          const up = i.rise === undefined ? 0 : 60; // 骨組みは絵より上に出る
          return (
            i.p[0] + i.s.b[0] < R[2] &&
            i.p[0] + i.s.b[2] > R[0] &&
            i.p[1] + i.s.b[1] - up < R[3] &&
            i.p[1] + i.s.b[3] > R[1]
          );
        });
        if (front.length === 0) continue;
        g.save();
        g.beginPath();
        g.rect(R[0], R[1], R[2] - R[0], R[3] - R[1]);
        g.clip();
        for (const i of front) this.drawItem(g, i);
        g.restore();
      }
    }
    // 名の付いた雲（まだの名所）は、ほかの雲より手前
    if (W.founded) for (const c of W.clouds) if (!c.t) this.drawCloud(c, view);
    for (const c of W.clouds) if (c.t || !W.founded) this.drawCloud(c, view);
    this.drawNight(view);
    g.setTransform(D, 0, 0, D, 0, 0);
    this.tags.clear();
    const boxes: Rect[] = [];
    for (const a of W.labels) {
      if (!this.shows(a)) continue;
      const x = (a.p[0] - cam.x) * cam.s + vw / 2,
        y = (a.p[1] - cam.y) * cam.s + cy;
      if (!(x > -30 && x < vw + 30 && y > 40 && y < vh + 60)) continue;
      if (a.min) {
        // 1棟ずつの名札は、先に出したもの（建てた順）に重なるなら出さない
        const h = [...a.t].length * (a.now ? 15 : 11) + 13,
          k = a.now ? 12 : 9;
        const q: Rect = [x - k, y - h, x + k, y];
        if (
          !a.now &&
          boxes.some((o) => q[0] < o[2] && o[0] < q[2] && q[1] < o[3] && o[1] < q[3])
        )
          continue;
        boxes.push(q);
        this.tags.add(a);
      }
      this.drawTag(x, y, a);
    }
  }

  /** 夜の暗さと、家の灯 */
  private drawNight([l, t, r, b]: Rect): void {
    const k = darkness(this.clock);
    if (k <= 0) return;
    const g = this.ctx;
    g.fillStyle = `rgba(30,36,78,${0.48 * k})`;
    g.fillRect(l - 2, t - 2, r - l + 4, b - t + 4);
    if (this.cam.s < PEOPLE_SCALE || k < 0.4) return;
    for (const [x, y] of this.W.lamps) {
      if (x < l - 10 || x > r + 10 || y < t - 10 || y > b + 10) continue;
      g.fillStyle = `rgba(255,205,110,${0.28 * k})`;
      g.beginPath();
      g.ellipse(x, y, 11, 6.5, 0, 0, 7);
      g.fill();
      g.fillStyle = `rgba(255,226,150,${0.95 * k})`;
      g.fillRect(x - 1.8, y - 2.4, 3.6, 4.4);
    }
  }

  /** 歩く人の今の場所。kind は荷の有無でも変わる（材木を運ぶ人は、行きは荷かつぎ・帰りは空手） */
  private mover(i: Item): Mover {
    const T = this.time;
    if (i.route) {
      const r = i.route;
      const L = r
        .slice(1)
        .map((p, k) => Math.hypot(p[0] - r[k][0], p[1] - r[k][1]));
      const sum = L.reduce((x, y) => x + y, 0) || 1;
      const t = ((i.t ?? 0) + (T * 0.55) / sum) % 2,
        go = t < 1;
      let q = (go ? t : 2 - t) * sum,
        k = 0;
      while (k < L.length - 1 && q > L[k]) q -= L[k++];
      const u = Math.min(1, q / (L[k] || 1)),
        off = go ? 0.1 : -0.1;
      const a = r[k],
        b = r[k + 1],
        hz = Math.abs(b[0] - a[0]) > 0.2;
      const toLeft = hz ? b[0] < a[0] : b[1] > a[1];
      return {
        x: a[0] + (b[0] - a[0]) * u + (hz ? 0 : off),
        y: a[1] + (b[1] - a[1]) * u + (hz ? off : 0),
        kind: go ? 0 : 1,
        flip: go === toLeft,
      };
    }
    const w = i.walk!;
    const dx = w.b[0] - w.a[0],
      dy = w.b[1] - w.a[1],
      len = Math.hypot(dx, dy) || 1;
    let t = w.once
      ? (w.t + (T * 0.25) / len) % 1
      : (w.t * 2 + (T * w.v * 1.6) / len) % 2;
    const fw = t < 1;
    if (!fw) t = 2 - t;
    return {
      x: w.a[0] + dx * t,
      y: w.a[1] + dy * t,
      kind: i.kind ?? 1,
      flip: (dx - dy) * (fw ? 1 : -1) < 0,
    };
  }

  private drawGround(v: Rect, view: Rect | null = null): void {
    const W = this.W,
      cap = W.cap,
      [a, b, c, d] = cap.bounds;
    quad(a - 4, b - 4, c + 4, d + 4, C.kusa);
    const river = (
      at: (y: number) => number,
      w: number,
      y0: number,
      y1: number,
      wob: boolean,
    ) => {
      const mid = (y: number) => at(y) + (wob ? Math.sin(y * 0.35) * 0.15 : 0);
      const band = (k: number): Pt[] => {
        const L: Pt[] = [],
          R: Pt[] = [];
        for (let y = y0; y <= y1; y += 0.5) {
          L.push(P(mid(y) - k, y));
          R.push(P(mid(y) + k, y));
        }
        return [...L, ...R.reverse()];
      };
      poly(band(w), wob ? "#e6dbb6" : "#d8c79d", INK, 0.7);
      poly(band(w * 0.72), C.mizu, null);
      for (let y = y0; y < y1; y += 0.8)
        line(P(mid(y), y), P(mid(y), y + 0.35), "rgba(255,255,255,.55)", 1);
    };
    if (W.founded) {
      for (const r of cap.areas) {
        quad(...r, C.michi, "#c9b384");
        for (
          let x = Math.max(r[0], Math.floor(v[0]));
          x < Math.min(r[2], v[2]);
          x++
        )
          for (
            let y = Math.max(r[1], Math.floor(v[1]));
            y < Math.min(r[3], v[3]);
            y++
          ) {
            const p = P(x + 0.5, y + 0.5);
            if (
              view &&
              (p[0] < view[0] - A ||
                p[0] > view[2] + A ||
                p[1] < view[1] - A ||
                p[1] > view[3] + A)
            )
              continue;
            // 大路（4町ごと）は小路より広い
            const m = (n: number) => (((n % 4) + 4) % 4 === 0 ? 0.13 : 0.07);
            const col =
              (x * 7 + y * 13) % 5 === 0
                ? "#dfd3a0"
                : (x * 3 + y * 5) % 4 === 0
                  ? "#e6d3a6"
                  : C.tsuchi;
            quad(x + m(x), y + m(y), x + 1 - m(x + 1), y + 1 - m(y + 1), col);
          }
      }
      if (W.roadOn || W.roadNow) {
        const y0 = W.roadOn ? 8 : 36 - 28 * W.f;
        quad(15.45, y0, 16.55, 36, "#f7ecd2", "#c9b384");
        for (const x of [15.52, 16.48]) line(P(x, y0), P(x, 36), C.mizuL, 2);
      }
    }
    for (const [x, y0, y1] of cap.canal)
      river(() => x, W.founded ? 0.1 : 0.14, y0, y1, false);
    if (cap.kamo) river((y) => kamoAt(cap, y), 0.55, b - 4, d + 4, true);
    for (const q of W.ground) {
      if ("pond" in q) ike(...q.r, q.pond);
      else quad(...q.r, q.c, "#c2a873");
    }
  }

  private drawCloud(c: Cloud, [l, t, r, b]: Rect): void {
    if (
      c.p[0] + c.w < l ||
      c.p[0] - c.w > r ||
      c.p[1] + c.sp + c.w * 0.4 < t ||
      c.p[1] - c.sp - c.w * 0.4 > b
    )
      return;
    for (let k = 0; k < c.n; k++) {
      const u = c.n === 1 ? 0 : k / (c.n - 1) - 0.5;
      const drift = this.still
        ? 0
        : Math.sin(this.time * 0.22 + c.seed + k) * 7;
      put(
        kumoSprite(Math.round(c.w * (1 - 0.5 * Math.abs(u))), (c.seed + k) % 9),
        c.p[0] + drift,
        c.p[1] + u * c.sp * 1.3,
      );
    }
    if (c.t && this.cam.s > 0.5) {
      const g = this.ctx;
      g.font = `800 12px ${SERIF}`;
      g.textAlign = "center";
      g.lineWidth = 3;
      g.strokeStyle = C.kinL;
      g.strokeText(c.t, c.p[0], c.p[1] + 4);
      g.fillStyle = "#6b4c16";
      g.fillText(c.t, c.p[0], c.p[1] + 4);
    }
  }

  /** 組み上がる途中の建物：〜45% 骨組みが伸びる、40%〜 建物が下から姿を見せる */
  private drawRise(g: CanvasRenderingContext2D, i: Item): void {
    const s = i.s,
      at = i.p,
      f = i.rise ?? 0;
    if (!s || !at) return;
    const rk = i.rk ?? 1;
    const w = (i.hw ?? 0.8) * rk,
      d = (i.hd ?? 0.8) * rk;
    const hw = w / 2 + 0.06,
      hd = d / 2 + 0.06,
      H = 34,
      fr = Math.min(1, f / 0.45),
      rv = Math.max(0, (f - 0.4) / 0.6),
      z = H * fr;
    const nx = Math.max(2, Math.round(hw * 7)),
      ny = Math.max(2, Math.round(hd * 7));
    const L = "#b07c4b",
      S = "#9a6a3e";
    const frame = (front: boolean) => {
      const Y = front ? hd : -hd,
        X = front ? hw : -hw;
      for (let k = 0; k <= nx; k++)
        line(
          P(-hw + (2 * hw * k) / nx, Y),
          P(-hw + (2 * hw * k) / nx, Y, z),
          L,
          2,
        );
      for (let k = 0; k <= ny; k++)
        line(
          P(X, -hd + (2 * hd * k) / ny),
          P(X, -hd + (2 * hd * k) / ny, z),
          S,
          2,
        );
      for (const h of [0.45, 0.97]) {
        const Z = H * h;
        if (Z > z + 1) continue;
        line(P(-hw, Y, Z), P(hw, Y, Z), L, 2);
        line(P(X, hd, Z), P(X, -hd, Z), S, 2);
      }
    };
    g.save();
    g.translate(at[0], at[1]);
    g.scale(1 / rk, 1 / rk);
    quad(-hw - 0.1, -hd - 0.1, hw + 0.1, hd + 0.1, C.ishi, INK);
    frame(false);
    if (rv > 0) {
      const top = s.b[1] * rk + 12,
        bot = ((w + d) * A) / 4 + 6;
      g.save();
      g.beginPath();
      g.rect(s.b[0] * rk, bot - (bot - top) * rv, (s.b[2] - s.b[0]) * rk, 400);
      g.clip();
      g.scale(rk, rk);
      put(s, 0, 0);
      g.restore();
    }
    frame(true);
    if (fr >= 1 && rv < 0.95) {
      const along = w >= d;
      const a = along ? P(-hw * 0.6, 0, H + 18) : P(0, -hd * 0.6, H + 18),
        b = along ? P(hw * 0.6, 0, H + 18) : P(0, hd * 0.6, H + 18);
      line(a, b, L, 2.4);
      for (const x of [-hw, hw])
        for (const y of [-hd, hd])
          line(P(x, y, H), (along ? x < 0 : y < 0) ? a : b, L, 1.8);
    }
    g.restore();
  }

  /** 今の大きさで出す名札か */
  private shows(a: Label): boolean {
    const s = this.cam.s;
    if (a.min) return s >= a.min;
    if (a.max && s >= a.max) return false;
    return s >= PEOPLE_SCALE || a.now;
  }

  /** 名札：縦書きの短冊（工事中は朱） */
  private drawTag(x: number, y: number, a: Label): void {
    const g = this.ctx,
      ch = [...a.t.replace(/（.*）/, "")],
      fs = a.now ? 14 : a.min ? 10 : 12;
    const w = fs + (a.min && !a.now ? 6 : 9),
      h = ch.length * (fs + 1) + 9,
      X = x - w / 2,
      Y = y - h - 4;
    g.fillStyle = a.now ? "#b94a33" : "#fbf5e6";
    g.strokeStyle = a.now ? "#7c2e1f" : "#a98d55";
    g.lineWidth = 1;
    g.beginPath();
    g.rect(X, Y, w, h);
    g.fill();
    g.stroke();
    g.fillStyle = a.now ? "#fff8e8" : "#3d2f26";
    g.font = `800 ${fs}px ${SERIF}`;
    g.textAlign = "center";
    ch.forEach((c, i) =>
      g.fillText(c, X + w / 2, Y + 4 + (i + 0.86) * (fs + 1)),
    );
  }

  // ---- 小さな全体図 ----
  private drawMini(): void {
    const D = this.dpr,
      bg = document.createElement("canvas"),
      g = bg.getContext("2d");
    this.mini.width = bg.width = MINI_W * D;
    this.mini.height = bg.height = MINI_H * D;
    if (!g) return;
    const b = this.bounds(),
      k = Math.min(MINI_W / (b[2] - b[0]), MINI_H / (b[3] - b[1]));
    this.miniK = k;
    g.fillStyle = C.kusa;
    g.fillRect(0, 0, bg.width, bg.height);
    g.setTransform(
      k * D,
      0,
      0,
      k * D,
      (MINI_W / 2 - (k * (b[0] + b[2])) / 2) * D,
      (MINI_H / 2 - (k * (b[1] + b[3])) / 2) * D,
    );
    withTarget(g, () => {
      this.drawGround([-5, -7, 53, 47]);
      for (const i of this.W.items)
        if (i.s && i.p && i.rise === undefined) put(i.s, i.p[0], i.p[1]);
    });
    const now = this.W.labels.filter((l) => l.now && !l.min);
    g.fillStyle = "#b94a33";
    for (const l of now) {
      g.beginPath();
      g.arc(l.p[0], l.p[1] + 60, 90, 0, 7);
      g.fill();
    }
    this.miniBg = bg;
  }
  private drawMiniView(): void {
    const g = this.mini.getContext("2d");
    if (!g || !this.miniBg) return;
    const { dpr: D, cam, vw, vh, miniK: k } = this,
      b = this.bounds();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.miniBg, 0, 0);
    g.setTransform(D, 0, 0, D, 0, 0);
    const x = MINI_W / 2 + (cam.x - (b[0] + b[2]) / 2) * k,
      y = MINI_H / 2 + (cam.y - (b[1] + b[3]) / 2) * k;
    g.strokeStyle = "#b94a33";
    g.lineWidth = 1.6;
    g.strokeRect(
      x - (vw / 2 / cam.s) * k,
      y - (this.cy() / cam.s) * k,
      (vw / cam.s) * k,
      (vh / cam.s) * k,
    );
  }
}

/** 完成の知らせの絵：建った名所だけを1枚に描く */
export function drawSite(
  cv: HTMLCanvasElement,
  st: WorldState,
  site: Site,
): void {
  const g = cv.getContext("2d");
  if (!g) return;
  const D = Math.min(MAX_DPR, window.devicePixelRatio || 1),
    w = cv.clientWidth,
    h = cv.clientHeight;
  cv.width = w * D;
  cv.height = h * D;
  const W = makeWorld(st),
    [a, b, c, d] = site.r,
    span = (c - a + d - b) * A;
  const p = P((a + c) / 2, (b + d) / 2),
    k = Math.min(2.2, w / (span + 30), h / (span / 2 + 70));
  g.setTransform(
    k * D,
    0,
    0,
    k * D,
    (w / 2 - p[0] * k) * D,
    (h / 2 + 14 - p[1] * k) * D,
  );
  withTarget(g, () => {
    quad(a - 12, b - 12, c + 12, d + 12, C.kusa);
    quad(a - 0.2, b - 0.2, c + 0.2, d + 0.2, C.michi);
    for (const q of W.ground) {
      if (q.r === site.r && "c" in q) quad(...q.r, q.c, "#c2a873");
      else if (q.r === site.pond && "pond" in q) ike(...q.r, 1);
    }
    for (const i of W.items)
      if (i.s && i.p && inSite(site.r, ...inv(i.p[0], i.p[1])))
        put(i.s, i.p[0], i.p[1]);
    if (site.fest)
      W.items
        .filter((i) => i.walk?.once)
        .slice(0, 8)
        .forEach((i, n) => {
          const q = P(a + 0.6 + n * 0.85, (b + d) / 2);
          g.save();
          g.translate(q[0], q[1]);
          g.scale(1.6, 1.6);
          put(
            i.ox ? gisshaSprite() : hitoSprite(i.kind ?? 2, i.col ?? 0),
            0,
            0,
          );
          g.restore();
        });
  });
}
