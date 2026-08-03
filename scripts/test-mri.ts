import { scanRepository } from "../lib/mri";
import type { RepoFile } from "../lib/types";

const messyFile: RepoFile = {
  path: "src/utils/array.js",
  content: `function findMax(arr) {
  let max = arr[0];
  for (var i = 0; i <= arr.length; i++) {
    if (arr[i] > max) { max = arr[i]; }
  }
  return max;
}

function leakyConfig() {
  const apiKey = "sk_live_REDACTED_FOR_TEST";
  console.log("loaded config", apiKey);
  return apiKey;
}

// TODO: this whole module needs a rewrite
function dangerousEval(userInput) {
  return eval(userInput);
}

function matchOrders(orders, items) {
  for (const order of orders) {
    for (const item of items) {
      if (item.orderId === order.id) {
        order.total += item.amount;
      }
    }
  }
  return orders;
}
`,
};

// A deliberately long, low-complexity function (45+ lines, few branches)
// to confirm the "large function" detector fires on length even without
// heavy branching.
const longBody = Array.from({ length: 50 }, (_, i) => `  const line${i} = ${i};`).join("\n");
const largeFnFile: RepoFile = {
  path: "src/utils/big.js",
  content: `function bigFunction() {\n${longBody}\n  return line0;\n}\n`,
};

const cleanFile: RepoFile = {
  path: "src/utils/clean.ts",
  content: `/**
 * Adds two numbers.
 */
export function add(a: number, b: number): number {
  return a + b;
}

/**
 * Multiplies two numbers.
 */
export function multiply(a: number, b: number): number {
  return a * b;
}
`,
};

function expect(label: string, condition: boolean) {
  console.log(`${condition ? "PASS" : "FAIL"} — ${label}`);
  if (!condition) process.exitCode = 1;
}

const result = scanRepository("test-owner", "test-repo", [messyFile, largeFnFile, cleanFile]);

console.log("\n--- Findings ---");
result.findings.forEach((f) =>
  console.log(`[${f.severity.toUpperCase()}] ${f.type} — ${f.title} (${f.file}:${f.line})`)
);
console.log("\n--- Scores ---");
console.log(result.scores);
console.log("Overall health:", result.overallHealth);
console.log("Stats:", result.stats);

console.log("\n--- Assertions ---");
expect(
  "detects the off-by-one loop bound",
  result.findings.some((f) => f.title.includes("off-by-one") && f.file === "src/utils/array.js")
);
expect(
  "detects eval()",
  result.findings.some((f) => f.title.includes("eval") && f.file === "src/utils/array.js")
);
expect(
  "detects the hardcoded secret",
  result.findings.some((f) => f.title.includes("hardcoded credential"))
);
expect(
  "detects the console.log debug statement",
  result.findings.some((f) => f.title.includes("Debug statement"))
);
expect(
  "detects the TODO comment",
  result.findings.some((f) => f.title.includes("TODO"))
);
expect(
  "detects nested loops",
  result.findings.some((f) => f.title.includes("Nested loops"))
);
expect(
  "detects the 50-line function as large",
  result.findings.some((f) => f.title.includes("bigFunction"))
);
expect(
  "does NOT flag the clean, documented file with anything",
  !result.findings.some((f) => f.file === "src/utils/clean.ts")
);
// Documentation score is computed repo-wide on purpose (an isolated
// pocket of well-documented code shouldn't hide a poorly-documented
// majority) — so check it in isolation against the other fixtures here,
// rather than expecting the mixed repo-wide score to be high.
const cleanOnly = scanRepository("test-owner", "test-repo", [cleanFile]);
expect(
  "documentation score is high when scanning only the fully-commented file",
  cleanOnly.scores.documentation > 70
);
expect(
  "mixed repo's documentation score is correctly dragged down by undocumented functions",
  result.scores.documentation < cleanOnly.scores.documentation
);
expect(
  "security score is meaningfully penalized by eval + secret",
  result.scores.security <= 60
);
expect("overall health is a number between 0 and 100", result.overallHealth >= 0 && result.overallHealth <= 100);
expect("findings are sorted high severity first", result.findings[0]?.severity === "high");

console.log(
  process.exitCode === 1 ? "\nSome assertions FAILED." : "\nAll assertions passed."
);
