/**
 * 品詞分解プリントの「印刷・PDFで保存」を押した結果の記録（原因を探るため。2026-12-08）。
 * iPhone・iPad のホーム画面に置いたアプリでは、印刷の画面が開く端末と開かない端末がある。
 * どの開き方・どのブラウザで開かないのかを、学習の記録（learning_events）から数えられるようにする。
 *
 * - 教材別・語別の集計に入らないよう、ctx.text は付けない
 *   （集計関数は target_type が text・guide のものか、ctx.text のあるものだけを教材に数える）。
 * - ブラウザの種類の文字列（userAgent）には、端末や人を特定する番号は入っていない。長さは 200 字まで。
 */
import type { LearningEvent } from "../learningEvents";

export interface PrintResultInput {
  textId: string;
  yoko: boolean;
  /** 印刷の画面が開いたか（beforeprint・afterprint が来たか） */
  opened: boolean;
  /** navigator.standalone（iOS だけが持つ。無ければ undefined） */
  standalone: boolean | undefined;
  /** manifest の display-mode（standalone・browser など。分からなければ空） */
  displayMode: string;
  userAgent: string;
}

export function printResultEvent(i: PrintResultInput): LearningEvent {
  return {
    area: "text",
    action: "open",
    targetType: "print",
    targetId: i.textId,
    format: i.yoko ? "yoko" : "tate",
    ctx: {
      opened: i.opened,
      standalone: typeof i.standalone === "boolean" ? i.standalone : null,
      dm: i.displayMode,
      ua: i.userAgent.slice(0, 200),
    },
  };
}
