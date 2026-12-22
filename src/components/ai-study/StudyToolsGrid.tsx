import React, { useState } from "react";
import { STUDY_TOOLS, StudyToolCard, type StudyToolDef } from "./StudyToolCard";
import { StudyToolModal } from "./StudyToolModal";

interface StudyToolsGridProps {
  onOpenChatWithTopic?: (topic: string, course: string, tool: string) => void;
  onOpenStudySetTab?: (tab: string, topic?: string) => void;
  className?: string;
}

type ToolCategory = "all" | "mastery" | "exam" | "recall" | "planning";

export function StudyToolsGrid({
  onOpenChatWithTopic,
  onOpenStudySetTab,
  className,
}: StudyToolsGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory>("all");
  const [activeModalTool, setActiveModalTool] = useState<StudyToolDef | null>(null);

  const categories: Array<{ id: ToolCategory; label: string }> = [
    { id: "all", label: "All 8 Tools" },
    { id: "mastery", label: "📚 Concept Mastery" },
    { id: "exam", label: "🎯 Exam Preparation" },
    { id: "recall", label: "🧠 Active Recall" },
    { id: "planning", label: "📅 Planning & Schedule" },
  ];

  const filteredTools =
    selectedCategory === "all"
      ? STUDY_TOOLS
      : STUDY_TOOLS.filter((t) => t.category === selectedCategory);

  const handleLaunch = (t: StudyToolDef) => {
    setActiveModalTool(t);
  };

  const handleOpenWorkspace = (t: StudyToolDef) => {
    if (onOpenStudySetTab) {
      const tabMap: Record<string, string> = {
        explain: "tutor",
        summarize: "notes",
        flashcards: "flashcards",
        questions: "quiz",
        exam: "quiz",
        plan: "notes",
        analyze: "written",
        tutor: "tutor",
      };
      onOpenStudySetTab(tabMap[t.id] || "notes");
    }
  };

  return (
    <div className={className}>
      {/* ── Specialized Engines Hero Strip ── */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-900/40 bg-gradient-to-br from-brand-navy via-[#0b132b] to-slate-950 p-6 sm:p-7 text-white shadow-xl mb-6">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-0.5 text-[11px] font-bold text-cyan-200">
              <span>⚡ 8 Purpose-Built Academic Engines</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-black tracking-tight text-white">
              Specialized AI Study Engines
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Run deep-dive topic breakdowns, bilingual Amharic/English concept explanations, or
              launch straight into any active study set mode.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white/[0.06] rounded-2xl border border-white/10 backdrop-blur-md shrink-0">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  selectedCategory === c.id
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid of Tools */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filteredTools.map((tool) => (
          <StudyToolCard
            key={tool.id}
            tool={tool}
            onLaunch={handleLaunch}
            onOpenWorkspace={handleOpenWorkspace}
          />
        ))}
      </div>

      {/* Interactive Modal */}
      <StudyToolModal
        tool={activeModalTool}
        isOpen={Boolean(activeModalTool)}
        onClose={() => setActiveModalTool(null)}
        onOpenChatWithTopic={onOpenChatWithTopic}
        onOpenWorkspace={handleOpenWorkspace}
      />
    </div>
  );
}
