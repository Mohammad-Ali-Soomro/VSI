import "server-only";
import { z } from "zod";
import { requireTenant, type Identity } from "@/lib/auth/authorization";
import { AppError } from "@/lib/domain/errors";
import {
  answerInputSchema,
  transitionSchema,
  assessCoverage,
  scheduleQuestion,
  MODEL_VERSION,
} from "@/lib/discovery/model";
export async function discoveryAccess(
  identity: Identity,
  tenantId: unknown,
  write = false,
) {
  const proof = await requireTenant(identity, tenantId);
  if (
    write &&
    (!["owner", "admin", "operator"].includes(proof.role) ||
      proof.tenant.status !== "active")
  )
    throw new AppError("FORBIDDEN");
  return proof;
}
export async function listSessions(identity: Identity, tenantId: unknown) {
  const { tenant } = await discoveryAccess(identity, tenantId);
  const { data, error } = await identity.client
    .from("discovery_sessions")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new AppError("UNAVAILABLE");
  return data ?? [];
}
export async function readSession(
  identity: Identity,
  tenantId: unknown,
  sessionId: unknown,
) {
  const { tenant } = await discoveryAccess(identity, tenantId);
  const id = z.uuid().safeParse(sessionId);
  if (!id.success) throw new AppError("NOT_FOUND");
  const { data: session, error } = await identity.client
    .from("discovery_sessions")
    .select("*")
    .eq("tenant_id", tenant.id)
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw new AppError("UNAVAILABLE");
  if (!session) throw new AppError("NOT_FOUND");
  const { data: answers, error: ae } = await identity.client
    .from("discovery_answers")
    .select("*")
    .eq("tenant_id", tenant.id)
    .eq("session_id", session.id)
    .order("question_id");
  if (ae) throw new AppError("UNAVAILABLE");
  return {
    session,
    answers: answers ?? [],
    coverage: assessCoverage(answers ?? [], session.schema_version),
    next: scheduleQuestion(answers ?? []),
  };
}
function rpcError(error: { code?: string } | null) {
  if (!error) return;
  if (error.code === "40001") throw new AppError("CONFLICT");
  if (error.code === "42501") throw new AppError("FORBIDDEN");
  if (error.code === "22023") throw new AppError("INVALID_INPUT");
  throw new AppError("UNAVAILABLE");
}
export async function createSession(identity: Identity, tenantId: unknown) {
  const { tenant } = await discoveryAccess(identity, tenantId, true);
  const { data, error } = await identity.client.rpc(
    "create_discovery_session",
    { p_tenant_id: tenant.id },
  );
  rpcError(error);
  if (!data) throw new AppError("UNAVAILABLE");
  return data;
}
export async function persistAnswer(
  identity: Identity,
  tenantId: unknown,
  sessionId: unknown,
  input: unknown,
) {
  const parsed = answerInputSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const proof = await discoveryAccess(identity, tenantId, true);
  const { session, answers } = await readSession(
    identity,
    proof.tenant.id,
    sessionId,
  );
  if (session.schema_version !== MODEL_VERSION) throw new AppError("CONFLICT");
  const a = parsed.data;
  if (a.sourceType === "mock_fixture" && process.env.MOCK_AI !== "true")
    throw new AppError("FORBIDDEN");
  if (
    answers.some((x) => x.question_id === a.questionId) &&
    a.correction.length < 5
  )
    throw new AppError("INVALID_INPUT");
  const { data, error } = await identity.client.rpc("write_discovery_answer", {
    p_tenant_id: session.tenant_id,
    p_session_id: session.id,
    p_question_id: a.questionId,
    p_raw: a.raw,
    p_value: a.value,
    p_unknown: a.unknown,
    p_source_type: a.sourceType,
    p_references: a.references,
    p_correction: a.correction,
    p_expected_version: a.expectedVersion,
  });
  rpcError(error);
  return data;
}
export async function transitionSession(
  identity: Identity,
  tenantId: unknown,
  sessionId: unknown,
  input: unknown,
) {
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const { tenant } = await discoveryAccess(identity, tenantId, true);
  const { session } = await readSession(identity, tenant.id, sessionId);
  const { error } = await identity.client.rpc("transition_discovery_session", {
    p_tenant_id: session.tenant_id,
    p_session_id: session.id,
    p_status: parsed.data.status,
    p_expected_version: parsed.data.expectedVersion,
    p_review_note: parsed.data.reviewNote,
  });
  rpcError(error);
}
export async function sessionHistory(
  identity: Identity,
  tenantId: unknown,
  sessionId: unknown,
) {
  const { session } = await readSession(identity, tenantId, sessionId);
  const messages = await identity.client
    .from("discovery_messages")
    .select("*")
    .eq("tenant_id", session.tenant_id)
    .eq("session_id", session.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const revisions = await identity.client
    .from("discovery_answer_revisions")
    .select("*")
    .eq("tenant_id", session.tenant_id)
    .eq("session_id", session.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (messages.error || revisions.error) throw new AppError("UNAVAILABLE");
  return { messages: messages.data ?? [], revisions: revisions.data ?? [] };
}
