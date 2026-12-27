import { Link } from "react-router-dom";
import { topicMetaFromIndex } from "@/lib/kobun/grammarTopicMeta";
import { explainUrl } from "@/lib/returnTo";

/**
 * 問題の下の「この単元を学ぶ」（2026-12-27 ユーザー指示）。いま出ている問題の単元ページを、解説の位置で開く。
 * 単元名は答えの手がかりになる（「ぬ」の識別で「助動詞「ぬ」」など）ので、答えたあとにだけ出す。
 */
export function StudyTopicLink({ topicId, answered }: { topicId: string; answered: boolean }) {
  const title = answered ? topicMetaFromIndex(topicId)?.title : undefined;
  return (
    <Link
      to={explainUrl(topicId)}
      className="flex items-center gap-3 mt-4 rounded-2xl px-4 py-3 border-2 border-rw-rule bg-rw-paper text-rw-ink hover:border-rw-ink transition-colors"
    >
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-black">📖 この単元を学ぶ</span>
        <span className="block text-[11px] font-bold text-rw-ink-soft mt-0.5">{title ?? "解説・動画・例文を見る"}</span>
      </span>
      <span className="shrink-0 text-sm text-rw-ink-soft">→</span>
    </Link>
  );
}
