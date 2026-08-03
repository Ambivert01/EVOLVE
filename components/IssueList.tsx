import type { Finding } from "@/lib/types";

const SEVERITY_STYLE: Record<Finding["severity"], string> = {
  high: "text-critical border-critical/40 bg-critical/10",
  medium: "text-warn border-warn/40 bg-warn/10",
  low: "text-mute border-line bg-panel-2",
};

const TYPE_LABEL: Record<Finding["type"], string> = {
  maintainability: "Maintainability",
  security: "Security",
  performance: "Performance",
  documentation: "Docs",
  "dead-code": "Dead code",
};

export default function IssueList({
  findings,
  activeIssueId,
  resolvedIds,
  busyIssueId,
  onEvolve,
}: {
  findings: Finding[];
  activeIssueId?: string;
  resolvedIds: Set<string>;
  busyIssueId?: string | null;
  onEvolve: (issue: Finding) => void;
}) {
  if (findings.length === 0) {
    return <p className="text-sm text-mute">No findings — scan a repo first.</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {findings.map((f) => {
        const resolved = resolvedIds.has(f.id);
        const isActive = activeIssueId === f.id;
        const isBusy = busyIssueId === f.id;
        return (
          <li
            key={f.id}
            className={`rounded-lg border p-4 transition ${
              isActive ? "border-scan/60 bg-panel-2" : "border-line bg-panel"
            } ${resolved ? "opacity-60" : ""}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${SEVERITY_STYLE[f.severity]}`}
                  >
                    {f.severity}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wide text-mute">
                    {TYPE_LABEL[f.type]}
                  </span>
                  {resolved && (
                    <span className="rounded border border-good/40 bg-good/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-good">
                      Resolved
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 truncate font-medium text-ink">{f.title}</h3>
                <p className="mt-1 truncate font-mono text-xs text-mute">
                  {f.file}:{f.line}
                </p>
              </div>
              <button
                onClick={() => onEvolve(f)}
                disabled={isBusy || resolved}
                className="shrink-0 rounded-md bg-scan px-3 py-1.5 font-mono text-xs font-medium text-void transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isBusy ? "Evolving…" : resolved ? "Done" : "Evolve"}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
