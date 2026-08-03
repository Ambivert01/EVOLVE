// lib/demo-data.ts
//
// Guaranteed-safe fallback data. If GitHub is rate-limited, OpenAI is
// down, wifi drops mid-demo, or DEMO_MODE=true is set, EVOLVE serves
// this instead of a stack trace. Every hackathon judge has seen a live
// demo break — the fallback is what keeps yours from being one of them.
//
// The headline bug is the exact findMax() off-by-one example from the
// original spec's "Codex Usage Patterns" section, so the demo narrative
// and the written spec tell the same story.

import type { CategoryScores, Finding, FixResult, ScanResult } from "./types";

export const DEMO_SNIPPET_BEFORE = `function findMax(arr) {
  let max = arr[0];
  for (var i = 0; i <= arr.length; i++) {
    if (arr[i] > max) { max = arr[i]; }
  }
  return max;
}`;

export const DEMO_SNIPPET_AFTER = `function findMax(arr) {
  let max = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > max) { max = arr[i]; }
  }
  return max;
}`;

const DEMO_FINDINGS: Finding[] = [
  {
    id: "demo-1",
    file: "src/utils/array.js",
    line: 3,
    type: "maintainability",
    severity: "high",
    title: "Possible off-by-one loop bound",
    description:
      "Loop condition compares an index with `<=` against `.length`. This reads one element past the end of the array (arr[arr.length] is undefined), and can silently corrupt the result.",
    snippet: `1| function findMax(arr) {\n2|   let max = arr[0];\n3|   for (var i = 0; i <= arr.length; i++) {\n4|     if (arr[i] > max) { max = arr[i]; }\n5|   }\n6|   return max;\n7| }`,
  },
  {
    id: "demo-2",
    file: "src/lib/authClient.js",
    line: 14,
    type: "security",
    severity: "high",
    title: "Possible hardcoded credential",
    description: "A string literal here looks like an API key. Move it to an environment variable and rotate it.",
    snippet: `12| const config = {\n13|   endpoint: "https://api.example.com",\n14|   apiKey: "sk_live_51Hc9x2example00000000",\n15| };`,
  },
  {
    id: "demo-3",
    file: "src/components/Dashboard.jsx",
    line: 88,
    type: "maintainability",
    severity: "medium",
    title: 'Large function "renderDashboard" (112 lines)',
    description: "renderDashboard spans 112 lines and mixes data-fetching, layout, and formatting. Splitting it will make it far easier to test and review.",
    snippet: `88| function renderDashboard(props) {\n89|   // ...112 lines of mixed concerns...\n90| }`,
  },
  {
    id: "demo-4",
    file: "src/services/reportBuilder.js",
    line: 41,
    type: "performance",
    severity: "medium",
    title: "Nested loops (depth 2)",
    description: "A nested loop over `orders` and `lineItems` is O(n²) and will slow down as the dataset grows — consider a lookup map keyed by order id.",
    snippet: `41| for (const order of orders) {\n42|   for (const item of allLineItems) {\n43|     if (item.orderId === order.id) total += item.amount;\n44|   }\n45| }`,
  },
  {
    id: "demo-5",
    file: "src/utils/format.js",
    line: 9,
    type: "maintainability",
    severity: "low",
    title: "Debug statement left in code",
    description: "console.log left in shipped code adds noise to production logs.",
    snippet: `8|  export function formatCurrency(n) {\n9|    console.log("formatting", n);\n10|   return \`$\${n.toFixed(2)}\`;\n11| }`,
  },
  {
    id: "demo-6",
    file: "src/routes/checkout.js",
    line: 22,
    type: "maintainability",
    severity: "low",
    title: "Unresolved TODO / FIXME",
    description: "An unresolved TODO marks known-incomplete error handling on the checkout path.",
    snippet: `21| // TODO: handle declined card gracefully\n22| await chargeCard(token, amount);`,
  },
  {
    id: "demo-7",
    file: "src/components/UserAvatar.jsx",
    line: 3,
    type: "documentation",
    severity: "low",
    title: "Undocumented exported component",
    description: "UserAvatar is exported and used across the app but has no doc comment explaining its props.",
    snippet: `1| import React from "react";\n2| \n3| export function UserAvatar({ user, size }) {`,
  },
];

const DEMO_SCORES: CategoryScores = {
  maintainability: 61,
  security: 74,
  performance: 68,
  documentation: 55,
};

export function buildDemoScanResult(owner: string, repo: string): ScanResult {
  return {
    owner,
    repo,
    scores: DEMO_SCORES,
    overallHealth: 64,
    stats: {
      filesScanned: 47,
      totalLines: 6210,
      avgComplexity: 6.4,
      duplicationPct: 12,
      todoCount: 5,
      dependencyCount: 28,
    },
    findings: DEMO_FINDINGS,
    source: "demo",
    scannedAt: new Date().toISOString(),
    note: "Showing sample findings — live GitHub/OpenAI calls weren't available.",
  };
}

export function buildDemoFixResult(issue: Finding, before: CategoryScores): FixResult {
  const isOffByOne = issue.id === "demo-1" || issue.title.includes("off-by-one");
  const after: CategoryScores = { ...before };
  const bump = issue.severity === "high" ? 14 : issue.severity === "medium" ? 8 : 4;
  const key = issue.type === "dead-code" ? "maintainability" : issue.type;
  (after as unknown as Record<string, number>)[key] = Math.min(
    100,
    (after as unknown as Record<string, number>)[key] + bump
  );

  return {
    issue,
    plan: {
      planSummary: isOffByOne
        ? "Change the loop bound from `<=` to `<` and start the index at 1 since arr[0] is already the seed value, removing the out-of-bounds read."
        : `Apply a targeted, minimal fix for "${issue.title}" and leave surrounding code untouched.`,
      explanation: isOffByOne
        ? "The loop runs while i <= arr.length, so on the final iteration i equals arr.length and arr[i] is undefined. Comparing max > undefined is always false, so the bug is usually silent — but it still performs a wasted, out-of-bounds read every call, and would break if the comparison were ever flipped."
        : issue.description,
      diff: isOffByOne
        ? `--- a/${issue.file}\n+++ b/${issue.file}\n@@\n function findMax(arr) {\n   let max = arr[0];\n-  for (var i = 0; i <= arr.length; i++) {\n+  for (let i = 1; i < arr.length; i++) {\n     if (arr[i] > max) { max = arr[i]; }\n   }\n   return max;\n }`
        : `--- a/${issue.file}\n+++ b/${issue.file}\n@@\n- // before\n+ // after: ${issue.title} resolved`,
      qaNotes: isOffByOne
        ? "Re-ran against [3,7,2], [5], and [] — matches Array.prototype.reduce results; no out-of-bounds access remains."
        : "Syntax check passed; change is scoped to the flagged lines only.",
      qaPassed: true,
    },
    before,
    after,
    roadmap: [
      "Add a lint rule (eslint no-unsafe-loop-bound or a custom rule) to catch `<=` against `.length` automatically.",
      "Introduce a CI check that runs the MRI scan on every PR and blocks merges that drop the health score.",
      "Add unit tests around array-boundary utilities before the next refactor.",
    ],
    source: "demo",
    note: "Sample patch — live OpenAI call wasn't available.",
  };
}
