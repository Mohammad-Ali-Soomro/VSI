import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { agentOutputSchema, type Turn } from "./conversation";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
export function signTurn(
  turn: Pick<
    Turn,
    | "id"
    | "message"
    | "model"
    | "output"
    | "error_code"
    | "instructions_version"
    | "input_tokens"
    | "output_tokens"
    | "estimated_cost_usd"
  >,
  secret: string,
) {
  return createHmac("sha256", secret)
    .update(
      JSON.stringify(
        canonical({
          ...turn,
          estimated_cost_usd:
            turn.estimated_cost_usd === null
              ? null
              : Number(turn.estimated_cost_usd),
        }),
      ),
    )
    .digest("hex");
}
export function verifiedTurn(
  turn: Turn & { signature?: string | null },
  secret?: string,
): Turn {
  const {
    id,
    message,
    model,
    output,
    error_code,
    instructions_version,
    input_tokens,
    output_tokens,
    estimated_cost_usd,
  } = turn;
  const payload = {
    id,
    message,
    model,
    output,
    error_code,
    instructions_version,
    input_tokens,
    output_tokens,
    estimated_cost_usd,
  };
  const signature = turn.signature;
  const valid =
    (turn.status !== "succeeded" ||
      agentOutputSchema.safeParse(output).success) &&
    secret &&
    signature &&
    /^[a-f0-9]{64}$/.test(signature) &&
    timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(signTurn(payload, secret), "hex"),
    );
  // Never pass leases, signatures or unattested output/usage to the UI/model context.
  const safe: Turn = {
    ...payload,
    tenant_id: turn.tenant_id,
    session_id: turn.session_id,
    actor_id: turn.actor_id,
    request_id: turn.request_id,
    status: turn.status,
    attempt: turn.attempt,
    created_at: turn.created_at,
    updated_at: turn.updated_at,
  };
  return turn.status === "pending"
    ? { ...safe, output: null }
    : valid
      ? safe
      : {
          ...safe,
          status: "failed",
          output: null,
          error_code: "INVALID_OUTPUT",
          input_tokens: null,
          output_tokens: null,
          estimated_cost_usd: null,
        };
}
