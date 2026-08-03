// Shared types for EVOLVE. Keeping these in one file makes the
// API routes, the analysis engine, the OpenAI layer, and the UI
// components agree on one shape end to end.

export type Severity = "low" | "medium" | "high";

export type FindingType =
  | "maintainability"
  | "security"
  | "performance"
  | "documentation"
  | "dead-code";

export interface RepoFile {
  path: string;
  content: string;
}

export interface RepoSummary {
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  stars: number;
  language: string | null;
  updatedAt: string;
  private: boolean;
}

export interface Finding {
  id: string;
  file: string;
  line: number;
  type: FindingType;
  severity: Severity;
  title: string;
  description: string;
  /** Small excerpt of the offending code, used as LLM context for the fix. */
  snippet: string;
}

export interface CategoryScores {
  maintainability: number;
  security: number;
  performance: number;
  documentation: number;
}

export interface ScanStats {
  filesScanned: number;
  totalLines: number;
  avgComplexity: number;
  duplicationPct: number;
  todoCount: number;
  dependencyCount: number;
}

export interface ScanResult {
  owner: string;
  repo: string;
  scores: CategoryScores;
  overallHealth: number;
  stats: ScanStats;
  findings: Finding[];
  /** "live" = really fetched + scanned this repo. "demo" = fallback data. */
  source: "live" | "demo";
  scannedAt: string;
  note?: string;
}

export interface FixPlan {
  planSummary: string;
  explanation: string;
  diff: string;
  qaNotes: string;
  qaPassed: boolean;
}

export interface FixResult {
  issue: Finding;
  plan: FixPlan;
  before: CategoryScores;
  after: CategoryScores;
  roadmap: string[];
  source: "live" | "demo";
  note?: string;
}

export type AgentStageId =
  | "repo-importer"
  | "analysis"
  | "prioritization"
  | "explanation"
  | "planning"
  | "codex-generation"
  | "test-qa"
  | "metrics"
  | "reporting";

export interface AgentStageDef {
  id: AgentStageId;
  label: string;
  detail: string;
  /** Whether this stage is a deterministic tool/heuristic or a live LLM call. */
  kind: "tool" | "llm";
}

export const AGENT_STAGES: AgentStageDef[] = [
  { id: "repo-importer", label: "Repository Agent", detail: "Fetching files via GitHub API", kind: "tool" },
  { id: "analysis", label: "MRI Agent", detail: "Scanning complexity, duplication, smells", kind: "tool" },
  { id: "prioritization", label: "Prioritization Agent", detail: "Ranking issues by impact", kind: "tool" },
  { id: "explanation", label: "Explanation Agent", detail: "Explaining the issue in plain language", kind: "llm" },
  { id: "planning", label: "Planning Agent", detail: "Deciding how to fix it", kind: "llm" },
  { id: "codex-generation", label: "Codex Agent", detail: "Generating the patch with GPT-5.3-Codex", kind: "llm" },
  { id: "test-qa", label: "Test / QA Agent", detail: "Validating the patch", kind: "llm" },
  { id: "metrics", label: "Metrics Agent", detail: "Recomputing health scores", kind: "tool" },
  { id: "reporting", label: "Reporting Agent", detail: "Assembling the report", kind: "tool" },
];
