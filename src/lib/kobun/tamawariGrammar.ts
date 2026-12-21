/**
 * 文法道場の分野をすべてクリアしたら賜り物（lib/tamawari の FIELD_ITEMS）。
 * クリアの決め方は道場ホームの札と同じ（topicStatus）。並びは範囲の単元（DOJO_RANGE_TOPICS）。
 * 道場ホーム（読み込んだ一覧から）と単元ページ（ドリルを解き終えたとき）が呼ぶ。
 */
import type { TopicProgress } from "./types";
import { DOJO_RANGE_TOPICS } from "./dojoRange";
import { topicStatus } from "./topicStatus";
import { topicMetaFromIndex } from "./grammarTopicMeta";
import { fetchDojoTopicLevels, getAllTopicProgressOrThrow } from "./dojoData";
import { grammarFieldItems, grantTamawari, type TamawariId } from "../tamawari";

/** 読み込んだレベルと到達度から、分野の物を記録し、新しくもらった物を返す */
export function grantGrammarFieldItems(
  levels: Record<string, number[]>,
  progress: Record<string, TopicProgress>
): TamawariId[] {
  const ids = grammarFieldItems(
    DOJO_RANGE_TOPICS,
    (id) => topicMetaFromIndex(id)?.category,
    (id) => (levels[id]?.length ?? 0) > 0,
    (id) => topicStatus(id, levels[id] ?? [], progress).state === "clear"
  );
  return grantTamawari(ids);
}

/** 通信して確かめる（単元ページの結果から）。失敗したら何もしない */
export async function checkGrammarFieldItems(): Promise<TamawariId[]> {
  try {
    const [lv, prog] = await Promise.all([fetchDojoTopicLevels(), getAllTopicProgressOrThrow()]);
    return grantGrammarFieldItems(lv, prog);
  } catch {
    return [];
  }
}
