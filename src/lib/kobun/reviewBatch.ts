/**
 * 復習の1回ぶんを、ドリルの段とカードの段に振り分ける純関数（文法道場 段階1 W4 の追加の修正。2026-12-14）。
 *
 * 期日の来た語×意味の鍵のカードは、出どころがドリルのとき、ドリルの id で作られる。同じドリルが
 * 復習のドリルの段にも入っていると、同じ問題を2回出すことになる。次のように決める：
 *   1. まず全部の鍵を作る。
 *   2. ドリルの段と重なったカードの鍵だけ、種を変えて作り直す（最大 retries 回。ほかの出どころで作れるかもしれない）。
 *   3. それでも重なるカードは、カードの段に残し、そのドリルをドリルの段から外す（deferredDrillIds）。
 *      材料のある鍵は、必ずその回に1問出る（期日がいつまでも残る鍵を作らない）。
 *      外したドリルの id の箱は、カードの中のドリルがドリルの id の箱を動かさない決まりなので動かない。
 *      そのドリルは期日のまま残り、次の回（「つづけてもう少し」や次に復習を開いたとき）に回る。
 *      外したドリルはこの回に出さないので、復習の画面の数は道場ホームの数より、外した数だけ少ない（同じ問題だから）。
 *
 * 2026-12-14 F1 N1（V2 の再確認：箱1の鍵で、その鍵のドリルの候補が全部期日だと、種を変えても毎回ドリルに当たり、
 * 外したドリルが「つづけてもう少し」でドリルとして出て、同じ問題が同じ画面で2回出た）：
 *   - カードを作るときに、期日の来ているドリル全部（今日の分の上限で切らない）と、この画面で出したドリルを
 *     「使わないドリル」として渡す（reviewAvoidDrillIds → buildAuxQuestionsForKeys の avoidDrillIds）。カードは別のドリル・
 *     先生の問題・教材の文から作られるので、ふつうは上の 2・3 は起きない（作り直しも外すことも無い）。
 *   - 使わないドリルを除くと材料が無くなる鍵（そのドリルがその鍵の唯一の材料）だけは、そのドリルでカードを作る。
 *     このときだけ上の 3（ドリルの段から外す）が働く。外したドリルとカードに使ったドリルは、同じ画面のうちには出さない
 *     （hiddenDrillIdsOf を画面が shownIds に入れる＝「つづけてもう少し」にも出ない）。期日のまま残り、次に復習を開いたときに出る。
 *     この場合だけ、復習の画面の数（開始＋つづけて）は道場ホームの数より、外した数だけ少ない。
 */
import type { GrammarDrill } from "@/lib/kobun/types";
import type { AuxCardQuestion } from "@/lib/kobun/auxCard";

export interface ReviewBatchInput {
  drills: readonly GrammarDrill[];
  /** 期日の来た語×意味の鍵 */
  keys: readonly string[];
  /** 鍵からカードを作る（buildAuxQuestionsForKeys に boxes を束ねたもの） */
  build: (keys: string[], seed: string) => Promise<AuxCardQuestion[]>;
  seed: string;
  /** 重なったときの作り直しの回数（既定 2） */
  retries?: number;
}

export interface ReviewBatchParts {
  /** ドリルの段に出すドリル（カードと重なって外したものを除く。並びは元のまま） */
  drills: GrammarDrill[];
  cards: AuxCardQuestion[];
  /** カードの段で出すために、ドリルの段から外したドリルの id */
  deferredDrillIds: string[];
}

/** カードの問題が使っている鍵 */
const keysOf = (q: AuxCardQuestion) => q.parts.map((p) => p.key);

export async function reconcileReviewCards(input: ReviewBatchInput): Promise<ReviewBatchParts> {
  const { drills, keys, build, seed } = input;
  const retries = input.retries ?? 2;
  const drillIds = new Set(drills.map((d) => d.id));
  const clash = (q: AuxCardQuestion) => q.src === "drill" && drillIds.has(q.id);

  let cards = keys.length ? await build([...keys], seed) : [];
  for (let n = 2; n < 2 + retries; n++) {
    const clashed = cards.filter(clash);
    if (clashed.length === 0) break;
    const retryKeys = [...new Set(clashed.flatMap(keysOf))].filter((k) => keys.includes(k));
    const rebuilt = await build(retryKeys, `${seed}-${n}`);
    const rebuiltByKey = new Map<string, AuxCardQuestion>();
    for (const q of rebuilt) for (const k of keysOf(q)) if (!rebuiltByKey.has(k)) rebuiltByKey.set(k, q);
    // 重なったカードを、作り直したカードに置き換える（作り直しで作れなかったときは元のまま残す）
    const next: AuxCardQuestion[] = [];
    const placed = new Set<AuxCardQuestion>();
    for (const q of cards) {
      if (!clash(q)) {
        next.push(q);
        continue;
      }
      const alt = keysOf(q).map((k) => rebuiltByKey.get(k)).find((x): x is AuxCardQuestion => !!x);
      const use = alt ?? q;
      if (!placed.has(use)) {
        placed.add(use);
        next.push(use);
      }
    }
    cards = next;
  }

  const deferred = new Set(cards.filter(clash).map((q) => q.id));
  return {
    drills: drills.filter((d) => !deferred.has(d.id)),
    cards,
    deferredDrillIds: [...deferred],
  };
}

/**
 * 復習でカードに使わないドリル（F1 N1）：期日の来ているドリル全部（dueDrillIdsOf。上限で切らない）、
 * この画面で出したドリル・鍵（shownIds）、今回のドリルの段のドリル。
 */
export function reviewAvoidDrillIds(input: {
  dueDrillIds: readonly string[];
  shownIds: Iterable<string>;
  drills: readonly GrammarDrill[];
}): Set<string> {
  return new Set([...input.dueDrillIds, ...input.shownIds, ...input.drills.map((d) => d.id)]);
}

/**
 * 同じ画面のうちにはもうドリルとして出さないドリル（F1 N1）：ドリルの段から外したドリルと、カードの出どころにしたドリル。
 * 画面はこの回を始めるときに shownIds へ入れる（「つづけてもう少し」の取り直しで除かれる）。
 */
export function hiddenDrillIdsOf(parts: Pick<ReviewBatchParts, "cards" | "deferredDrillIds">): string[] {
  return [...new Set([...parts.deferredDrillIds, ...parts.cards.filter((q) => q.src === "drill").map((q) => q.id)])];
}
