"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { AgentStageId, CategoryScores, Finding, FixResult, ScanResult } from "@/lib/types";
import HealthGauge from "./HealthGauge";
import IssueList from "./IssueList";
import AgentPipeline from "./AgentPipeline";
import DiffViewer from "./DiffViewer";
import MetricsChart from "./MetricsChart";
import RoadmapTimeline from "./RoadmapTimeline";
import ScanSweep from "./ScanSweep";

const SCAN_STAGES: AgentStageId[] = ["repo-importer", "analysis", "prioritization"];
const FIX_STAGES: AgentStageId[] = [
  "explanation",
  "planning",
  "codex-generation",
  "test-qa",
  "metrics",
  "reporting",
];

function overallHealth(s: CategoryScores): number {
  return Math.round(
    s.maintainability * 0.35 + s.security * 0.25 + s.performance * 0.2 + s.documentation * 0.2
  );
}

export default function AnalysisView({ owner, repo }: { owner: string; repo: string }) {
  const [phase, setPhase] = useState<"idle" | "busy" | "scanned">("idle");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [activeStage, setActiveStage] = useState<AgentStageId | null>(null);
  const [completedStages, setCompletedStages] = useState<Set<AgentStageId>>(new Set());
  const [fixResults, setFixResults] = useState<Record<string, FixResult>>({});
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function startStageAnimation(sequence: AgentStageId[]) {
    if (intervalRef.current) clearInterval(intervalRef.current);
    let idx = 0;
    setActiveStage(sequence[0]);
    intervalRef.current = setInterval(() => {
      setCompletedStages((prev) => new Set(prev).add(sequence[idx]));
      idx += 1;
      if (idx >= sequence.length) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        return;
      }
      setActiveStage(sequence[idx]);
    }, 600);
  }

  function finishStageAnimation(sequence: AgentStageId[]) {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setCompletedStages((prev) => {
      const next = new Set(prev);
      sequence.forEach((s) => next.add(s));
      return next;
    });
    setActiveStage(null);
  }

  async function handleScan() {
    setPhase("busy");
    setErrorMsg(null);
    startStageAnimation(SCAN_STAGES);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: ScanResult = await res.json();
      finishStageAnimation(SCAN_STAGES);
      setScanResult(data);
      setPhase("scanned");
    } catch {
      finishStageAnimation(SCAN_STAGES);
      setErrorMsg("Couldn't run the scan. Check your connection and try again.");
      setPhase("idle");
    }
  }

  async function handleEvolve(issue: Finding) {
    if (!scanResult) return;
    setBusyIssueId(issue.id);
    setSelectedIssueId(issue.id);
    startStageAnimation(FIX_STAGES);
    try {
      const remainingTitles = scanResult.findings
        .filter((f) => f.id !== issue.id && !fixResults[f.id])
        .map((f) => f.title);
      const res = await fetch("/api/fix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo, issue, before: scanResult.scores, remainingTitles }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: FixResult = await res.json();
      finishStageAnimation(FIX_STAGES);
      setFixResults((prev) => ({ ...prev, [issue.id]: data }));
      setScanResult((prev) =>
        prev ? { ...prev, scores: data.after, overallHealth: overallHealth(data.after) } : prev
      );
    } catch {
      finishStageAnimation(FIX_STAGES);
      setErrorMsg("Couldn't generate a fix for that issue. Try again.");
    } finally {
      setBusyIssueId(null);
    }
  }

  const resolvedIds = new Set(Object.keys(fixResults));
  const selectedFix = selectedIssueId ? fixResults[selectedIssueId] : null;
  const selectedIssue = selectedIssueId
    ? scanResult?.findings.find((f) => f.id === selectedIssueId) ?? null
    : null;
  const isEvolvingSelected = busyIssueId !== null && busyIssueId === selectedIssueId;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <Link href="/dashboard" className="font-mono text-xs text-mute hover:text-scan">
            ← repositories
          </Link>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">
            {owner}/{repo}
          </h1>
        </div>
        {scanResult && (
          <HealthGauge label="Overall health" value={scanResult.overallHealth} size={88} accent="var(--color-scan)" />
        )}
      </div>

      {errorMsg && (
        <div className="mb-6 rounded-lg border border-critical/30 bg-critical/10 px-4 py-3 text-sm text-critical">
          {errorMsg}
        </div>
      )}

      {phase === "idle" && (
        <div className="flex flex-col items-center gap-6 py-10 text-center">
          <div className="w-full max-w-xl">
            <ScanSweep />
          </div>
          <button
            onClick={handleScan}
            className="rounded-lg bg-scan px-6 py-3 font-medium text-void transition hover:brightness-110"
          >
            Run Software MRI Scan
          </button>
        </div>
      )}

      {phase !== "idle" && (
        <div className="mb-8">
          <AgentPipeline activeStage={activeStage} completedStages={completedStages} />
        </div>
      )}

      {phase === "busy" && !scanResult && (
        <p className="text-center font-mono text-sm text-mute">Scanning {owner}/{repo}…</p>
      )}

      {scanResult && (
        <>
          {scanResult.source === "demo" && (
            <div className="mb-6 rounded-lg border border-warn/30 bg-warn/10 px-4 py-2 font-mono text-xs text-warn">
              Demo data — {scanResult.note ?? "live scan wasn't available."}
            </div>
          )}

          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <HealthGauge label="Maintainability" value={scanResult.scores.maintainability} />
            <HealthGauge label="Security" value={scanResult.scores.security} />
            <HealthGauge label="Performance" value={scanResult.scores.performance} />
            <HealthGauge label="Documentation" value={scanResult.scores.documentation} />
          </div>

          <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-6">
            <Stat label="Files" value={scanResult.stats.filesScanned} />
            <Stat label="Lines" value={scanResult.stats.totalLines} />
            <Stat label="Avg complexity" value={scanResult.stats.avgComplexity} />
            <Stat label="Duplication" value={`${scanResult.stats.duplicationPct}%`} />
            <Stat label="TODOs" value={scanResult.stats.todoCount} />
            <Stat label="Dependencies" value={scanResult.stats.dependencyCount} />
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <section>
              <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-mute">
                Findings ({scanResult.findings.length})
              </h2>
              <IssueList
                findings={scanResult.findings}
                activeIssueId={selectedIssueId ?? undefined}
                resolvedIds={resolvedIds}
                busyIssueId={busyIssueId}
                onEvolve={handleEvolve}
              />
            </section>

            <section>
              <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-mute">
                Fix review
              </h2>
              {!selectedIssue && (
                <p className="rounded-lg border border-line bg-panel p-5 text-sm text-mute">
                  Pick a finding and click <span className="text-scan">Evolve</span> to generate a
                  patch with GPT-5.3-Codex.
                </p>
              )}
              {selectedIssue && isEvolvingSelected && !selectedFix && (
                <p className="rounded-lg border border-line bg-panel p-5 font-mono text-sm text-mute">
                  Planning and generating a patch for &ldquo;{selectedIssue.title}&rdquo;…
                </p>
              )}
              {selectedIssue && selectedFix && (
                <div className="flex flex-col gap-5">
                  {selectedFix.source === "demo" && (
                    <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-2 font-mono text-xs text-warn">
                      Demo data — {selectedFix.note ?? "live agent call wasn't available."}
                    </div>
                  )}
                  <div className="rounded-lg border border-line bg-panel p-4">
                    <div className="font-mono text-[10px] uppercase tracking-wide text-mute">Plan</div>
                    <p className="mt-1 text-sm text-ink">{selectedFix.plan.planSummary}</p>
                  </div>
                  <div className="rounded-lg border border-line bg-panel p-4">
                    <div className="font-mono text-[10px] uppercase tracking-wide text-mute">Why it matters</div>
                    <p className="mt-1 text-sm leading-relaxed text-ink/90">{selectedFix.plan.explanation}</p>
                  </div>
                  <DiffViewer diff={selectedFix.plan.diff} file={selectedIssue.file} />
                  <div
                    className={`rounded-lg border px-4 py-3 text-sm ${
                      selectedFix.plan.qaPassed
                        ? "border-good/30 bg-good/10 text-good"
                        : "border-critical/30 bg-critical/10 text-critical"
                    }`}
                  >
                    <span className="font-mono text-[10px] uppercase tracking-wide">
                      {selectedFix.plan.qaPassed ? "QA passed" : "QA flagged an issue"}
                    </span>
                    <p className="mt-1 text-ink/90">{selectedFix.plan.qaNotes}</p>
                  </div>
                  <MetricsChart before={selectedFix.before} after={selectedFix.after} />
                  <div>
                    <div className="mb-3 font-mono text-[10px] uppercase tracking-wide text-mute">
                      Evolution roadmap
                    </div>
                    <RoadmapTimeline steps={selectedFix.roadmap} />
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-3 py-2 text-center">
      <div className="font-mono text-lg font-semibold text-ink">{value}</div>
      <div className="font-mono text-[10px] uppercase tracking-wide text-mute">{label}</div>
    </div>
  );
}
