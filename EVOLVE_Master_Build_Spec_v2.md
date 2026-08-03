# EVOLVE — Master Build Specification (Version 2.0)

> Supersedes v1.0. This version reflects a working, build-tested MVP
> (see the delivered `evolve/` codebase) rather than a plan. Where v2
> disagrees with v1, it's because v1's assumption was checked against
> current sources and turned out to be wrong, unavailable, or riskier
> than an alternative — each change is logged below.

---

## Changelog from v1.0

| # | v1.0 said | v2.0 says | Why |
|---|---|---|---|
| 1 | `gpt-5.6` primary, `gpt-5.3-codex` fallback | `gpt-5.3-codex` primary for patch generation, `gpt-5.6` for lighter reasoning | GPT-5.3-Codex is confirmed as OpenAI's dedicated agentic coding model and is now API-accessible — it's the better default for the step that actually writes code, not a fallback. |
| 2 | Sandbox untrusted code with `vm2` | Don't execute fetched repo code at all in the MVP | `vm2` has a documented pattern of repeated critical sandbox-escape RCEs, including one discovered *after* its Oct 2025 un-deprecation. The architecture doesn't need code execution — static analysis + an LLM QA self-review cover the MVP's "Test/QA" needs without that attack surface. |
| 3 | Two documents listed two different 9-agent rosters (Master Spec: Repository/MRI/Architecture/Technical Debt/Planning/Codex/Test/Review/Reporting — Executive Summary: Repo Importer/Analysis/Prioritization/Explanation/Planning/Codex Generation/Test-QA/Metrics/Reporting) | One reconciled roster (below) | The two source docs disagreed with each other on what the 9 agents even were. Judges reading both would notice. |
| 4 | "World's First Autonomous Software Evolution Platform" | Dropped the superlative from the pitch | Unverifiable and easy for a judge to challenge in Q&A (AI code-review/refactor tools already exist). The MRI framing + before/after metrics + roadmap is the genuinely distinctive part — lead with that instead. |
| 5 | In-memory server state between pipeline steps | Fully stateless API routes; scan results and selected issue round-trip through the client | Vercel serverless functions aren't guaranteed to reuse the same process between requests — an in-memory cache can silently vanish mid-demo between "Analyze" and "Evolve." |
| 6 | NextAuth.js + GitHub provider (v4-style) | Auth.js v5 (`next-auth@beta`), JWT sessions, `AUTH_GITHUB_ID`/`AUTH_GITHUB_SECRET`/`AUTH_SECRET` env convention | v4's App-Router support is a workaround; v5 is native to it and is what current App Router projects actually use, despite still being tagged `beta` on npm. |
| 7 | Recursive `/contents` calls to fetch repo files | One recursive Git Trees API call, capped at 40 files / 60KB each | Fewer requests (rate-limit and time-limit safety), and an explicit cap turns "repo too big/complex" from a demo-day crash into a graceful, intentional limit. |
| 8 | No explicit plan for live-demo failure | Automatic, labeled demo-data fallback on any GitHub/OpenAI failure, plus a `DEMO_MODE=true` override | The single highest-leverage change for judging day. A visible amber "demo data" badge is more credible than a stack trace. |

---

## 1. Vision

EVOLVE is an AI-assisted engineering platform that scans a repository,
diagnoses technical debt the way an MRI diagnoses a body, and uses an
agent pipeline — deterministic static analysis plus two targeted
GPT-5.3-Codex/GPT-5.6 calls — to plan and generate a real, reviewable
patch, with before/after metrics and a short evolution roadmap.

## 2. Problem

Unchanged from v1: technical debt, poor documentation, slow onboarding,
and review bottlenecks are real, familiar pain for engineering teams.
Most existing tools *detect* issues; EVOLVE also plans and generates a
fix for one, end to end, in front of the judge.

## 3. Why this pitch holds up under questions

- **Concrete before/after metrics**, not a vibes-based "AI reviewed
  your code" claim — the health score is computed from the same
  source before and after the patch, using the same formula.
- **A real, specific bug in the demo**, not a synthetic one: the
  off-by-one loop-bound detector is a genuine static-analysis rule
  (see `npm run test:mri`), and it's the same bug class as the spec's
  own `findMax()` example — the written spec and the live demo now
  tell the same story.
- **Honest about what's deterministic vs. LLM-driven.** Being able to
  say "5 of these 9 stages are fast, free, deterministic tools; 2 are
  real LLM calls we deliberately combined for latency and cost" reads
  as more sophisticated to a technical judge than implying all 9 are
  independent model calls — and it's also just true.
- Dropped "world's first" — see Changelog #4.

## 4. Product Overview

```
GitHub Repo → Software MRI → Findings + Priority
     → user selects one → Explain + Plan + Patch (GPT-5.3-Codex)
     → QA review (GPT-5.6) → Updated Metrics → Roadmap → Report
```

## 5. MVP Scope (as built)

**Built and working end to end:**
GitHub OAuth login · repository import (Git Trees API) · Software MRI
static analysis (complexity, duplication, dead code, security,
performance, docs) · health dashboard · issue list with severity ·
9-stage agent pipeline visualization · GPT-5.3-Codex patch generation ·
GPT-5.6 QA self-review · unified diff viewer · before/after metrics
chart · roadmap timeline · automatic demo-data fallback.

**Deliberately deferred past the MVP** (all were v1's own "Nice to
Have" list — still nice to have, still correctly out of scope for a
first working version):
PR creation, team dashboard, full dependency/architecture graph, real
sandboxed test execution, multi-language support beyond JS/TS.

## 6. User Journey

Unchanged from v1: Login → Select Repository → Run MRI → View
Engineering Health → Select Recommendation → Generate Patch → Review
Diff → Apply Fix → View Improved Metrics. Every step is implemented and
demoable in the delivered build.

## 7. Reconciled Agent Roster (9 stages)

| # | Agent | Kind | Real implementation |
|---|---|---|---|
| 1 | Repository Agent | Tool | Octokit Git Trees API |
| 2 | MRI Agent | Tool | `lib/mri.ts` static analysis |
| 3 | Prioritization Agent | Tool | Deterministic severity sort |
| 4 | Explanation Agent | LLM | Part of the GPT-5.3-Codex call |
| 5 | Planning Agent | LLM | Part of the GPT-5.3-Codex call |
| 6 | Codex Agent | LLM | GPT-5.3-Codex, structured JSON diff output |
| 7 | Test/QA Agent | LLM | GPT-5.6 self-review call |
| 8 | Metrics Agent | Tool | Deterministic re-score |
| 9 | Reporting Agent | Tool + LLM | Aggregation (tool) + roadmap text (small GPT-5.6 call, independently fallback-safe) |

Stages 4–6 are one API call under the hood, shown as three pipeline
steps in the UI because they *are* three distinct pieces of reasoning
the model is asked to do in one structured response (see
`lib/prompts.ts` → `buildPlanAndPatchPrompt`) — this is disclosed, not
hidden, in the README for anyone who reads the code.

## 8. Architecture

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 ·
Auth.js v5 (GitHub OAuth, JWT sessions, no DB) · Octokit · OpenAI SDK
(Responses API, structured outputs) · Recharts. No database — see
Changelog #5 for why state is round-tripped through the client instead
of cached server-side. Full diagram and rationale in the codebase
README.

## 9. Development Order (revised for a compressed timeline)

If your actual submission deadline is close, build and rehearse in this
order — each step leaves you with something demoable, so you can stop
after any of them and still have a working demo:

1. **Auth + repo list.** Nothing else matters if login is broken.
2. **Scan a real repo → dashboard renders.** This alone is a demoable
   "Software MRI" moment even with zero AI calls.
3. **Wire the demo-data fallback FIRST, before the live OpenAI call.**
   Counterintuitive, but it means you have a complete, demoable "Evolve"
   flow before your API key even works — the live call becomes a
   strict upgrade you can add and test with zero risk to the fallback.
4. **Live GPT-5.3-Codex + GPT-5.6 calls**, with the fallback already in
   place as a safety net.
5. **Polish:** pipeline animation timing, chart, roadmap, README.
6. **Rehearse the demo on the actual repo you'll show, on the actual
   wifi you'll have**, at least once, start to finish.

## 10. Demo Script (updated 3-minute storyboard)

- **0:00–0:20** — "Logging into EVOLVE via GitHub." (real OAuth)
- **0:20–0:50** — Pick a repo, click **Run Software MRI Scan**. Narrate
  the pipeline steps lighting up (Repository → MRI → Prioritization).
- **0:50–1:20** — Dashboard: health gauges, findings list, call out the
  off-by-one finding specifically — "EVOLVE caught the exact class of
  bug our own written spec used as an example."
- **1:20–2:10** — Click **Evolve** on that finding. Narrate Explanation
  → Planning → Codex → QA lighting up. Show the diff.
- **2:10–2:40** — Before/after chart. "Maintainability up, one click."
- **2:40–3:00** — Roadmap. Close on the health score delta.

If anything looks slow to load or wifi is bad, the demo-data fallback
means the visuals never stall on a spinner longer than the pipeline
animation itself — worth saying once, briefly, if a judge asks how
reliability was handled; it's a legitimate engineering answer.

## 11. Submission Strategy

Unchanged process from v1 (deployed link, public repo, ≤3 min demo
video, written doc, BlockseBlock submission with all links) — **first
confirm your actual deadline on your hackathon's BlockseBlock event
page.** v1 mentioned "before Aug 3" without a year; that couldn't be
verified from outside your account, and it changes how much of §5's
deferred list is realistic to revisit before submitting.
