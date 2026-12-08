import { describe, expect, it } from "vitest";
import { printResultEvent } from "../lib/kobun/printResult";

const base = { textId: "949859d6f5", yoko: false, opened: false, standalone: true, displayMode: "standalone", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)" };

describe("印刷のボタンを押した結果の記録", () => {
  it("教材の領域・開く・print・教材ID で残す（DB の決まり：area と action は決まった語、target_type は20字まで）", () => {
    const e = printResultEvent(base);
    expect(e.area).toBe("text");
    expect(e.action).toBe("open");
    expect(e.targetType).toBe("print");
    expect(e.targetType.length).toBeLessThanOrEqual(20);
    expect(e.targetId).toBe("949859d6f5");
    expect(e.format).toBe("tate");
    expect(printResultEvent({ ...base, yoko: true }).format).toBe("yoko");
  });

  it("開いたか・開き方・ブラウザの種類を ctx に入れる", () => {
    const e = printResultEvent(base);
    expect(e.ctx).toEqual({ opened: false, standalone: true, dm: "standalone", ua: base.userAgent });
    expect(printResultEvent({ ...base, opened: true }).ctx?.opened).toBe(true);
  });

  it("navigator.standalone が無いブラウザは null", () => {
    expect(printResultEvent({ ...base, standalone: undefined, displayMode: "browser" }).ctx?.standalone).toBeNull();
  });

  it("教材別・語別の集計に入らないよう、ctx.text は付けない", () => {
    expect(printResultEvent(base).ctx).not.toHaveProperty("text");
  });

  it("ブラウザの種類の文字列は 200 字まで", () => {
    const e = printResultEvent({ ...base, userAgent: "x".repeat(500) });
    expect(String(e.ctx?.ua)).toHaveLength(200);
  });
});
