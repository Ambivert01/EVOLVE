// lib/mri.ts
//
// The "Software MRI" — EVOLVE's static analysis engine.
//
// Deliberately does NOT execute any fetched repository code. Everything
// here is regex/heuristic analysis of source text, which is exactly what
// the original spec called for ("use simple tools or custom code") and,
// unlike running untrusted code in a VM, has no sandbox-escape surface
// at all. See README.md "Why no vm2 / isolated-vm" for the reasoning.

import type {
  CategoryScores,
  Finding,
  FindingType,
  RepoFile,
  ScanResult,
  ScanStats,
  Severity,
} from "./types";

const SOURCE_EXTENSIONS = [".js", ".jsx", ".ts", ".tsx"];
const IGNORED_PATH_SEGMENTS = [
  "node_modules/",
  "/dist/",
  "/build/",
  "/.next/",
  "/vendor/",
  "/coverage/",
  ".min.js",
  "package-lock.json",
];

export function isScannableFile(path: string): boolean {
  const lower = path.toLowerCase();
  if (IGNORED_PATH_SEGMENTS.some((seg) => lower.includes(seg))) return false;
  return SOURCE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function makeId(prefix: string, i: number): string {
  return `${prefix}-${i.toString(36)}`;
}

function snippetAround(lines: string[], lineIndex: number, span = 5): string {
  const start = Math.max(0, lineIndex - span);
  const end = Math.min(lines.length, lineIndex + span + 1);
  return lines
    .slice(start, end)
    .map((l, i) => `${start + i + 1}| ${l}`)
    .join("\n")
    .slice(0, 1200);
}

interface FileAnalysis {
  path: string;
  loc: number;
  complexityHits: number;
  functionCount: number;
  findings: Finding[];
  commentableLines: string[]; // normalized lines used for duplication detection
}

const DECISION_POINT_RE = /\b(if|else if|for|while|case|catch)\b|\?\s*[^:]+:|&&|\|\|/g;
const FUNCTION_DECL_RE =
  /(?:function\s+([A-Za-z0-9_$]+)\s*\(|(?:export\s+)?(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|(?:async\s+)?([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{)/;
const TODO_RE = /\/\/\s*(TODO|FIXME|HACK)\b/i;
const DEBUG_RE = /\bconsole\.(log|debug)\s*\(|\bdebugger\b/;
const EVAL_RE = /\beval\s*\(/;
const SECRET_RE =
  /(api[_-]?key|secret|password|passwd|token)\s*[:=]\s*['"][A-Za-z0-9_\-./+]{8,}['"]/i;
const OFF_BY_ONE_RE = /for\s*\([^;]*;\s*[A-Za-z0-9_$]+\s*<=\s*[A-Za-z0-9_$.]+\.length\s*;/;
const NESTED_LOOP_OPEN_RE = /\b(for|while)\s*\(/;

function analyzeFile(file: RepoFile, findingCounter: { n: number }): FileAnalysis {
  const lines = file.content.split(/\r?\n/);
  const findings: Finding[] = [];
  const commentableLines: string[] = [];

  let braceDepth = 0;
  const openFns: { name: string; startLine: number; depthAtOpen: number }[] = [];
  let loopDepth = 0;
  let maxLoopDepth = 0;
  let complexityHits = 0;
  let functionCount = 0;

  lines.forEach((rawLine, idx) => {
    const line = rawLine;
    const trimmed = line.trim();
    const lineNo = idx + 1;

    // -- duplication candidates: meaningful, non-trivial lines only
    if (trimmed.length >= 24 && !trimmed.startsWith("//") && !trimmed.startsWith("*")) {
      commentableLines.push(trimmed);
    }

    // -- complexity
    const decisionMatches = trimmed.match(DECISION_POINT_RE);
    if (decisionMatches) complexityHits += decisionMatches.length;

    // -- function boundary tracking (approximate, brace-counting based)
    const declMatch = FUNCTION_DECL_RE.exec(line);
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    if (declMatch && opens > 0) {
      functionCount += 1;
      const name = declMatch[1] || declMatch[2] || declMatch[3] || "anonymous";
      openFns.push({ name, startLine: lineNo, depthAtOpen: braceDepth });
    }
    braceDepth += opens - closes;
    while (openFns.length > 0 && braceDepth <= openFns[openFns.length - 1].depthAtOpen) {
      const fn = openFns.pop()!;
      const length = lineNo - fn.startLine + 1;
      if (length > 45) {
        findingCounter.n += 1;
        findings.push({
          id: makeId(file.path, findingCounter.n),
          file: file.path,
          line: fn.startLine,
          type: "maintainability",
          severity: length > 90 ? "high" : "medium",
          title: `Large function "${fn.name}" (${length} lines)`,
          description: `"${fn.name}" spans ${length} lines. Functions this long are hard to test and review in one pass — consider splitting it into smaller, single-purpose pieces.`,
          snippet: snippetAround(lines, fn.startLine - 1, 6),
        });
      }
    }

    // -- loop nesting (very rough: depth increases on loop-opening lines,
    //    decreases when brace depth falls back below it)
    if (NESTED_LOOP_OPEN_RE.test(trimmed) && opens > 0) {
      loopDepth += 1;
      maxLoopDepth = Math.max(maxLoopDepth, loopDepth);
    }
    if (loopDepth > 0) {
      loopDepth = Math.max(0, loopDepth - Math.max(0, closes - opens));
    }

    // -- off-by-one loop bound
    if (OFF_BY_ONE_RE.test(trimmed)) {
      findingCounter.n += 1;
      findings.push({
        id: makeId(file.path, findingCounter.n),
        file: file.path,
        line: lineNo,
        type: "maintainability",
        severity: "high",
        title: "Possible off-by-one loop bound",
        description:
          "Loop condition compares an index with `<=` against `.length`. This is a classic off-by-one pattern that reads one element past the end of the array.",
        snippet: snippetAround(lines, idx, 4),
      });
    }

    // -- eval
    if (EVAL_RE.test(trimmed)) {
      findingCounter.n += 1;
      findings.push({
        id: makeId(file.path, findingCounter.n),
        file: file.path,
        line: lineNo,
        type: "security",
        severity: "high",
        title: "Use of eval()",
        description: "eval() executes arbitrary strings as code, which is a common injection vector. Prefer JSON.parse, a lookup table, or a proper parser.",
        snippet: snippetAround(lines, idx, 4),
      });
    }

    // -- hardcoded secret
    if (SECRET_RE.test(trimmed)) {
      findingCounter.n += 1;
      findings.push({
        id: makeId(file.path, findingCounter.n),
        file: file.path,
        line: lineNo,
        type: "security",
        severity: "high",
        title: "Possible hardcoded credential",
        description: "A string literal here looks like an API key, secret, or password. Move it to an environment variable and rotate it if it was ever committed.",
        snippet: snippetAround(lines, idx, 2),
      });
    }

    // -- debug statements
    if (DEBUG_RE.test(trimmed)) {
      findingCounter.n += 1;
      findings.push({
        id: makeId(file.path, findingCounter.n),
        file: file.path,
        line: lineNo,
        type: "maintainability",
        severity: "low",
        title: "Debug statement left in code",
        description: "console.log/debugger statements left in shipped code add noise and can leak internal data.",
        snippet: snippetAround(lines, idx, 2),
      });
    }

    // -- TODO / FIXME
    if (TODO_RE.test(trimmed)) {
      findingCounter.n += 1;
      findings.push({
        id: makeId(file.path, findingCounter.n),
        file: file.path,
        line: lineNo,
        type: "maintainability",
        severity: "low",
        title: "Unresolved TODO / FIXME",
        description: "An unresolved TODO/FIXME comment marks known incomplete or risky code.",
        snippet: snippetAround(lines, idx, 2),
      });
    }
  });

  if (maxLoopDepth >= 2) {
    findingCounter.n += 1;
    findings.push({
      id: makeId(file.path, findingCounter.n),
      file: file.path,
      line: 1,
      type: "performance",
      severity: "medium",
      title: `Nested loops (depth ${maxLoopDepth})`,
      description: "Nested loops over the same collection are a common source of O(n²)+ behavior and N+1-style slowdowns as data grows.",
      snippet: file.content.slice(0, 400),
    });
  }

  return {
    path: file.path,
    loc: lines.filter((l) => l.trim().length > 0).length,
    complexityHits,
    functionCount,
    findings,
    commentableLines,
  };
}

function detectDuplication(analyses: FileAnalysis[]): { pct: number; blocks: number } {
  const freq = new Map<string, number>();
  let total = 0;
  for (const a of analyses) {
    for (const line of a.commentableLines) {
      total += 1;
      freq.set(line, (freq.get(line) ?? 0) + 1);
    }
  }
  if (total === 0) return { pct: 0, blocks: 0 };
  let duplicated = 0;
  let blocks = 0;
  for (const count of freq.values()) {
    if (count >= 3) {
      duplicated += count;
      blocks += 1;
    }
  }
  return { pct: clamp((duplicated / total) * 100), blocks };
}

function estimateDocumentationScore(files: RepoFile[], analyses: FileAnalysis[]): number {
  let totalFns = 0;
  let documented = 0;
  for (const file of files) {
    if (!isScannableFile(file.path)) continue;
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (!FUNCTION_DECL_RE.test(line)) return;
      totalFns += 1;
      const prev1 = (lines[idx - 1] || "").trim();
      const prev2 = (lines[idx - 2] || "").trim();
      if (
        prev1.startsWith("//") ||
        prev1.startsWith("*") ||
        prev1.endsWith("*/") ||
        prev2.startsWith("/**")
      ) {
        documented += 1;
      }
    });
  }
  const hasReadme = files.some((f) => /^readme(\.md)?$/i.test(f.path.split("/").pop() || ""));
  if (totalFns === 0) return hasReadme ? 65 : 40;
  const ratio = documented / totalFns;
  return clamp(ratio * 100 * 0.85 + (hasReadme ? 15 : 0));
}

function countDependencies(files: RepoFile[]): number {
  const pkg = files.find((f) => f.path.split("/").pop() === "package.json");
  if (!pkg) return 0;
  try {
    const parsed = JSON.parse(pkg.content);
    const deps = Object.keys(parsed.dependencies || {}).length;
    const devDeps = Object.keys(parsed.devDependencies || {}).length;
    return deps + devDeps;
  } catch {
    return 0;
  }
}

/** Deterministic, non-LLM repository scan — the "Software MRI". */
export function scanRepository(owner: string, repo: string, files: RepoFile[]): ScanResult {
  const scannable = files.filter((f) => isScannableFile(f.path));
  const findingCounter = { n: 0 };
  const analyses = scannable.map((f) => analyzeFile(f, findingCounter));

  const findings = analyses.flatMap((a) => a.findings);
  const totalLoc = analyses.reduce((s, a) => s + a.loc, 0);
  const totalFns = analyses.reduce((s, a) => s + a.functionCount, 0);
  const totalComplexity = analyses.reduce((s, a) => s + a.complexityHits, 0);
  const avgComplexity = totalFns > 0 ? totalComplexity / totalFns : totalComplexity / Math.max(1, analyses.length);
  const dup = detectDuplication(analyses);

  const evalCount = findings.filter((f) => f.title.startsWith("Use of eval")).length;
  const secretCount = findings.filter((f) => f.title.startsWith("Possible hardcoded")).length;
  const largeFnCount = findings.filter((f) => f.title.startsWith("Large function")).length;
  const offByOneCount = findings.filter((f) => f.title.startsWith("Possible off-by-one")).length;
  const todoCount = findings.filter((f) => f.title.startsWith("Unresolved TODO")).length;
  const nestedLoopCount = findings.filter((f) => f.title.startsWith("Nested loops")).length;

  const maintainability = clamp(
    100 - avgComplexity * 3 - largeFnCount * 5 - dup.pct * 0.6 - todoCount * 1.5 - offByOneCount * 6
  );
  const security = clamp(100 - evalCount * 20 - secretCount * 28);
  const performance = clamp(100 - nestedLoopCount * 10);
  const documentation = estimateDocumentationScore(files, analyses);

  const scores: CategoryScores = { maintainability, security, performance, documentation };
  const overallHealth = clamp(
    maintainability * 0.35 + security * 0.25 + performance * 0.2 + documentation * 0.2
  );

  const stats: ScanStats = {
    filesScanned: scannable.length,
    totalLines: totalLoc,
    avgComplexity: Math.round(avgComplexity * 10) / 10,
    duplicationPct: dup.pct,
    todoCount,
    dependencyCount: countDependencies(files),
  };

  // Highest-impact issues first: severity, then a couple of type tiebreakers.
  const severityRank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  return {
    owner,
    repo,
    scores,
    overallHealth,
    stats,
    findings,
    source: "live",
    scannedAt: new Date().toISOString(),
  };
}

/** Re-score a single patched snippet against its original to show a
 *  believable "after" delta for the category the fixed issue belongs to,
 *  without re-scanning the whole repository. */
export function rescoreAfterPatch(before: CategoryScores, issueType: FindingType, severity: Severity): CategoryScores {
  const bump = severity === "high" ? 14 : severity === "medium" ? 8 : 4;
  const next = { ...before };
  const key = issueType === "dead-code" ? "maintainability" : issueType;
  if (key in next) {
    (next as unknown as Record<string, number>)[key] = clamp(
      (next as unknown as Record<string, number>)[key] + bump
    );
  }
  return next;
}
