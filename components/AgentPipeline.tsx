import { AGENT_STAGES, type AgentStageId } from "@/lib/types";

export default function AgentPipeline({
  activeStage,
  completedStages,
}: {
  activeStage: AgentStageId | null;
  completedStages: Set<AgentStageId>;
}) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-mute">
        Agent pipeline
      </div>
      <ol className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-2">
        {AGENT_STAGES.map((stage, i) => {
          const isDone = completedStages.has(stage.id);
          const isActive = activeStage === stage.id;
          return (
            <li
              key={stage.id}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition sm:flex-1 sm:min-w-[150px] ${
                isActive
                  ? "border-scan/60 bg-panel-2"
                  : isDone
                    ? "border-good/30 bg-panel"
                    : "border-line bg-void/40"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] ${
                  isActive
                    ? "animate-pulse-ring bg-scan text-void"
                    : isDone
                      ? "bg-good text-void"
                      : "border border-line text-mute"
                }`}
              >
                {isDone ? "✓" : i + 1}
              </span>
              <div className="min-w-0">
                <div
                  className={`truncate font-medium ${isActive ? "text-scan" : isDone ? "text-good" : "text-mute"}`}
                >
                  {stage.label}
                </div>
                <div className="truncate text-mute/70">{isActive ? stage.detail : stage.kind === "llm" ? "LLM call" : "Deterministic"}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
