import { useState } from "react";
import type { GrammarTopic, SectionPriority } from "@/lib/kobun/types";
import { TextExampleCard } from "@/components/kobun/TextExampleCard";
import { MarkdownContent } from "@/components/grammar/MarkdownContent";

const priorityOrder: Record<SectionPriority, number> = {
  essential: 0,
  important: 1,
  supplementary: 2,
};

const priorityLabel: Record<SectionPriority, string> = {
  essential: "必須",
  important: "重要",
  supplementary: "補足",
};

const priorityStyle: Record<SectionPriority, string> = {
  essential: "border",
  important: "border",
  supplementary: "border",
};
const priorityInline: Record<SectionPriority, { background: string; color: string; borderColor: string }> = {
  essential: {
    background: 'color-mix(in srgb, var(--rw-primary) 15%, transparent)',
    color: 'var(--rw-primary)',
    borderColor: 'color-mix(in srgb, var(--rw-primary) 35%, transparent)',
  },
  important: {
    background: 'color-mix(in srgb, var(--rw-pop) 25%, transparent)',
    color: 'var(--rw-ink)',
    borderColor: 'color-mix(in srgb, var(--rw-pop) 50%, transparent)',
  },
  supplementary: {
    background: 'var(--rw-rule)',
    color: 'var(--rw-ink-soft)',
    borderColor: 'var(--rw-rule)',
  },
};

/** 単元の詳しい解説（節のアコーディオン）とテキスト用例。旧・文法リファレンスの画面から移した（2026-12-27） */
export function TopicExplanation({ topic }: { topic: GrammarTopic }) {
  const [openSections, setOpenSections] = useState<Set<number>>(new Set());
  const [showExamples, setShowExamples] = useState(false);

  const toggleSection = (index: number) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  // Sort sections by priority
  const sortedSections = topic.sections
    .map((s, i) => ({ section: s, originalIndex: i }))
    .sort((a, b) => {
      const pa = priorityOrder[a.section.priority || "supplementary"];
      const pb = priorityOrder[b.section.priority || "supplementary"];
      return pa - pb;
    });

  return (
    <div>
    {/* セクション（アコーディオン） */}
    <div className="space-y-2">
      {sortedSections.map(({ section, originalIndex }) => {
        const isOpen = openSections.has(originalIndex);
        const priority = section.priority || "supplementary";

        return (
          <div
            key={originalIndex}
            className="bg-rw-paper border-2 border-rw-rule rounded-2xl overflow-hidden"
          >
            <button
              onClick={() => toggleSection(originalIndex)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-rw-primary-soft/40 transition-colors"
            >
              <h2 className="text-sm font-black flex-1 text-rw-ink">{section.heading}</h2>
              <span
                className={`shrink-0 px-2 py-0.5 text-[10px] font-black rounded-full ${priorityStyle[priority]}`}
                style={priorityInline[priority]}
              >
                {priorityLabel[priority]}
              </span>
              <span
                className={`text-xs text-rw-ink-soft transition-transform ${isOpen ? "rotate-180" : ""}`}
              >
                ▼
              </span>
            </button>

            {isOpen && (
              <div className="px-4 pb-4 border-t border-rw-rule">
                <div className="pt-3 prose-sm prose-table:text-sm text-rw-ink">
                  <MarkdownContent content={section.content} />
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>

    {/* テキスト用例 */}
    {(topic.textExamples?.length ?? 0) > 0 && (
      <div className="mt-5 bg-rw-paper border-2 border-rw-rule rounded-2xl overflow-hidden">
        <button
          onClick={() => setShowExamples(!showExamples)}
          className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-rw-primary-soft/40 transition-colors"
        >
          <h2 className="text-sm font-black flex-1 text-rw-ink">
            テキスト用例（{topic.textExamples.length}件）
          </h2>
          <span
            className={`text-xs text-rw-ink-soft transition-transform ${showExamples ? "rotate-180" : ""}`}
          >
            ▼
          </span>
        </button>

        {showExamples && (
          <div className="px-4 pb-4 border-t border-rw-rule pt-3 space-y-3">
            {topic.textExamples.map((example, i) => (
              <TextExampleCard key={i} example={example} />
            ))}
          </div>
        )}
      </div>
    )}
    </div>
  );
}
