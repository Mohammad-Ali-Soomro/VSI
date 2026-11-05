# Groq-powered beta demo

Groq powers live discovery, proposed business blueprints and SOP interpretation through the existing server-side Agents SDK. Workflow execution, research fixtures, sends, contracts and other business effects remain simulated or disabled. A model key does not activate connectors or autonomous execution.

## Server setup

Keep keys in ignored `.env.local` locally or server environment settings on the eventual host. Never use `NEXT_PUBLIC_` names, commit keys or paste them into interviews/SOPs.

```dotenv
MOCK_AI=false
AI_PROVIDER=groq
GROQ_API_KEY=your_key_here
GROQ_DISCOVERY_MODEL=openai/gpt-oss-120b
GROQ_BLUEPRINT_MODEL=openai/gpt-oss-120b
GROQ_SOP_MODEL=openai/gpt-oss-120b
```

Existing Supabase, application-origin and discovery-signing settings remain required. Restart after changing environment settings. Model availability and quotas depend on the Groq account; recheck compatibility when changing models. OpenAI remains supported with `AI_PROVIDER=openai` (also the default when blank) and existing `OPENAI_*` settings. There is no cross-provider fallback. Only `MOCK_AI=true` enables scripted fixtures; missing live SOP configuration now fails explicitly.

Groq uses the SDK's Chat Completions transport at the fixed `https://api.groq.com/openai/v1` endpoint. OpenAI retains Responses at its fixed official endpoint. Credentials cannot be forwarded through arbitrary base-URL configuration. Tracing is disabled; all three agents have no tools/handoffs, one turn, bounded tokens/timeouts and no automatic SDK retries. Persisted Groq model provenance is `groq:<model>`. Discovery records real token usage. Currency estimates remain unknown without operator-provided prices for the selected model; clear old discovery price settings when switching providers. Existing token/request bounds are not a global dollar cap: configure the Groq project spend limit separately.

Blueprint output now restricts citations to current known discovery IDs and expresses existing category-specific proof/trigger/capability requirements in its generation schema. Live generation uses one or two items per category to fit the bounded output; the stored `blueprint.v1` contract still supports existing larger reviewed drafts. Prompt provenance advances to `blueprint-agent.v2`; discovery v2 clarifies exact choice values and explicit-fact extraction. Sources establish proposal context, not independent proof of an operation. Mock fixtures remain unchanged. Groq GPT-OSS models use low reasoning effort within the existing token limits.

## Verification and demo

- `pnpm test`: offline checks; does not load `.env.local`.
- `pnpm test:ai:groq`: three live requests using synthetic inputs only, separated by a minute to respect small demo quotas. No automatic retries; payload-free failure diagnostics. This consumes provider quota/credits but reads no tenant data and writes no database records.
- `pnpm build`, then `pnpm test:ai:browser`: one live discovery turn in the configured disposable Supabase project using confirmed synthetic test accounts. Verifies signed persistence, usage/provenance, reload and 1440/768/390 layouts; archives only its synthetic workspace. Report: `playwright-report/live-ai/index.html`; screenshots: `test-results/live-ai/`.

Start an interview and check **AI-assisted discovery**. Describe a fictional business, inspect the follow-up, explicitly confirm proposed facts, review the interview, generate a blueprint and review its twelve categories. In Workflow Studio, paste a fictional SOP to obtain a source-cited draft. Existing human approval and node-review gates still apply. Obtain client approval of Groq data processing before using confidential material.

Rate limits, invalid outputs and outages can still cause explained failed turns/proposals while saved state remains intact. Wait for quota recovery and retry deliberately. Existing application generation limits remain enforced alongside provider quotas. These synthetic checks do not establish production readiness or model correctness. P12 and public beta deployment remain separate checkpoints.

References: [Groq compatibility](https://console.groq.com/docs/openai), [Groq structured outputs](https://console.groq.com/docs/structured-outputs), [SDK models/providers](https://developers.openai.com/api/docs/guides/agents/models). Installed SDK typings and transport implementation were checked.
