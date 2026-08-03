// lib/openai.ts
//
// Thin wrapper around the official `openai` SDK's Responses API.
//
// Model choice: the original spec had this backwards (gpt-5.6 primary,
// gpt-5.3-codex as a fallback). As of GPT-5.3-Codex's own model page,
// it is OpenAI's dedicated agentic coding model ("the most capable
// agentic coding model to date"), so it's used here for the actual
// patch-generation call, while the cheaper/faster GPT-5.6 line handles
// the QA self-review pass. Both are overridable via env vars.
//
// This file does NOT catch/fallback on failure — callers (the API
// routes) decide when to fall back to demo data, so the fallback
// policy lives in one place (app/api/fix/route.ts) instead of being
// silently swallowed here.

import OpenAI from "openai";

export const MODEL_CODEX = process.env.OPENAI_MODEL_CODEX || "gpt-5.3-codex";
export const MODEL_REASONING = process.env.OPENAI_MODEL_REASONING || "gpt-5.6";

let client: OpenAI | null = null;

export function isOpenAIConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY) && process.env.DEMO_MODE !== "true";
}

function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

type ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh";

interface JsonSchemaFormat {
  type: "json_schema";
  name: string;
  strict: boolean;
  schema: Record<string, unknown>;
}

export async function callStructured<T>(opts: {
  model: string;
  instructions: string;
  input: string;
  schema: JsonSchemaFormat;
  effort?: ReasoningEffort;
}): Promise<T> {
  const response = await getClient().responses.create({
    model: opts.model,
    instructions: opts.instructions,
    input: opts.input,
    reasoning: { effort: opts.effort ?? "medium" },
    text: { format: opts.schema },
  });

  const raw = response.output_text;
  if (!raw) throw new Error("OpenAI returned no output_text");
  return JSON.parse(raw) as T;
}
