import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import type { CategoryScores, Finding, FixResult } from "@/lib/types";
import { rescoreAfterPatch } from "@/lib/mri";
import { callStructured, isOpenAIConfigured, MODEL_CODEX, MODEL_REASONING } from "@/lib/openai";
import {
  buildPlanAndPatchPrompt,
  PLAN_AND_PATCH_SCHEMA,
  buildQaReviewPrompt,
  QA_REVIEW_SCHEMA,
  buildRoadmapPrompt,
  ROADMAP_SCHEMA,
} from "@/lib/prompts";
import { buildDemoFixResult } from "@/lib/demo-data";

interface FixRequestBody {
  owner: string;
  repo: string;
  issue: Finding;
  before: CategoryScores;
  remainingTitles?: string[];
}

const FALLBACK_ROADMAP = [
  "Add a CI check that runs the MRI scan on every PR and blocks health-score regressions.",
  "Write unit tests around the areas this fix touched before the next refactor.",
  "Re-run EVOLVE after merging to confirm the health score improvement holds.",
];

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = (await req.json()) as FixRequestBody;
  const { issue, before, remainingTitles = [] } = body;
  if (!issue || !before) {
    return NextResponse.json({ error: "issue and before scores are required" }, { status: 400 });
  }

  if (!isOpenAIConfigured()) {
    return NextResponse.json(buildDemoFixResult(issue, before));
  }

  try {
    // Explanation + Planning + Codex Generation, one GPT-5.3-Codex call.
    const { instructions: planInstr, input: planInput } = buildPlanAndPatchPrompt(issue);
    const patch = await callStructured<{ planSummary: string; explanation: string; diff: string }>({
      model: MODEL_CODEX,
      instructions: planInstr,
      input: planInput,
      schema: PLAN_AND_PATCH_SCHEMA,
      effort: "high",
    });

    // Test / QA self-review, a second, cheaper call.
    const { instructions: qaInstr, input: qaInput } = buildQaReviewPrompt(issue, patch.diff);
    const qa = await callStructured<{ qaPassed: boolean; qaNotes: string }>({
      model: MODEL_REASONING,
      instructions: qaInstr,
      input: qaInput,
      schema: QA_REVIEW_SCHEMA,
      effort: "low",
    });

    // Metrics Agent — deterministic re-score, no LLM involved.
    const after = rescoreAfterPatch(before, issue.type, issue.severity);

    // Reporting Agent — a short roadmap; falls back to a templated one
    // independently so one flaky call doesn't sink an otherwise-good fix.
    let roadmap = FALLBACK_ROADMAP;
    try {
      const { instructions: rmInstr, input: rmInput } = buildRoadmapPrompt(
        body.owner,
        body.repo,
        remainingTitles.slice(0, 5)
      );
      const rm = await callStructured<{ steps: string[] }>({
        model: MODEL_REASONING,
        instructions: rmInstr,
        input: rmInput,
        schema: ROADMAP_SCHEMA,
        effort: "low",
      });
      if (rm.steps?.length) roadmap = rm.steps;
    } catch (err) {
      console.warn("[/api/fix] Roadmap call failed, using templated roadmap:", err);
    }

    const result: FixResult = {
      issue,
      plan: {
        planSummary: patch.planSummary,
        explanation: patch.explanation,
        diff: patch.diff,
        qaNotes: qa.qaNotes,
        qaPassed: qa.qaPassed,
      },
      before,
      after,
      roadmap,
      source: "live",
    };
    return NextResponse.json(result);
  } catch (err) {
    console.error("[/api/fix] Live agent pipeline failed, serving demo data:", err);
    return NextResponse.json(buildDemoFixResult(issue, before));
  }
}
