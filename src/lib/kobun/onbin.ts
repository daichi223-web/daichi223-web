/**
 * 音便の判定（2026-12-16 ユーザー指示「たくましい、イ音便であることを示して」。品詞分解プリントのラベルに使う）。
 * データ（grammarTag）の品詞・活用の種類・活用形と、語の終わりの字だけで決まるものだけを返す。決まらないものは null（推測しない）。
 *   動詞・補助動詞：四段の連用形（書い・思う・飛ん・取つ）、ラ変・ナ変の連用形（あつ・死ん）、ラ変の連体形（あん）
 *   形容詞：連用形「〜う」、連体形「〜い」「〜ん」
 *   助動詞：べう・まじう など（連用形）、べい・まじい（連体形）、べかん・ざん など（連体形）
 * 「ん」を書かない形（あなり・なめり）は、語の形から決められないので出さない。
 */
import type { Token } from "./types";

export type Onbin = "イ音便" | "ウ音便" | "撥音便" | "促音便";

const last = (s: string) => s.slice(-1);

export function onbinOf(token: Pick<Token, "text" | "grammarTag">): Onbin | null {
  const tag = token.grammarTag;
  if (!tag) return null;
  const { pos, conjugationType: type = "", conjugationForm: form = "" } = tag;
  const end = last(token.text);
  const yo = form.startsWith("用");
  const tai = form.startsWith("体");
  if (pos === "動詞" || pos === "補助動詞") {
    if (yo && type.includes("四")) {
      const gyo = type[0];
      if (end === "い" && "カガサ".includes(gyo)) return "イ音便";
      if (end === "う" && "ハバマ".includes(gyo)) return "ウ音便";
      if (end === "ん" && "バマ".includes(gyo)) return "撥音便";
      if ((end === "つ" || end === "っ") && "タラハ".includes(gyo)) return "促音便";
    }
    if (yo && type.includes("ラ変") && (end === "つ" || end === "っ")) return "促音便";
    if (yo && type.includes("ナ変") && end === "ん") return "撥音便";
    if (tai && type.includes("ラ変") && end === "ん") return "撥音便";
    return null;
  }
  if (pos === "形容詞") {
    if (yo && end === "う") return "ウ音便";
    if (tai && end === "い") return "イ音便";
    if (tai && end === "ん") return "撥音便";
    return null;
  }
  if (pos === "助動詞") {
    if (yo && /^(べう|まじう|まほしう|たう)$/.test(token.text)) return "ウ音便";
    if (tai && /^(べい|まじい|まほしい|たい)$/.test(token.text)) return "イ音便";
    if (tai && /^(べかん|まじかん|ざん)$/.test(token.text)) return "撥音便";
  }
  return null;
}
