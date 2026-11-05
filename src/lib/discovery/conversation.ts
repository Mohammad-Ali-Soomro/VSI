import { z } from "zod";
import {
  applicableAnswers,
  answerInputSchema,
  scheduleQuestion,
  type Answer,
} from "./model";
export const INSTRUCTIONS_VERSION = "discovery-agent.v2";
const text = z.string().max(1800);
export const agentOutputSchema = z
  .object({
    schema_version: z.literal("conversation.v1"),
    assistant_reply: text.min(1),
    next_question_id: z.string().max(80).nullable(),
    custom_follow_up: z
      .object({
        question_id: z.string().max(80),
        prompt: z.string().max(500),
        purpose: z.enum(["clarify", "example", "exception", "evidence"]),
      })
      .strict()
      .nullable(),
    new_facts: z
      .array(
        z
          .object({
            question_id: z.string().max(80),
            value: z.string().max(1000),
            quote: z.string().min(1).max(1000),
            kind: z.enum(["explicit", "inference", "assumption"]),
          })
          .strict(),
      )
      .max(8),
    contradictions: z.array(z.string().max(500)).max(8),
    unknowns: z.array(z.string().max(500)).max(12),
    sensitivity_flags: z
      .array(
        z.enum([
          "credentials",
          "personal_data",
          "regulated",
          "manual_assessment",
        ]),
      )
      .max(4),
    coverage_delta: z.array(z.string().max(80)).max(8),
    explanation_for_user: z.string().max(800),
    recommended_review_state: z.enum([
      "continue",
      "insufficient_information",
      "needs_review",
    ]),
  })
  .strict();
export type AgentOutput = z.infer<typeof agentOutputSchema>;
export const turnInputSchema = z
  .object({ requestId: z.uuid(), message: z.string().trim().min(1).max(2000) })
  .strict();
export type Turn = {
  id: string;
  tenant_id: string;
  session_id: string;
  actor_id: string;
  request_id: string;
  message: string;
  status: "pending" | "succeeded" | "failed";
  attempt: number;
  output: unknown;
  error_code: string | null;
  model: string;
  instructions_version: string;
  input_tokens: number | null;
  output_tokens: number | null;
  estimated_cost_usd: number | null;
  created_at: string;
  updated_at: string;
};
export function eligibleQuestions(answers: Answer[]) {
  return applicableAnswers(answers).filter((q) =>
    q.dependencies.every((d) => answers.some((a) => a.question_id === d)),
  );
}
export function sanitizeProposal(
  value: unknown,
  message: string,
  answers: Answer[],
): AgentOutput {
  const out = agentOutputSchema.parse(value);
  const allowed = eligibleQuestions(answers);
  const seen = new Set<string>();
  out.new_facts = out.new_facts.filter((f) => {
    if (
      seen.has(f.question_id) ||
      !allowed.some((q) => q.id === f.question_id) ||
      !message.includes(f.quote)
    )
      return false;
    seen.add(f.question_id);
    return answerInputSchema.safeParse({
      questionId: f.question_id,
      raw: message,
      value: f.value,
      unknown: false,
      sourceType: "user",
      references: [],
      correction: "",
      expectedVersion: 1,
    }).success;
  });
  for (const f of out.new_facts) {
    const prior = answers.find(
      (a) => a.question_id === f.question_id && !a.is_unknown,
    );
    if (prior && prior.value !== f.value)
      out.contradictions.push(
        `Confirm which is accurate for ${f.question_id}; the saved answer has not changed.`,
      );
  }
  // Models cannot award coverage, choose an ineligible branch or complete a session.
  out.coverage_delta = [];
  if (!allowed.some((q) => q.id === out.next_question_id))
    out.next_question_id = scheduleQuestion(answers)?.id ?? null;
  if (
    out.custom_follow_up &&
    !allowed.some((q) => q.id === out.custom_follow_up?.question_id)
  )
    out.custom_follow_up = null;
  if (
    /patient|healthcare|medical|dentist|banking|investment|regulated/i.test(
      message,
    )
  ) {
    out.sensitivity_flags = [
      ...new Set([...out.sensitivity_flags, "regulated", "manual_assessment"]),
    ] as AgentOutput["sensitivity_flags"];
    out.recommended_review_state = "needs_review";
    out.explanation_for_user =
      "Manual assessment is required before any future activation. Describe data categories only, never patient or customer records.";
  }
  if (out.contradictions.length) out.recommended_review_state = "needs_review";
  out.contradictions = [...new Set(out.contradictions)].slice(0, 8);
  if (new TextEncoder().encode(JSON.stringify(out)).length > 22000)
    throw new Error("INVALID_OUTPUT");
  return out;
}
export function containsCredential(message: string) {
  return /\bsk-[A-Za-z0-9_-]{12,}|\bgsk_[A-Za-z0-9_-]{12,}|\bsb_secret_[A-Za-z0-9_-]+|-----BEGIN .*PRIVATE KEY|(?:password|api[_ -]?key|secret)\s*[:=]\s*\S+/i.test(
    message,
  );
}
export function mockOutput(message: string, answers: Answer[]): AgentOutput {
  const next = scheduleQuestion(answers);
  const sector = /wholesal|real estate/i.test(message)
    ? "real_estate"
    : /agency/i.test(message)
      ? "agency"
      : null;
  const facts: AgentOutput["new_facts"] = sector
    ? [
        {
          question_id: "identity.business_type",
          value: sector,
          quote: message,
          kind: "explicit",
        },
      ]
    : [];
  if (
    !facts.length &&
    next?.kind === "text" &&
    message.length >= next.minLength &&
    !/don't know|not sure|skip/i.test(message)
  )
    facts.push({
      question_id: next.id,
      value: message.slice(0, 1000),
      quote: message.slice(0, 1000),
      kind: "explicit",
    });
  return sanitizeProposal(
    {
      schema_version: "conversation.v1",
      assistant_reply: facts.length
        ? "I have captured a proposed fact below. Please confirm or refine it before we build on it."
        : "We can keep that uncertain. A concrete example will help us understand the work without guessing.",
      next_question_id: next?.id ?? null,
      custom_follow_up: null,
      new_facts: facts,
      contradictions: [],
      unknowns: /not sure|don't know/i.test(message)
        ? [next?.id ?? "Operating constraints remain unknown"]
        : [],
      sensitivity_flags: [],
      coverage_delta: [],
      explanation_for_user:
        "Scripted mock response. Confirmed facts alone update coverage.",
      recommended_review_state: "continue",
    },
    message,
    answers,
  );
}
