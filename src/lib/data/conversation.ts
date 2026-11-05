import "server-only";
import { discoveryAccess, readSession } from "./discovery";
import type { Identity } from "@/lib/auth/authorization";
import { AppError } from "@/lib/domain/errors";
import {
  agentOutputSchema,
  containsCredential,
  INSTRUCTIONS_VERSION,
  turnInputSchema,
} from "@/lib/discovery/conversation";
import { agentConfig, conversationMode } from "@/lib/discovery/agent-config";
import { runDiscovery } from "@/lib/discovery/agent";
import { signTurn, verifiedTurn } from "@/lib/discovery/provenance";
import { requireModel } from "@/lib/ai/provider";
export async function conversationState(
  identity: Identity,
  tenant: string,
  session: string,
) {
  const interview = await readSession(identity, tenant, session);
  const result = await identity.client
    .from("discovery_turns")
    .select("*")
    .eq("tenant_id", interview.session.tenant_id)
    .eq("session_id", interview.session.id)
    .order("created_at", { ascending: true })
    .limit(100);
  if (result.error) throw new AppError("UNAVAILABLE");
  return {
    ...interview,
    turns: (result.data ?? []).map((t) =>
      verifiedTurn(t, agentConfig().DISCOVERY_SIGNING_SECRET),
    ),
    mode: conversationMode(),
  };
}
export async function submitTurn(
  identity: Identity,
  tenant: string,
  session: string,
  input: unknown,
) {
  const proof = await discoveryAccess(identity, tenant, true);
  const parsed = turnInputSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  if (containsCredential(parsed.data.message))
    throw new AppError("SENSITIVE_INPUT");
  const state = await conversationState(identity, proof.tenant.id, session);
  if (state.mode === "unconfigured") throw new AppError("AI_SETUP");
  const c = agentConfig();
  const model =
    state.mode === "mock"
      ? "mock-script.v1"
      : requireModel("DISCOVERY").provenance;
  const claim = await identity.client.rpc("claim_discovery_turn", {
    p_tenant: proof.tenant.id,
    p_session: state.session.id,
    p_request: parsed.data.requestId,
    p_message: parsed.data.message,
    p_model: model,
    p_instructions: INSTRUCTIONS_VERSION,
    p_max_turns: c.DISCOVERY_MAX_TURNS,
  });
  if (claim.error || !claim.data)
    throw new AppError(
      claim.error?.code === "54000"
        ? "RATE_LIMIT"
        : claim.error?.code === "40001"
          ? "CONFLICT"
          : claim.error?.code === "22023"
            ? "INVALID_INPUT"
            : "FORBIDDEN",
    );
  if (!claim.data.claimed)
    return conversationState(identity, proof.tenant.id, session);
  let output: unknown = null,
    error: string | null = null,
    inputTokens: number | null = null,
    outputTokens: number | null = null,
    cost: number | null = null;
  try {
    const result = await runDiscovery({
      attempt:
        (state.turns.find((t) => t.request_id === parsed.data.requestId)
          ?.attempt ?? 0) + 1,
      business: proof.tenant.name,
      message: parsed.data.message,
      answers: state.answers,
      history: state.turns
        .filter((t) => t.status === "succeeded")
        .map((t) => ({
          message: t.message,
          reply:
            agentOutputSchema.safeParse(t.output).data?.assistant_reply ?? "",
        })),
    });
    output = result.output;
    inputTokens = result.inputTokens;
    outputTokens = result.outputTokens;
    cost = result.cost;
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    const msg = e instanceof Error ? e.message : "";
    error =
      msg === "BUDGET_LIMIT"
        ? "BUDGET_LIMIT"
        : msg === "SETUP_REQUIRED"
          ? "SETUP_REQUIRED"
          : /timeout|abort/i.test(name + msg)
            ? "TIMEOUT"
            : name === "ZodError" || msg === "INVALID_OUTPUT"
              ? "INVALID_OUTPUT"
              : "PROVIDER_ERROR";
    // Deliberately never log provider errors, transcripts, credentials or output.
  }
  const finish = await identity.client.rpc("finish_discovery_turn", {
    p_tenant: proof.tenant.id,
    p_id: claim.data.id,
    p_lease: claim.data.lease!,
    p_output: output,
    p_error: error,
    p_input: inputTokens,
    p_output_tokens: outputTokens,
    p_cost: cost,
    p_signature: signTurn(
      {
        id: claim.data.id,
        message: parsed.data.message,
        model,
        output,
        error_code: error,
        instructions_version: INSTRUCTIONS_VERSION,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        estimated_cost_usd: cost,
      },
      c.DISCOVERY_SIGNING_SECRET!,
    ),
  });
  if (finish.error) throw new AppError("CONFLICT");
  return conversationState(identity, proof.tenant.id, session);
}
