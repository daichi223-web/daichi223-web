import { describe, expect, it } from "vitest";
import { onbinOf } from "@/lib/kobun/onbin";
import { hinshiLabel } from "@/lib/kobun/hinshiLabel";

const t = (text: string, pos: string, conjugationType: string, conjugationForm: string, more = {}) => ({ text, grammarTag: { pos, conjugationType, conjugationForm, ...more } });

describe("音便の判定", () => {
  it("形が決まるものに種類を付ける", () => {
    expect(onbinOf(t("たくましい", "形容詞", "シク", "体"))).toBe("イ音便");
    expect(onbinOf(t("太う", "形容詞", "ク", "用"))).toBe("ウ音便");
    expect(onbinOf(t("置い", "動詞", "カ四", "用"))).toBe("イ音便");
    expect(onbinOf(t("のたまう", "動詞", "ハ四", "用"))).toBe("ウ音便");
    expect(onbinOf(t("組ん", "動詞", "マ四", "用"))).toBe("撥音便");
    expect(onbinOf(t("残つ", "動詞", "ラ四", "用"))).toBe("促音便");
    expect(onbinOf(t("あつ", "動詞", "ラ変", "用"))).toBe("促音便");
    expect(onbinOf(t("べう", "助動詞", "", "用"))).toBe("ウ音便");
  });
  it("音便でない形には付けない", () => {
    expect(onbinOf(t("老い", "動詞", "ヤ上二", "用"))).toBeNull();
    expect(onbinOf(t("待つ", "動詞", "タ四", "体"))).toBeNull();
    expect(onbinOf(t("持ち", "動詞", "タ四", "用"))).toBeNull();
    expect(onbinOf(t("思ふ", "動詞", "ハ四", "体"))).toBeNull();
    expect(onbinOf(t("らん", "助動詞", "", "体"))).toBeNull();
    expect(onbinOf(t("いみじう", "副詞", "", ""))).toBeNull();
  });
  it("プリントの札では活用形の後ろに出す", () => {
    expect(hinshiLabel(t("たくましい", "形容詞", "シク", "体")).bottom).toBe("体・イ音便");
    expect(hinshiLabel(t("のたまう", "動詞", "ハ四", "用", { honorific: "尊敬" })).bottom).toBe("用・ウ音便・尊敬");
  });
});
