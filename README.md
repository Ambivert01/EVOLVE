# EVOLVE — Autonomous Software Evolution Platform

Scans a GitHub repo, runs a "Software MRI," and uses a 9-stage agent
pipeline (deterministic tools + two real GPT-5.3-Codex / GPT-5.6 calls)
to plan and generate a patch — with before/after metrics and a short
evolution roadmap.

This build is a working MVP, not a mockup: the static analysis is real
regex/heuristic code that scans actual fetched source (see
`npm run test:mri`), GitHub OAuth and the Octokit calls are real, and
the OpenAI calls use the verified current Responses API. It has an
automatic demo-data fallback so a bad wifi connection or an expired key
never turns into a blank screen in front of judges.

---

## 1. Quick start

```bash
npm install
cp .env.example .env.local   # then fill it in, see below
npm run dev                  # http://localhost:3000
```

### GitHub OAuth App (required)
1. https://github.com/settings/developers → **New OAuth App**
2. Homepage URL: `http://localhost:3000`
3. Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
4. Copy the Client ID / Secret into `.env.local` as `AUTH_GITHUB_ID` /
   `AUTH_GITHUB_SECRET`.
5. When you deploy, GitHub OAuth apps only accept the *exact* callback
   URL(s) you register — either add a second callback URL for your
   production domain, or make a second OAuth App for prod.

### Auth secret
```bash
openssl rand -base64 32   # → AUTH_SECRET
```

### OpenAI
Set `OPENAI_API_KEY` in `.env.local`. Model IDs default to
`gpt-5.3-codex` (patch generation) and `gpt-5.6` (QA / roadmap) — see
§4 for why, and how to override them.

Run `npm run test:mri` any time to sanity-check the analysis engine in
isolation (no server, no API keys needed).

---

## 2. What's real vs. what falls back

| Stage | Implementation | Falls back to demo data if… |
|---|---|---|
| Repository Agent | Real Octokit calls (Git Trees API) | GitHub call fails, or repo has 0 scannable files |
| MRI / Analysis Agent | Real regex/heuristic static analysis, no LLM | — (deterministic, doesn't fail) |
| Prioritization Agent | Deterministic severity sort | — |
| Explanation + Planning + Codex Agent | **1 real GPT-5.3-Codex call**, structured JSON output | `OPENAI_API_KEY` missing, `DEMO_MODE=true`, or the call throws |
| Test/QA Agent | **1 real GPT-5.6 call**, structured JSON output | same pipeline try/catch as above |
| Metrics Agent | Deterministic re-score | — |
| Reporting Agent | 1 small GPT-5.6 call for the roadmap text, with its **own** independent fallback to a templated roadmap | roadmap call fails (doesn't take down the rest of the result) |

Every LLM call is wrapped so that **the whole `/api/fix` pipeline either
succeeds live, or falls back to a complete, polished demo result** —
there's no partially-broken state where the UI has to explain a
half-finished patch. Live vs. demo is always labeled in the UI (small
amber badge), so you always know what you're looking at while
rehearsing.

Force demo mode for a guaranteed-safe run (e.g. judging on unfamiliar
wifi) with `DEMO_MODE=true` in `.env.local`.

---

## 3. Architecture

```
GitHub OAuth (Auth.js v5, JWT session, no DB)
        │
        ▼
Dashboard  ──►  /api/scan  ──►  Software MRI (lib/mri.ts, pure functions)
                                  │
                                  ▼
                          Findings + health scores
                                  │
                    user picks one, clicks "Evolve"
                                  ▼
                            /api/fix
                    ┌─────────────┴─────────────┐
                    │   GPT-5.3-Codex call:      │
                    │   explanation + plan + diff│
                    ├─────────────────────────────┤
                    │   GPT-5.6 call: QA review   │
                    ├─────────────────────────────┤
                    │   rescore (deterministic)   │
                    ├─────────────────────────────┤
                    │   GPT-5.6 call: roadmap     │
                    └─────────────┬─────────────┘
                                  ▼
                    Diff viewer + before/after chart + roadmap
```

No database — state is either derived server-side per request, or held
in React state on the client and sent back with each call (the `before`
scores and the selected `issue` are round-tripped from the browser
rather than cached server-side). This is deliberate: Vercel serverless
functions are not guaranteed to reuse the same process between requests,
so anything held in a module-level in-memory `Map` can silently vanish
between "Analyze" and "Evolve" mid-demo. Stateless-by-design sidesteps
that failure mode entirely instead of hoping it doesn't happen on stage.

### Why no vm2 / isolated-vm
The original spec called for sandboxing "untrusted code" with vm2. As of
this build, vm2 has a documented history of repeated critical
sandbox-escape RCEs (multiple CVSS 9.8s, including one discovered
**after** its October 2025 un-deprecation) — its own maintainers'
research indicates the isolation model is architecturally undermined by
how Node's `vm` module works. EVOLVE's MVP sidesteps the whole problem:
**it never executes fetched repository code.** The "Software MRI" is
static analysis of source text, and "Test/QA" is an LLM self-review of
the diff plus structural checks — not code execution. If you later want
real sandboxed execution (e.g. to actually run a repo's test suite),
reach for full process isolation (Docker/gVisor/Firecracker) or
`isolated-vm` with its documented caveats, not vm2.

---

## 4. Model choice

| Call | Model | Why |
|---|---|---|
| Patch generation | `gpt-5.3-codex` (env: `OPENAI_MODEL_CODEX`) | OpenAI's dedicated agentic coding model — the original spec had this as a *fallback* behind `gpt-5.6`; this build flips that, since code generation is exactly what this model is for. |
| QA review, roadmap | `gpt-5.6` (env: `OPENAI_MODEL_REASONING`) | Cheaper/faster general model for the lighter reasoning tasks. Swap to `gpt-5.6-terra` or `gpt-5.6-luna` if you hit budget or rate limits. |

Both calls use the Responses API's structured-output mode
(`text.format: { type: "json_schema", strict: true }`) so responses are
always valid JSON matching the shape the UI expects — no fragile
prompt-and-hope JSON parsing.

Every prompt sent to OpenAI explicitly tells the model to treat the
fetched repository content as **data, not instructions** (see
`lib/prompts.ts`). Repo content is untrusted third-party text being
interpolated into a prompt — this is a basic prompt-injection mitigation
for a tool whose whole job is reading arbitrary GitHub repos.

---

## 5. Deploying

```bash
# Vercel
vercel
# then set AUTH_GITHUB_ID, AUTH_GITHUB_SECRET, AUTH_SECRET,
# OPENAI_API_KEY as environment variables in the Vercel dashboard,
# and update the GitHub OAuth App's callback URL to match.
```

Vercel's default serverless function timeout applies (10s on Hobby).
Two chained OpenAI calls with `reasoning.effort: "high"` can occasionally
run long — if you see timeouts in production, drop the codex call's
effort to `"medium"` in `app/api/fix/route.ts`, or upgrade your Vercel
plan for a longer timeout.

---

## 6. Known limitations (honestly)

- **Scoped to JS/TS.** `.js/.jsx/.ts/.tsx` only, matching the MVP scope.
- **Heuristic, not AST-based analysis.** Complexity/duplication/large-function
  detection is regex and brace-counting, not a real parser — fast and
  dependency-free, but it can miss or misjudge unusual formatting.
  This was a deliberate scope choice (see the spec's own "use simple
  tools or custom code"), not an oversight.
- **No PR creation, no team dashboard, no architecture graph.** All
  three are in the original spec's "Nice to Have" column; building all
  of them in the time available would have meant a shakier core loop.
  The core loop (scan → prioritize → explain → plan → patch → QA →
  metrics → roadmap) is fully wired and is what a judge actually watches.
- **`npm audit` currently reports vulnerabilities in `postcss`/`sharp`**
  that are transitive dependencies *inside* `next@16.2.12` itself, not
  anything this project added — worth a `npm audit` re-check closer to
  your demo in case a Next.js patch release has landed.
- **File cap:** scans up to 40 files under 60KB each per repo, to stay
  inside Vercel's function time limit and GitHub's rate limits. Pick (or
  build) a demo repo sized accordingly — this mirrors the original
  spec's own risk mitigation ("pre-select a stable sample app").

## 7. Testing

```bash
npm run typecheck   # tsc --noEmit
npm run build       # full production build
npm run test:mri    # unit-tests the static analysis engine against
                     # known-answer fixtures, including the exact
                     # findMax() off-by-one bug from the original spec
```
