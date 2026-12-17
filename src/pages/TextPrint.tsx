/**
 * 品詞分解プリント（/read/texts/:textId/print）
 * 教材データ（texts-v3）から、語ごとの文法ラベル付きの紙面を組む。既定は縦書き（A4横）、?mode=yoko で横書き（A4縦）。
 * 「印刷・PDFで保存」でブラウザの印刷を開く（iPad は共有→PDF でも保存できる）。
 * 紙面の作りは配布プリントの生成スクリプト（F:\A2A\teaching\補助プリント\品詞分解\make_hinshi_pdf.py）と同じ。
 */
import { useEffect, useRef, useState, type ReactNode, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { KobunText } from "@/lib/kobun/types";
import { fetchJsonAsset } from "@/lib/fetchJson";
import { displayTranslations, splitHokan, type Chikugo } from "@/lib/kobun/chikugo";
import { hinshiLabel, toCells, type HinshiCell } from "@/lib/kobun/hinshiLabel";
import { circled, findKoou, koouMarks } from "@/lib/kobun/koou";
import { logEvent } from "@/lib/learningEvents";
import { printResultEvent } from "@/lib/kobun/printResult";

const COLORS = { yo: "#1f5fbf", jd: "#c62828", js: "#2e7d32", kei: "#7b1fa2", koou: "#d35400" };
// 縦書き1枚の枠。iPhone・iPad の Safari は @page の余白を使わず、自分の余白（上下にURL・日付の帯）を取る。
// 268×180mm では iOS の印刷で縦横とも収まらず、1枚が2ページに割れた（2026-12-07 教員の端末）。
// 250×160mm でも、iOS は枠を紙の幅いっぱいに拡大して（約1.08倍）印刷し、下が約4mm 次のページに出た（同日 教員の端末）。
// プレビュー写真の実測で、iOS の印刷範囲は A4横で 幅約270×高さ約169mm（縦÷横 ≒ 0.62）。
// 拡大は横幅に合わせて掛かるので、効くのは縦横比。縦÷横を 0.58 にして、拡大されても縦に約8mm の余裕を残す。
const SHEET_W_MM = 250;
const SHEET_H_MM = 145;
const PX_PER_MM = 96 / 25.4;

/** 1枚分：紙面全体を右から並べた帯のうち [from, to) の範囲（px、帯の右端から）。first はその範囲の最初のブロック番号 */
interface Sheet {
  from: number;
  to: number;
  first: number;
  last: number;
  /** 帯をどれだけ右へずらして見せるか（from − 最初のブロックの始まり ＋ そのブロックの右の余白） */
  offset: number;
}

/**
 * 縦書きの割り付け。測定用の枠（.hp-measure）に紙面の全ブロック（見出し・書誌・凡例・各文・奥付）を
 * 右から1本の帯として並べ、1枚の幅に収まるところで切る。切れ目はブロックの始まり（文を途中で割らない）。
 * 1枚より幅のある文だけは、文の中の列の切れ目（語・訳の行の間）でも切る（語と文法ラベルの組は割らない）。
 */
function paginate(box: HTMLElement): Sheet[] {
  const right = box.getBoundingClientRect().right;
  const limit = SHEET_W_MM * PX_PER_MM;
  const kids = Array.from(box.children) as HTMLElement[];
  if (!kids.length) return [];
  const span = (r: DOMRect) => [right - r.right, right - r.left] as const;
  const starts = kids.map((el) => span(el.getBoundingClientRect())[0]);
  const ends = kids.map((el) => span(el.getBoundingClientRect())[1]);
  const total = Math.max(...ends);
  const cuts = new Set<number>(starts.slice(1));
  kids.forEach((el, i) => {
    if (ends[i] - starts[i] <= limit) return;
    // 幅のある文：割ってはいけない単位（語の組・番号）と、地の文の各行の範囲を集め、その隙間を切れ目にする
    const iv: [number, number][] = [];
    el.querySelectorAll(".hp-cell, .hp-no").forEach((c) => iv.push([...span(c.getBoundingClientRect())]));
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement?.closest(".hp-cell, .hp-no") || !n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of Array.from(range.getClientRects())) iv.push([...span(r)]);
    }
    iv.sort((a, b) => a[0] - b[0]);
    let end = -Infinity;
    for (const [a, b] of iv) {
      if (a > end + 0.5 && end > -Infinity) cuts.add(a);
      end = Math.max(end, b);
    }
  });
  const cand = [...cuts, total].sort((a, b) => a - b);
  const sheets: Sheet[] = [];
  let from = 0;
  while (from < total - 0.5) {
    let to = from + limit;
    for (const c of cand) if (c > from + 0.5 && c <= from + limit) to = c;
    to = Math.min(to, total);
    let first = 0;
    while (first < kids.length - 1 && ends[first] <= from + 0.5) first++;
    let last = first;
    while (last < kids.length - 1 && starts[last + 1] < to - 0.5) last++;
    const offset = from - starts[first] + (parseFloat(getComputedStyle(kids[first]).marginRight) || 0);
    sheets.push({ from, to, first, last, offset });
    from = to;
  }
  return sheets;
}

// 縦書きの印刷（2026-12-07 作り直し）：
// 前は印刷時に html ごと vertical-rl にしてブラウザにページを割らせていたが、iPhone・iPad の Safari では
// 白紙のページしか出ずPDFにできなかった。そこで縦書きは、A4横1枚分の枠（.hp-sheet）を自前で作り、
// 枠の中だけを縦書きにして文を詰める（html は横書きのまま、枠ごとに改ページ）。
// 割り付けは画面に出さない測定用の枠（.hp-measure）で各ブロックの幅を測って決める。
// 画面では紙面（.hp-page）だけを縦書きの横スクロール枠にする（html を縦書きにすると iOS でボタンのタップ位置がずれる）。
// この画面にいる間だけ html に class を付け、離れたら外す。
const CSS = `
.hp-root { font-family: "Noto Serif JP", "Yu Mincho", "YuMincho", serif; color: #111; background: #fff; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
.hp-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.hp-bar { font-family: "Noto Sans JP", sans-serif; writing-mode: horizontal-tb; position: sticky; top: 0; z-index: 10;
  display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 8px 12px; background: #fff; border-bottom: 2px solid #111; }
.hp-bar a, .hp-bar button { touch-action: manipulation; font-size: 13px; font-weight: 700; border: 2px solid #111; border-radius: 999px; padding: 6px 14px; background: #fff; color: #111; }
.hp-bar .hp-primary { background: #111; color: #fff; }
.hp-bar .hp-note { font-size: 11px; color: #555; }
/* 印刷できないときの案内（ボタン帯の中の1段。帯と一緒に画面の上に残る） */
.hp-guide { flex-basis: 100%; font-size: 13px; line-height: 1.7; background: #fff8e1; border: 1px solid #111; border-radius: 8px; padding: 8px 10px; }
.hp-guide b { display: block; font-size: 14px; }
.hp-guide-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 6px; }
.hp-guide a { text-decoration: none; }
.hp-guide input { flex: 1; min-width: 10em; font-size: 12px; padding: 5px 8px; border: 1px solid #999; border-radius: 6px; background: #fff; color: #333; }
.hp-guide small { display: block; font-size: 11px; color: #555; margin-top: 4px; }
.hp-page { padding: 12mm; }
.hp-paper h1 { font-size: 20pt; margin: 0; letter-spacing: .12em; }
.hp-meta { font-size: 9.5pt; color: #444; }
.hp-legend { font-family: "Noto Sans JP", sans-serif; font-size: 7.5pt; color: #333; line-height: 1.7; }
.hp-legend span { display: inline-block; }
.hp-legend i { display: inline-block; width: 3mm; height: 3mm; border-radius: .6mm; }
.hp-sent { display: flex; gap: 2.5mm; break-inside: avoid; }
.hp-no { font-family: "Noto Sans JP", sans-serif; font-size: 8pt; font-weight: 700; color: #fff; background: #333; border-radius: 50%;
  width: 5mm; height: 5mm; line-height: 5mm; text-align: center; flex: none; }
.hp-main { flex: 1; }
.hp-orig { font-size: 10pt; color: #555; line-height: 1.6; }
.hp-row { display: flex; flex-wrap: wrap; align-items: flex-start; row-gap: 2mm; }
.hp-cell { display: inline-flex; flex-direction: column; align-items: center; }
/* 語の切れ目の点線は、border の dashed・dotted を使わず、小さな四角の繰り返し（背景）で塗る。Safari 系では、.5pt の線は太さ 0 になって消え、
   太くしても、位置が 1024px に当たる点線は最初の1点しか描かれなかった（2026-12-16 ユーザーの写真と実測）。
   場所は透明な border で取る。印刷で背景が出るのは .hp-root の print-color-adjust による */
.hp-cell, .hp-seg { background-origin: border-box; background-clip: border-box; background-repeat: no-repeat; }
.hp-cell:last-child { border: none !important; background-image: none !important; }
/* 1語が長いとき（導入のあらすじが1語扱いになっている教材など）は折り返す。縦書きの枠は高さが決まっているので、折り返さないと列の下で切れる */
.hp-long { max-inline-size: 100%; }
.hp-long .hp-wl { flex-wrap: wrap; }
.hp-long, .hp-long .hp-wl, .hp-long .hp-w, .hp-long .hp-p { white-space: normal; }
.hp-wl { display: flex; align-items: flex-start; white-space: nowrap; }
.hp-w, .hp-p { font-size: 15pt; line-height: 1.25; white-space: nowrap; }
.hp-lab { font-family: "Noto Sans JP", sans-serif; display: flex; flex-direction: column; align-items: center; font-size: 7pt; line-height: 1.25; white-space: nowrap; }
.hp-l1 { font-weight: 700; }
.hp-l3 { color: #666; font-size: 6.3pt; }
.hp-mk { color: ${COLORS.koou}; font-weight: 700; font-size: 7pt; }
.hp-koou { font-family: "Noto Sans JP", sans-serif; font-size: 8pt; color: ${COLORS.koou}; line-height: 1.6; }
.hp-koou b { margin-inline-end: 2mm; }
.hp-koou span { margin-inline-end: 3mm; }
.hp-yo .hp-w { border-color: ${COLORS.yo}; } .hp-yo .hp-l1 { color: ${COLORS.yo}; }
.hp-jd .hp-w { border-color: ${COLORS.jd}; } .hp-jd .hp-l1 { color: ${COLORS.jd}; }
.hp-js .hp-w { border-color: ${COLORS.js}; } .hp-js .hp-l1 { color: ${COLORS.js}; }
.hp-kei .hp-w { border-color: ${COLORS.kei}; } .hp-kei .hp-l1, .hp-kei .hp-l2 { color: ${COLORS.kei}; }
.hp-etc .hp-l1 { color: #555; }
.hp-tr { font-size: 9pt; color: #333; background: #f3f3f3; border-radius: 1mm; line-height: 1.6; }
/* 逐語訳（2026-10-25 ユーザー指示）：語の訳の区切りに点線、補った語（ ）は薄く。原文の行には点線を入れない（ユーザー指示） */
.hp-seg + .hp-seg { border-inline-start: 1px solid transparent; padding-inline-start: .3em; margin-inline-start: .3em; }
html.hp-tate .hp-seg + .hp-seg { background-image: repeating-linear-gradient(to right, #666 0 1.5px, transparent 1.5px 3px); background-size: 100% 1px; background-position: 0 0; }
html.hp-yoko .hp-seg + .hp-seg { background-image: repeating-linear-gradient(to bottom, #666 0 1.5px, transparent 1.5px 3px); background-size: 1px 100%; background-position: 0 0; }
.hp-hokan { color: #8a8a8a; }
.hp-foot { font-family: "Noto Sans JP", sans-serif; font-size: 7pt; color: #777; }

/* 縦書き */
html.hp-tate .hp-page { writing-mode: vertical-rl; }
/* 枠（.hp-sheet）は横書きのまま大きさと改ページだけを持ち、縦書きは中の .hp-clip にする。
   縦書きの箱に直接 改ページ・固定の高さを付けると、Chrome で1枚ごとに白紙のページが挟まった（2026-12-07 実測）。
   .hp-clip はその1枚に見せる幅で切り抜く窓、.hp-strip は測定用の枠と同じ並びの帯で、右へずらして窓に合わせる。 */
html.hp-tate .hp-sheet, html.hp-tate .hp-measure { width: ${SHEET_W_MM}mm; height: ${SHEET_H_MM}mm; }
html.hp-tate .hp-sheet { overflow: hidden; margin: 0 auto; }
html.hp-tate .hp-clip { writing-mode: vertical-rl; height: 100%; margin-left: auto; overflow: hidden; }
html.hp-tate .hp-strip { display: flow-root; }
html.hp-tate .hp-measure { writing-mode: vertical-rl; }
html.hp-tate .hp-sheet + .hp-sheet { break-before: page; page-break-before: always; }
html.hp-tate .hp-measure { position: absolute; left: -10000px; top: 0; visibility: hidden; pointer-events: none; }
.hp-sheets { display: none; }
html.hp-tate .hp-paper h1 { margin-left: 1mm; }
html.hp-tate .hp-meta { margin-block-end: 2mm; }
html.hp-tate .hp-legend { border-block-end: 1.2pt solid #111; padding-block-end: 2mm; margin-block-end: 3mm; }
html.hp-tate .hp-legend span { margin-block-end: 1mm; margin-inline-end: 4mm; }
html.hp-tate .hp-legend i { margin-block-end: 1mm; }
html.hp-tate .hp-sent { padding-block: 2.2mm 2.6mm; border-block-end: .4pt solid #bbb; }
html.hp-tate .hp-no { text-combine-upright: all; }
html.hp-tate .hp-orig { margin-block-end: 1.2mm; }
html.hp-tate .hp-cell { padding-inline: .9mm; border-inline-end: 1px solid transparent; background-image: repeating-linear-gradient(to right, #888 0 3px, transparent 3px 5px); background-size: 100% 1px; background-position: 0 100%; }
html.hp-tate .hp-w { padding-inline: .3mm; border-block-end: 1.6pt solid transparent; }
html.hp-tate .hp-lab { margin-block-start: .4mm; }
html.hp-tate .hp-tr { padding: 2mm 1.2mm; margin-block-start: 1.8mm; }
html.hp-tate .hp-koou { margin-block-start: 1.6mm; }
html.hp-tate .hp-foot { margin-block-start: 3mm; }

/* 横書き */
html.hp-yoko .hp-meta { margin-bottom: 2mm; }
html.hp-yoko .hp-legend { border-bottom: 1.2pt solid #111; padding-bottom: 2mm; margin-bottom: 3mm; }
html.hp-yoko .hp-legend span { margin-right: 4mm; }
html.hp-yoko .hp-legend i { margin-right: 1mm; vertical-align: -0.4mm; }
html.hp-yoko .hp-sent { padding: 2.2mm 0 2.6mm; border-bottom: .4pt solid #bbb; }
html.hp-yoko .hp-no { margin-top: 1mm; }
html.hp-yoko .hp-orig { margin-bottom: 1.2mm; }
html.hp-yoko .hp-cell { padding: 0 .9mm; border-right: 1px solid transparent; background-image: repeating-linear-gradient(to bottom, #888 0 3px, transparent 3px 5px); background-size: 1px 100%; background-position: 100% 0; }
html.hp-yoko .hp-w { padding: 0 .3mm; border-bottom: 1.6pt solid transparent; }
html.hp-yoko .hp-lab { margin-top: .4mm; }
html.hp-yoko .hp-koou { margin-top: 1.4mm; }
html.hp-yoko .hp-tr { padding: 1.2mm 2mm; margin-top: 1.8mm; line-height: 1.5; }
html.hp-yoko .hp-foot { margin-top: 3mm; }

@media screen {
  html.hp-tate .hp-root { display: flex; flex-direction: column; height: 100vh; height: 100dvh; }
  html.hp-tate .hp-bar { flex: none; }
  html.hp-tate .hp-page { flex: 1; min-height: 0; overflow-x: auto; overflow-y: hidden; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
}
@media print {
  .hp-bar { display: none !important; }
  html.hp-tate .hp-page, html.hp-tate .hp-measure { display: none !important; }
  html.hp-tate .hp-sheets { display: block; }
  .hp-page { padding: 0; }
  html, body { background: #fff !important; }
  html.hp-tate body { margin: 0; }
}
`;

/**
 * 上のボタン帯のタップ。iOS Safari は紙面の横スクロールが惰性で動いている間のタップを
 * 「スクロールを止める操作」に使い、click を出さないことがある。指を離した時点（pointerup）で動かし、
 * 続いて来る click は捨てる。マウス・キーボードは従来どおり click で動く。
 */
function useTap() {
  const down = useRef<{ x: number; y: number; el: EventTarget } | null>(null);
  const firedAt = useRef(0);
  return (action: () => void) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      down.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, el: e.currentTarget };
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const d = down.current;
      down.current = null;
      if (!d || d.el !== e.currentTarget || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
      firedAt.current = Date.now();
      action();
    },
    onClick: (e: ReactMouseEvent) => {
      // リンクの Ctrl/⌘/Shift+クリック（新しいタブ・窓で開く）はブラウザに任せる
      if (e.currentTarget instanceof HTMLAnchorElement && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      if (Date.now() - firedAt.current < 800) return;
      action();
    },
  });
}

// 印刷できない開き方（2026-12-08 教員の報告「ホームに置いてアプリ化するとPDFにできない iPhone がある」）：
// iPhone・iPad のホーム画面に置いたアプリ（standalone）では、window.print() が無反応になる端末がある（エラーも出ない）。
// できる端末もある（教員の確認）ので、印刷は必ず呼ぶ。印刷の画面が開かなかったときだけ、ブラウザで開く案内を出す。
// どの端末で開かないのかはまだ分かっていない。原因を探るために、押した結果（開いたか・開き方・ブラウザの種類）を
// 学習の記録（learning_events）に1件残す（logPrintResult）。

/** iPhone・iPad のホーム画面に置いたアプリか。navigator.standalone は iOS だけが持つ */
function isIosStandalone(): boolean {
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  const ua = window.navigator.userAgent;
  return /iP(hone|ad|od)/.test(ua) || (ua.includes("Macintosh") && window.navigator.maxTouchPoints > 1);
}

/** Safari で開くアドレス（x-safari-https:）。Apple の文書に無い方式で、開かない版がある。開かないときのためにリンクのコピーも出す */
function safariUrl(href: string): string {
  return href.replace(/^http(s?):\/\//, "x-safari-http$1://");
}

/** 印刷の画面が開いたかを待つ時間。開けば beforeprint が来る */
const PRINT_WAIT_MS = 1500;

type PrintGuide = "standalone" | "noprint";

/** 画面の開き方（manifest の display-mode）。どれにも当たらなければ空 */
function displayMode(): string {
  return ["standalone", "fullscreen", "minimal-ui", "browser"].find((m) => window.matchMedia(`(display-mode: ${m})`).matches) ?? "";
}

/** 印刷のボタンを押した結果を1件残す（原因を探るため。2026-12-08。中身の決まりは lib/kobun/printResult） */
function logPrintResult(textId: string, yoko: boolean, opened: boolean): void {
  logEvent(
    printResultEvent({
      textId,
      yoko,
      opened,
      standalone: (window.navigator as Navigator & { standalone?: boolean }).standalone,
      displayMode: displayMode(),
      userAgent: window.navigator.userAgent,
    }),
  );
}

/** これより長い語は折り返す（古文の語はふつう数字。導入のあらすじが1語になっている教材だけが該当） */
const LONG_WORD = 20;

function Cell({ c, marks }: { c: HinshiCell; marks?: string[] }) {
  const long = c.pre.length + c.text.length + c.punct.length > LONG_WORD ? " hp-long" : "";
  if (!c.token) {
    return (
      <span className={`hp-cell hp-none${long}`}>
        <span className="hp-w">{c.pre}</span>
      </span>
    );
  }
  const l = hinshiLabel(c.token);
  return (
    <span className={`hp-cell hp-${l.kind}${long}`}>
      <span className="hp-wl">
        {c.pre && <span className="hp-p">{c.pre}</span>}
        <span className="hp-w">{c.text}</span>
        {c.punct && <span className="hp-p">{c.punct}</span>}
      </span>
      <span className="hp-lab">
        {l.top && <span className="hp-l1">{l.top}</span>}
        {l.bottom && <span className="hp-l2">{l.bottom}</span>}
        {l.base && <span className="hp-l3">〔{l.base}〕</span>}
        {marks?.map((m) => (
          <span className="hp-mk" key={m}>{m}</span>
        ))}
      </span>
    </span>
  );
}

export default function TextPrint() {
  const { textId = "" } = useParams<{ textId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const yoko = searchParams.get("mode") === "yoko";
  const [text, setText] = useState<KobunText | null>(null);
  const [error, setError] = useState(false);
  const [chikugo, setChikugo] = useState<Chikugo | null>(null);
  const navigate = useNavigate();
  const tap = useTap();
  const measureRef = useRef<HTMLDivElement>(null);
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [guide, setGuide] = useState<PrintGuide | null>(null);
  const [copied, setCopied] = useState<"ok" | "ng" | null>(null);

  const showGuide = (g: PrintGuide) => {
    setCopied(null);
    setGuide(g);
  };

  // 印刷を開く。印刷の画面が開かなかったら（beforeprint・afterprint が来なかったら）案内を出す。
  // ホーム画面のアプリでも開ける端末があるので、開き方では止めない。
  const startPrint = () => {
    let opened = false;
    const mark = () => {
      opened = true;
    };
    window.addEventListener("beforeprint", mark);
    window.addEventListener("afterprint", mark);
    setGuide(null);
    window.print();
    window.setTimeout(() => {
      window.removeEventListener("beforeprint", mark);
      window.removeEventListener("afterprint", mark);
      if (!opened) showGuide(isIosStandalone() ? "standalone" : "noprint");
      logPrintResult(textId, yoko, opened);
    }, PRINT_WAIT_MS);
  };

  const copyLink = () => {
    const done = (ok: boolean) => setCopied(ok ? "ok" : "ng");
    try {
      window.navigator.clipboard.writeText(window.location.href).then(() => done(true), () => done(false));
    } catch {
      done(false);
    }
  };

  useEffect(() => {
    if (!textId) return;
    fetchJsonAsset<KobunText>(`/texts-v3/${textId}.json`).then((r) => {
      if (r.ok) setText(r.data);
      else setError(true);
    });
    // 逐語訳があれば使う（無ければ従来の現代語訳だけ）
    fetchJsonAsset<Chikugo>(`/chikugo/${textId}.json`).then((r) => setChikugo(r.ok && r.data?.sentences ? r.data : null));
  }, [textId]);

  useEffect(() => {
    const cls = yoko ? "hp-yoko" : "hp-tate";
    document.documentElement.classList.add(cls);
    return () => document.documentElement.classList.remove(cls);
  }, [yoko]);

  useEffect(() => {
    if (text) document.title = `${text.title}　品詞分解`;
  }, [text]);

  // 縦書きの割り付け。字の形（Webフォント）がそろってから測る。逐語訳が後から届いたら測り直す。
  useEffect(() => {
    setSheets(null);
    if (yoko || !text) return;
    let alive = true;
    document.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        if (alive && measureRef.current) setSheets(paginate(measureRef.current));
      }),
    );
    return () => {
      alive = false;
    };
  }, [text, chikugo, yoko]);

  const page = yoko ? "@page { size: A4; margin: 14mm 13mm; }" : "@page { size: A4 landscape; margin: 12mm; }";
  const meta = text
    ? [text.source, (text as KobunText & { author?: string }).author, (text as KobunText & { era?: string }).era && `${(text as KobunText & { era?: string }).era}時代`]
        .filter(Boolean)
        .join("　")
    : "";

  // 紙面のブロック（見出し・書誌・凡例・各文・奥付）。画面の紙面・測定用の枠・印刷の枠で同じものを使う。
  const blocks: ReactNode[] = text
    ? [
        <h1 key="h1">{text.title}</h1>,
        <div className="hp-meta" key="meta">{meta}　｜　品詞分解</div>,
        <div className="hp-legend" key="legend">
          <span><i style={{ background: COLORS.yo }} />用言（活用の種類・活用形・〔終止形〕）</span>
          <span><i style={{ background: COLORS.jd }} />助動詞（意味・活用形）</span>
          <span><i style={{ background: COLORS.js }} />助詞（種類・はたらき）</span>
          <span><i style={{ background: COLORS.kei }} />敬語</span>
          <span>無印＝名詞など</span>
          <span>活用形：未・用・終・体・已・命</span>
          <span style={{ color: COLORS.koou }}>係①…結①＝係り結び　断＝断定「に」＋あり　呼＝呼応の副詞</span>
        </div>,
        ...text.sentences.map((s, i) => {
          const koou = findKoou(s.tokens);
          const marks = koouMarks(koou);
          return (
            <section className="hp-sent" key={s.id}>
              <div className="hp-no">{i + 1}</div>
              <div className="hp-main">
                <div className="hp-orig">{s.originalText}</div>
                <div className="hp-row">
                  {toCells(s.tokens).map((c, k) => (
                    <Cell c={c} key={k} marks={c.token ? marks.get(c.token.id) : undefined} />
                  ))}
                </div>
                {koou.length > 0 && (
                  <div className="hp-koou">
                    <b>呼応</b>
                    {koou.map((k) => (
                      <span key={k.no}>{circled(k.no)}{k.note}</span>
                    ))}
                  </div>
                )}
                {chikugo?.sentences[s.id]?.length ? (
                  <div className="hp-tr">逐語訳　{displayTranslations(chikugo.sentences[s.id]).map((t, k) => (
                    <span className="hp-seg" key={k}>{splitHokan(t).map((x, j) => (x.hokan ? <span className="hp-hokan" key={j}>{x.text}</span> : x.text))}</span>
                  ))}</div>
                ) : s.modernTranslation && <div className="hp-tr">訳　{s.modernTranslation}</div>}
              </div>
            </section>
          );
        }),
        <div className="hp-foot" key="foot">古文単（kobun-tan）教材データから作成</div>,
      ]
    : [];

  return (
    <div className="hp-root">
      <style>{CSS + page}</style>
      <div className="hp-bar">
        <Link to={`/read/texts/${textId}`} {...tap(() => navigate(`/read/texts/${textId}`))}>← 教材へ</Link>
        <button className="hp-primary" {...tap(startPrint)} disabled={!text || (!yoko && !sheets)}>
          印刷・PDFで保存
        </button>
        <button {...tap(() => setSearchParams(yoko ? {} : { mode: "yoko" }, { replace: true }))}>
          {yoko ? "縦書きにする" : "横書きにする"}
        </button>
        <span className="hp-note">印刷の画面で「PDFに保存」を選ぶとPDFになります</span>
        {guide && (
          <div className="hp-guide" role="status">
            <b>{guide === "standalone" ? "ホーム画面のアプリからは、印刷・PDFの保存ができない場合があります" : "印刷の画面が出ないときは"}</b>
            {guide === "standalone"
              ? "印刷の画面が出ないときは、同じページを Safari で開くと、PDFにできます。"
              : "アプリの中で開いた画面では、印刷できないことがあります。Safari や Chrome などのブラウザでこのページを開いてください。"}
            <div className="hp-guide-row">
              {isIos() && (
                <a
                  className="hp-primary"
                  href={safariUrl(window.location.href)}
                  {...tap(() => {
                    window.location.href = safariUrl(window.location.href);
                  })}
                >
                  Safari で開く
                </a>
              )}
              <button {...tap(copyLink)}>リンクをコピー</button>
              <button {...tap(() => setGuide(null))}>閉じる</button>
            </div>
            {copied === "ok" && <small>コピーしました。ブラウザのアドレスの欄に貼り付けて開いてください。</small>}
            {copied === "ng" && (
              <div className="hp-guide-row">
                <input readOnly value={window.location.href} onFocus={(e) => e.currentTarget.select()} aria-label="このページのアドレス" />
              </div>
            )}
            {copied === "ng" && <small>コピーできませんでした。上のアドレスを長押しでコピーしてください。</small>}
            <small>
              {isIos() && "Safari が開かないときは、リンクをコピーして Safari に貼り付けてください。"}
              ブラウザでは、もう一度ログインが必要なことがあります。
            </small>
          </div>
        )}
      </div>
      {error && <p style={{ padding: 16 }}>教材を読み込めませんでした。</p>}
      {text && <div className="hp-page hp-paper">{blocks}</div>}
      {text && !yoko && (
        <div className="hp-measure hp-paper" ref={measureRef} aria-hidden="true">
          {blocks}
        </div>
      )}
      {text && !yoko && sheets && (
        <div className="hp-sheets">
          {sheets.map((s, k) => (
            <div className="hp-sheet" key={k} data-from={s.from.toFixed(1)} data-to={s.to.toFixed(1)}>
              <div className="hp-clip hp-paper" style={{ width: `${s.to - s.from}px` }}>
                <div className="hp-strip" style={{ marginRight: `${-s.offset}px` }}>
                  {blocks.slice(s.first, s.last + 1)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
