import { useParams, useSearchParams, useLocation, Link } from "react-router-dom";
import { tokenIdFromHash } from "@/lib/returnTo";
import { useState, useEffect, useMemo, useRef, useCallback, Fragment } from "react";
import type {
  Sentence,
  KobunText,
  LayerId,
  LayerDefinition,
  TextAnalysis,
  ReadingGuide,
} from "@/lib/kobun/types";
import {
  initProgress,
  markTokenViewed,
  setCurrentLayer,
} from "@/lib/kobun/progress";
import { TokenizedText } from "@/components/kobun/TokenizedText";
import { useWordCard, type WordCardTokenInfo } from "@/components/kobun/useWordCard";
import { SelectionToolbar } from "@/components/kobun/SelectionToolbar";
import { LearningPointsPanel } from "@/components/kobun/LearningPointsPanel";
import { fetchJsonAsset } from "@/lib/fetchJson";
import { displayTranslations, splitHokan, type Chikugo, type ChikugoPair } from "@/lib/kobun/chikugo";
import { buildReadingTest, fetchManualTest } from "@/lib/kobun/readingTest";
import { resolveLayout, dropAttributionPairs, pieceText, type WakaLayout, type Piece, type RenderBlock } from "@/lib/kobun/wakaLayout";

type LoadError = "not-found" | "intercepted" | "network";

const LAYER_LABELS: Record<LayerId, string> = {
  1: "用言",
  2: "助動詞",
  3: "助詞",
  4: "敬語",
  5: "読解",
  6: "識別",
};

const LAYER_BG_CLASSES: Record<LayerId, string> = {
  1: "bg-layer-1",
  2: "bg-layer-2",
  3: "bg-layer-3",
  4: "bg-layer-4",
  5: "bg-layer-5",
  6: "bg-layer-6",
};

// 画面での並び。識別(6)は後から足したので、敬語(4)と読解(5)の間に置く。表示の番号は並び順
const LAYER_ORDER: LayerId[] = [1, 2, 3, 4, 6, 5];
const layerNo = (layer: LayerId) => LAYER_ORDER.indexOf(layer) + 1;

// レイヤー番号→ CSS variable 文字列（インラインスタイル用）
const layerVar = (layer: LayerId) => `var(--layer-${layer})`;

interface ReiwaLayerSelectorProps {
  layers: LayerDefinition[];
  currentLayer: LayerId;
  onChange: (layer: LayerId) => void;
}

function ReiwaLayerSelector({
  layers,
  currentLayer,
  onChange,
}: ReiwaLayerSelectorProps) {
  // 順序固定で並べる（layers 配列の存在有無で活性/非活性を判断。識別は教材データに定義が無く、いつでも開ける）
  const layerMap = new Map<LayerId, LayerDefinition>(
    layers.map((l) => [l.id, l])
  );

  return (
    <div className="flex gap-1 mt-2">
      {LAYER_ORDER.map((id) => {
        const def = layerMap.get(id);
        const label = LAYER_LABELS[id];
        const isActive = id === currentLayer;
        const isLocked =
          id === 6
            ? false
            : !def ||
              (id !== 5 && def.prerequisite ? def.prerequisite > currentLayer : false);

        if (isActive) {
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              className={`flex-1 py-1.5 rounded-lg text-[10px] font-extrabold border-2 border-rw-ink text-white transition-all ${LAYER_BG_CLASSES[id]}`}
              style={{ boxShadow: "0 2px 0 var(--rw-ink)" }}
              title={def?.label ?? label}
            >
              {layerNo(id)}・{label}
            </button>
          );
        }

        return (
          <button
            key={id}
            onClick={() => !isLocked && onChange(id)}
            disabled={isLocked}
            className={`flex-1 py-1.5 rounded-lg text-[10px] font-extrabold border-[1.5px] border-rw-rule bg-rw-bg transition-all ${
              isLocked
                ? "text-rw-ink-soft/40 cursor-not-allowed"
                : "text-rw-ink-soft hover:bg-rw-paper"
            }`}
            title={def?.label ?? label}
          >
            {layerNo(id)}・{label}
          </button>
        );
      })}
    </div>
  );
}

/** 教材が替わったら、識別の答え・開いた札・読み込んだ本文を前の教材から持ち越さないように、画面ごと作り直す */
export default function TextReader() {
  const { textId = "" } = useParams<{ textId: string }>();
  return <TextReaderBody key={textId} textId={textId} />;
}

function TextReaderBody({ textId }: { textId: string }) {
  const [searchParams] = useSearchParams();
  const layerParam = searchParams.get("layer");

  const [text, setText] = useState<KobunText | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [analysis, setAnalysis] = useState<TextAnalysis | null>(null);
  const [readingGuide, setReadingGuide] = useState<ReadingGuide | null>(null);
  // 逐語訳（品詞分解PDFと同じ形で現代語訳を出す。無い文は従来の現代語訳。2026-11-02 ユーザー指示）
  const [chikugo, setChikugo] = useState<Chikugo | null>(null);
  const [currentLayer, setLayer] = useState<LayerId>(
    (layerParam !== null ? Number(layerParam) : 1) as LayerId
  );
  const [showTranslation, setShowTranslation] = useState(false);
  // 和歌の構成（歌集名／詞書＋歌人名／歌。2026-11-08〜）。無い教材は1文＝1かたまり
  const [wakaLayout, setWakaLayout] = useState<WakaLayout | null>(null);
  // 歌の訳は「歌意」（現代語訳）を既定にし、逐語訳は切り替えで出す
  const [poemChikugo, setPoemChikugo] = useState(false);
  // 語の近くに浮かぶ短い解説カード（2026-10-16〜）。全教材でカードのみ。
  // 2026-11-02 ユーザー指示で「解説：従来」への切り替えボタンを廃止（localStorage kobun-word-card=off も読まない）。
  // 識別(6)は識別の出題を使う
  const cardMode = currentLayer !== 6;
  const CARD_BAND_H = 70; // 画面下のボタン列のおおよその高さ（カードを重ねない）
  // 識別レイヤーの「すべてやり直す」（数が変わると各文の答えを消す）
  const [shikiResetKey, setShikiResetKey] = useState(0);
  const [activeSentence, setActiveSentence] = useState<string | null>(null);

  useEffect(() => {
    if (!textId) return;
    fetchJsonAsset<KobunText>(`/texts-v3/${textId}.json`).then((r) => {
      if (r.ok) setText(r.data);
      else setLoadError(r.kind);
    });
  }, [textId]);

  useEffect(() => {
    if (!textId) return;
    fetchJsonAsset<TextAnalysis>(`/analysis/${textId}.json`).then((r) => {
      setAnalysis(r.ok ? r.data : null);
    });
  }, [textId]);

  useEffect(() => {
    if (!textId) return;
    fetchJsonAsset<ReadingGuide>(`/reading/${textId}.json`).then((r) => {
      setReadingGuide(r.ok ? r.data : null);
    });
  }, [textId]);

  useEffect(() => {
    if (!textId) return;
    fetchJsonAsset<Chikugo>(`/chikugo/${textId}.json`).then((r) => {
      setChikugo(r.ok && r.data?.sentences ? r.data : null);
    });
  }, [textId]);

  useEffect(() => {
    if (!textId) return;
    setWakaLayout(null);
    fetchJsonAsset<WakaLayout>(`/waka/${textId}.json`).then((r) => {
      setWakaLayout(r.ok && Array.isArray(r.data?.blocks) ? r.data : null);
    });
  }, [textId]);

  useEffect(() => {
    if (textId) {
      initProgress(textId);
    }
  }, [textId]);

  const blocks = useMemo(() => (text ? resolveLayout(wakaLayout, text.sentences) : []), [text, wakaLayout]);

  // 読解テスト（2026-11-02〜）：手書きの問題ファイルがあればそれ、無ければ自動問題。0問ならボタンを出さない
  const [hasManualTest, setHasManualTest] = useState(false);
  useEffect(() => {
    setHasManualTest(false);
    if (!text) return;
    let alive = true;
    fetchManualTest(textId, text).then((m) => alive && setHasManualTest(!!m));
    return () => {
      alive = false;
    };
  }, [text, textId]);
  const autoTestCount = useMemo(() => (text ? buildReadingTest(text, analysis).questions.length : 0), [text, analysis]);

  const handleLayerChange = (layer: LayerId) => {
    setLayer(layer);
    setCurrentLayer(textId, layer);
  };

  // 本文の部品（TokenizedText は memo）へ渡すので、textId が変わるときだけ作り直す
  const handleTokenView = useCallback((tokenId: string) => {
    markTokenViewed(textId, tokenId);
  }, [textId]);
  // 和歌で文の一部（tokens を絞った）を描くときの文オブジェクト。描くたびに作り直さず、かたまりごとに1つを使い回す
  const pieceSentences = useRef(new WeakMap<Piece, Sentence>());

  // 浮かぶ解説カード：教材の全トークン（id → トークンと文）。フックは早期 return より前に呼ぶ
  const cardTokens = useMemo(() => {
    const m = new Map<string, WordCardTokenInfo>();
    for (const s of text?.sentences ?? []) for (const t of s.tokens) m.set(t.id, { token: t, sentenceId: s.id });
    return m;
  }, [text]);
  const wordCard = useWordCard({
    enabled: cardMode && !!text,
    textId,
    tokens: cardTokens,
    analysis,
    avoidBottom: CARD_BAND_H,
    onPin: (id) => handleTokenView(id),
  });

  // 単語クイズから戻ったとき（#t=トークンID）：押していた語まで動かし、少し光らせる（2026-10-25）
  const location = useLocation();
  useEffect(() => {
    const id = tokenIdFromHash(location.hash);
    if (!text || !id) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-token-id="${CSS.escape(id)}"]`) as HTMLElement | null;
      if (!el) return;
      el.scrollIntoView({ block: "center" });
      el.animate?.([{ backgroundColor: "rgba(250, 204, 21, 0.6)" }, { backgroundColor: "rgba(250, 204, 21, 0)" }], { duration: 2000 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, location.hash]);

  if (loadError) {
    return (
      <div className="min-h-dvh bg-rw-bg flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <Link
            to="/read"
            className="text-sm text-rw-ink-soft hover:text-rw-ink"
          >
            ← 読解トップへ
          </Link>
          {loadError === "not-found" ? (
            <p className="text-rw-ink">テキストが見つかりません</p>
          ) : (
            <>
              <p className="text-base font-bold text-rw-ink">
                テキストを読み込めませんでした
              </p>
              <p className="text-sm text-rw-ink-soft">
                学校などのセキュリティ環境から一部リソースが遮断されている可能性があります。
                時間をおくか、学外ネットワークで再度お試しください。
              </p>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-sm rounded-full bg-rw-primary text-white font-bold border-2 border-rw-ink transition-colors"
                style={{ boxShadow: "0 2px 0 var(--rw-ink)" }}
              >
                リロード
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!text) {
    return (
      <div className="min-h-dvh bg-rw-bg flex items-center justify-center">
        <p className="text-rw-ink-soft">テキストを読み込んでいます...</p>
      </div>
    );
  }

  const layerColorVar = layerVar(currentLayer);
  const layerLabel = LAYER_LABELS[currentLayer];

  // ---- 本文のかたまりの描画（wakaLayout の RenderBlock） ----
  const BODY = "leading-[2.2] text-[17px]";
  const pieceSentenceOf = (piece: Piece): Sentence => {
    if (piece.tokens === piece.sentence.tokens) return piece.sentence;
    let s = pieceSentences.current.get(piece);
    if (!s) {
      s = { ...piece.sentence, tokens: piece.tokens };
      pieceSentences.current.set(piece, s);
    }
    return s;
  };
  const renderPiece = (piece: Piece, opts: { className?: string; annotation?: boolean; key?: string } = {}) => (
    <TokenizedText
      key={`${piece.sentence.id}${opts.key ?? ""}`}
      sentence={pieceSentenceOf(piece)}
      currentLayer={currentLayer}
      analysis={analysis}
      textTitle={text.title}
      textId={textId}
      onTokenView={handleTokenView}
      shikiResetKey={shikiResetKey}
      cardMode={cardMode}
      highlightTokenId={wordCard.activeId && piece.tokens.some((t) => t.id === wordCard.activeId) ? wordCard.activeId : null}
      cueTokenIds={wordCard.cueIds.size > 0 && piece.tokens.some((t) => wordCard.cueIds.has(t.id)) ? wordCard.cueIds : undefined}
      isVocabToken={wordCard.isVocab}
      isCardToken={wordCard.isCard}
      className={opts.className ?? BODY}
      kuMarks={piece.kuMarks}
      readingAnnotation={
        opts.annotation === false ? null : readingGuide?.annotations.find((a) => a.sentenceId === piece.sentence.id) ?? null
      }
    />
  );
  // 逐語訳：品詞分解PDF（TextPrint）と同じ形。1語ごとの訳を点線で区切り、補った語（（ ）の中）は薄く
  const renderChikugo = (pairs: ChikugoPair[], key: string) => (
    <p key={key} className="text-sm leading-relaxed text-rw-ink">
      {displayTranslations(pairs).map((t, k) => (
        <span key={k} className={k > 0 ? "border-l border-dotted border-rw-ink-soft pl-1 ml-1" : undefined}>
          {splitHokan(t).map((x, j) => (x.hokan ? <span key={j} className="text-rw-ink-soft">{x.text}</span> : x.text))}
        </span>
      ))}
    </p>
  );
  /**
   * 現代語訳の帯。かたまりごとに1つ。訳の無い文は出さない。
   * 歌（poem）は「歌意」（現代語訳）を既定にし、逐語訳があれば札で切り替える。
   * 右寄せの歌人名・出典は逐語訳の区切りから除く（tail）
   */
  const translationBox = (key: string, pieces: Piece[], opts: { poem?: boolean; toggle?: boolean; tail?: string | null; tailSentenceId?: string } = {}) => {
    const items = pieces
      .map((p) => {
        const raw = chikugo?.sentences[p.sentence.id];
        const pairs = raw?.length ? dropAttributionPairs(raw, p.sentence.id === opts.tailSentenceId ? opts.tail ?? null : null) : null;
        const plain = (p.sentence.modernTranslation || "").trim();
        const useChikugo = !!pairs?.length && (!opts.poem || poemChikugo || !plain);
        if (useChikugo) return renderChikugo(pairs!, p.sentence.id);
        if (plain) return <p key={p.sentence.id} className="text-sm leading-relaxed text-rw-ink">{plain}</p>;
        return null;
      })
      .filter(Boolean);
    if (items.length === 0) return null;
    const hasChikugo = opts.poem && opts.toggle && pieces.some((p) => (chikugo?.sentences[p.sentence.id]?.length ?? 0) > 0 && (p.sentence.modernTranslation || "").trim());
    return (
      <div
        key={key}
        onClick={() => setActiveSentence(activeSentence === key ? null : key)}
        className="border-l-4 border-rw-primary pl-3 py-1 cursor-pointer transition-opacity"
        style={{ background: "var(--rw-primary-soft)", opacity: activeSentence === null || activeSentence === key ? 1 : 0.55 }}
      >
        {hasChikugo && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPoemChikugo((v) => !v);
            }}
            className="float-right ml-2 mt-0.5 rounded-full border border-rw-rule bg-rw-paper px-2 py-0.5 text-[10px] font-bold text-rw-ink-soft"
            title={poemChikugo ? "歌意（まとまった訳）にする" : "1語ごとの逐語訳にする"}
          >
            {poemChikugo ? "歌意" : "逐語訳"}
          </button>
        )}
        {items}
      </div>
    );
  };
  const renderBlock = (b: RenderBlock, bi: number) => {
    const key = `b${bi}`;
    if (b.kind === "collection") {
      // 歌集名（古今和歌集・新古今和歌集…）。本文に無い見出し（梁塵秘抄・万葉集）は文字だけ
      return (
        <div key={key} className="pt-3 border-b border-rw-rule pb-0.5 font-sans text-[12px] font-bold tracking-[0.2em] text-rw-ink-soft">
          {b.pieces.length > 0 ? b.pieces.map((p) => renderPiece(p, { className: "leading-[1.8] text-[12px] tracking-[0.2em]", annotation: false })) : b.title}
        </div>
      );
    }
    if (b.kind === "prose") {
      return (
        <div key={key} className="space-y-1.5">
          <div className="font-serif text-rw-ink">
            {renderPiece(b.piece)}
            {/* 末尾の右寄せ（出典・作者）：教科書では全角スペースで右へ寄せてあるが、スマホでは行の途中に浮くので行を分ける */}
            {b.tail && <div className="text-right text-rw-ink-soft">{renderPiece(b.tail, { className: "leading-[1.8] text-[13px]", annotation: false, key: "-tail" })}</div>}
          </div>
          {showTranslation && translationBox(key, [b.piece], { tail: b.tail ? pieceText(b.tail) : null, tailSentenceId: b.piece.sentence.id })}
        </div>
      );
    }
    const multi = b.form === "choka" || b.form === "song";
    const lineClass = multi ? "leading-[1.9] text-[18px]" : "leading-[1.9] text-[19px]";
    const tail = b.author ? pieceText(b.author) : null;
    const tailSentenceId = b.author?.sentence.id;
    return (
      <div key={key} className="space-y-1">
        {/* 詞書（割れていた文もここで inline に続ける＝語の途中で行が変わらない）。部立〈春〉は本文の表記のまま */}
        {b.kotobagaki.length > 0 && (
          <div className="font-serif text-rw-ink-soft leading-[1.9] text-[14px]">
            {b.kotobagaki.map((p) => renderPiece(p, { className: "inline leading-[1.9] text-[14px]" }))}
          </div>
        )}
        {/* 歌。発句は1句ごとに訳を続ける */}
        {b.form === "hokku" ? (
          b.lines.map((p, li) => (
            <Fragment key={p.sentence.id}>
              <div className="font-serif text-rw-ink border-l-[3px] border-rw-rule pl-3">{renderPiece(p, { className: lineClass })}</div>
              {showTranslation && translationBox(`${key}-${li}`, [p], { poem: true, toggle: true, tail, tailSentenceId })}
            </Fragment>
          ))
        ) : (
          <div className={`font-serif text-rw-ink border-l-[3px] border-rw-rule pl-3 ${multi ? "" : "py-0.5"}`}>
            {b.lines.map((p) => renderPiece(p, { className: lineClass }))}
          </div>
        )}
        {b.hanka.length > 0 && (
          <>
            <div className="pt-1 font-sans text-[11px] font-bold text-rw-ink-soft">反歌</div>
            <div className="font-serif text-rw-ink border-l-[3px] border-rw-rule pl-3 space-y-2">{b.hanka.map((p) => renderPiece(p, { className: lineClass }))}</div>
          </>
        )}
        {b.author && (
          <div className="text-right font-serif text-rw-ink-soft">{renderPiece(b.author, { className: "leading-[1.6] text-[13px]", annotation: false, key: "-author" })}</div>
        )}
        {showTranslation && (
          <>
            {/* 詞書の訳も歌と同じく、まとまった訳を既定にし、歌の札で逐語訳に切り替わる */}
            {translationBox(`${key}-k`, b.kotobagaki, { poem: true, tail, tailSentenceId })}
            {b.form !== "hokku" && translationBox(`${key}-p`, [...b.lines, ...b.hanka], { poem: true, toggle: true, tail, tailSentenceId })}
          </>
        )}
      </div>
    );
  };

  // 現在レイヤーの description（layers 定義に存在すれば表示）
  const currentLayerDef = text.layers.find((l) => l.id === currentLayer);

  return (
    <div className="min-h-dvh flex flex-col max-w-2xl mx-auto bg-rw-bg text-rw-ink">
      {/* スティッキーヘッダー */}
      <header className="sticky top-0 z-10 bg-rw-paper border-b-2 border-rw-ink px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/read"
            className="text-sm font-bold text-rw-ink-soft hover:text-rw-ink transition-colors shrink-0"
          >
            ← 戻る
          </Link>
          <div className="flex flex-col items-center min-w-0 flex-1">
            <h1 className="text-sm font-black text-rw-ink truncate tracking-tight">
              {text.title}
            </h1>
            {text.source && (
              <p className="text-[10px] font-bold text-rw-ink-soft truncate">
                {text.source}
              </p>
            )}
          </div>
          {/* 右側スペーサー（戻るリンクとセンタリング均衡用） */}
          <span className="text-sm font-bold text-transparent shrink-0 select-none">
            ← 戻る
          </span>
        </div>
        {/* レイヤーセレクター */}
        <ReiwaLayerSelector
          layers={text.layers}
          currentLayer={currentLayer}
          onChange={handleLayerChange}
        />
      </header>

      {/* レイヤーステッチバナー */}
      <div
        className="px-4 py-2.5 border-b border-rw-rule"
        style={{
          background: `color-mix(in srgb, ${layerColorVar} 22%, transparent)`,
          borderLeft: `4px solid ${layerColorVar}`,
        }}
      >
        <div
          className="text-[10px] font-black tracking-widest"
          style={{ color: layerColorVar }}
        >
          LAYER {layerNo(currentLayer)} · {layerLabel}
        </div>
        <div className="text-xs font-semibold text-rw-ink mt-0.5 leading-relaxed">
          {currentLayerDef?.description ??
            (currentLayer === 1
              ? "動詞・形容詞・形容動詞などの活用に注目"
              : currentLayer === 2
              ? "「ぬ」「べし」「たり」など、文末の活用に注目"
              : currentLayer === 3
              ? "係り結びや接続助詞のはたらきに注目"
              : currentLayer === 4
              ? "尊敬語・謙譲語・丁寧語の主体に注目"
              : currentLayer === 6
              ? "「に」「なり」「なむ」「らむ」など紛らわしい語をタップして、正体を当てよう"
              : "全体構造と主語の補完、読解のヒントを確認")}
        </div>
        {currentLayer === 6 && (
          <button
            onClick={() => setShikiResetKey((k) => k + 1)}
            className="mt-2 rounded-full font-bold text-xs px-3 py-1 bg-rw-paper border-2 border-rw-ink text-rw-ink hover:bg-rw-bg"
            style={{ touchAction: "manipulation" }}
          >
            ↻ 識別をすべてやり直す
          </button>
        )}
      </div>

      {/* 本文 */}
      <main className="flex-1 px-4 py-4 space-y-3">
        {/* Layer 5 読解ガイド準備中バナー */}
        {currentLayer === 5 && !readingGuide && (
          <div
            className="rounded-xl p-3 text-center border"
            style={{
              background: "color-mix(in srgb, var(--layer-5) 8%, transparent)",
              borderColor:
                "color-mix(in srgb, var(--layer-5) 30%, transparent)",
            }}
          >
            <p
              className="text-sm font-bold"
              style={{ color: "var(--layer-5)" }}
            >
              読解ガイドは準備中です
            </p>
            <p className="text-xs text-rw-ink-soft mt-1">
              この教材のレイヤー 5
              用アノテーションはまだ作成されていません。本文と振り仮名のみ表示されます。
            </p>
          </div>
        )}

        {/* 学習ポイント */}
        {text.learningPoints && (
          <LearningPointsPanel
            learningPoints={text.learningPoints}
            currentLayer={currentLayer}
          />
        )}

        {/* 本文（枠なし、行間広めの読み物体裁）。和歌の教材は構成ファイルで 歌集名／詞書＋歌人名／歌 のかたまりに、ほかは1文＝1かたまり */}
        <div ref={wordCard.rootRef} {...wordCard.bind} className="space-y-3">
          {blocks.map(renderBlock)}
        </div>
        {wordCard.element}
      </main>

      {/* テキスト選択ツールバー */}
      <SelectionToolbar textTitle={text.title} />

      {/* スティッキーフッター */}
      <footer className="sticky bottom-0 bg-rw-paper border-t-2 border-rw-ink px-3 py-2">
        {/* 下段は1行に4つ：現代語訳・解説・問題・PDF（2026-11-02 ユーザー指示「下段を一行にして」） */}
        <div className="flex gap-1.5 justify-center flex-nowrap">
          <button
            onClick={() => setShowTranslation(!showTranslation)}
            aria-pressed={showTranslation}
            className={`flex-1 min-w-0 whitespace-nowrap rounded-full font-bold text-xs px-2 py-2 border-2 border-rw-ink transition-colors ${
              showTranslation ? "bg-rw-ink text-rw-paper" : "bg-rw-paper text-rw-ink hover:bg-rw-bg"
            }`}
          >
            現代語訳
          </button>
          <Link
            to={`/read/texts/${textId}/guide`}
            className="flex-1 min-w-0 whitespace-nowrap text-center rounded-full font-bold text-xs px-2 py-2 bg-rw-paper border-2 border-rw-ink text-rw-ink hover:bg-rw-bg transition-colors"
          >
            解説
          </Link>
          {(hasManualTest || autoTestCount > 0) && (
            <Link
              to={`/read/texts/${textId}/test`}
              className="flex-1 min-w-0 whitespace-nowrap text-center rounded-full font-bold text-xs px-2 py-2 bg-rw-paper border-2 border-rw-ink text-rw-ink hover:bg-rw-bg transition-colors"
            >
              問題
            </Link>
          )}
          <Link
            to={`/read/texts/${textId}/print`}
            title="品詞分解PDF"
            className="flex-1 min-w-0 whitespace-nowrap text-center rounded-full font-bold text-xs px-2 py-2 bg-rw-paper border-2 border-rw-ink text-rw-ink hover:bg-rw-bg transition-colors"
          >
            PDF
          </Link>
          {/* 先生AI のボタンは 2026-10-09 にいったん外した（復帰は getGemBaseUrl） */}
        </div>
      </footer>
    </div>
  );
}
