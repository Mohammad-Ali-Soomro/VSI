import { z } from "zod";
import taxonomy from "./taxonomy-v1.json";
export const MODEL_VERSION = "discovery.v1" as const;
const questionSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  kind: z.enum(["text", "choice", "number"]),
  choices: z.array(z.string()),
  branch: z.string().nullable(),
  required: z.boolean(),
  dependencies: z.array(z.string()),
  followUp: z.string(),
  minLength: z.number(),
  maxLength: z.number(),
});
export const taxonomySchema = z.object({
  version: z.literal(MODEL_VERSION),
  domains: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      phase: z.number(),
      sensitivity: z.enum(["internal", "restricted"]),
      evidence: z.array(z.string()),
      readiness: z.string(),
      questions: z.array(questionSchema),
    }),
  ),
});
export const framework = taxonomySchema.parse(taxonomy);
export const questions = framework.domains.flatMap((d) =>
  d.questions.map((q) => ({
    ...q,
    domain: d.id,
    phase: d.phase,
    sensitivity: d.sensitivity,
    evidence: d.evidence,
  })),
);
export const statusSchema = z.enum([
  "draft",
  "active",
  "paused",
  "review",
  "completed",
]);
export type SessionStatus = z.infer<typeof statusSchema>;
export const sourceSchema = z.enum([
  "user",
  "document_reference",
  "mock_fixture",
]);
const referenceSchema = z
  .string()
  .max(300)
  .refine((value) => {
    if (/^file:[0-9a-f-]{36}$/i.test(value)) return true;
    try {
      const u = new URL(value);
      return (
        ["https:", "http:"].includes(u.protocol) && !u.username && !u.password
      );
    } catch {
      return false;
    }
  }, "Use a public http(s) URL without credentials or a file:UUID reference.");
export const answerInputSchema = z
  .object({
    questionId: z.string().max(80),
    raw: z.string().trim().min(1).max(2000),
    value: z.string().trim().max(1000),
    unknown: z.boolean(),
    sourceType: sourceSchema,
    references: z.array(referenceSchema).max(3),
    correction: z.string().trim().max(500),
    expectedVersion: z.number().int().positive(),
  })
  .strict()
  .superRefine((a, ctx) => {
    const q = questions.find((q) => q.id === a.questionId);
    if (!q) {
      ctx.addIssue({ code: "custom", message: "Unknown question" });
      return;
    }
    if (a.unknown) {
      if (a.value !== "")
        ctx.addIssue({
          code: "custom",
          message: "Unknown answers cannot contain a normalized value",
        });
      return;
    }
    if (a.value.length < q.minLength || a.value.length > q.maxLength)
      ctx.addIssue({
        code: "custom",
        message: "Provide the requested detail or mark unknown",
      });
    if (q.kind === "choice" && !q.choices.includes(a.value))
      ctx.addIssue({ code: "custom", message: "Choose a supported value" });
    if (
      q.kind === "number" &&
      (!/^\d+(\.\d+)?$/.test(a.value) || Number(a.value) > 100000)
    )
      ctx.addIssue({
        code: "custom",
        message: "Enter a nonnegative number up to 100000",
      });
  });
export type AnswerInput = z.infer<typeof answerInputSchema>;
export type Answer = {
  question_id: string;
  value: string;
  is_unknown: boolean;
  needs_revalidation: boolean;
  revision: number;
  source_type: z.infer<typeof sourceSchema>;
  answered_by: string;
  created_at: string;
  updated_at: string;
  references: string[];
  raw_message_id: string;
  correction: string;
  tenant_id: string;
  session_id: string;
  id: string;
  schema_version: string;
};
export type Session = {
  id: string;
  tenant_id: string;
  schema_version: string;
  status: SessionStatus;
  owner_id: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  version: number;
  missing_required: string[];
  contradictions: string[];
  review_note: string;
};
export type Message = {
  id: string;
  tenant_id: string;
  session_id: string;
  question_id: string;
  content: string;
  answered_by: string;
  source_type: string;
  created_at: string;
  updated_at: string;
  schema_version: string;
  revision: number;
};
export type Revision = Answer & { supersedes_revision: number | null };
export function applicableAnswers(answers: Answer[]) {
  const sector = answers.find(
    (a) => a.question_id === "identity.business_type" && !a.is_unknown,
  )?.value;
  return questions.filter((q) => !q.branch || q.branch === sector);
}
export function assessCoverage(
  answers: Answer[],
  version: string = MODEL_VERSION,
) {
  if (version !== MODEL_VERSION)
    throw new Error(
      "Unsupported discovery schema: read history with a compatible deployment",
    );
  const applicable = applicableAnswers(answers);
  const known = (id: string) =>
    answers.find(
      (a) => a.question_id === id && !a.is_unknown && !a.needs_revalidation,
    );
  const missing = applicable
    .filter((q) => q.required && !known(q.id))
    .map((q) => q.id);
  const contradictions: string[] = [];
  const sla = known("fulfillment.sla_hours"),
    capacity = known("capacity.response_hours");
  if (sla && capacity && Number(capacity.value) > Number(sla.value))
    contradictions.push("capacity_exceeds_promised_response");
  if (
    known("authority.external_sends")?.value === "forbidden" &&
    known("involvement.send")?.value === "Governed Execution"
  )
    contradictions.push("send_preference_conflicts_with_authority");
  return {
    schemaVersion: version,
    missingRequired: missing,
    contradictions,
    ready: missing.length === 0 && contradictions.length === 0,
    domains: framework.domains.map((d) => {
      const required = applicable.filter(
        (q) => q.domain === d.id && q.required,
      );
      return {
        id: d.id,
        label: d.label,
        answered: required.filter((q) => known(q.id)).length,
        required: required.length,
        missing: required.filter((q) => !known(q.id)).map((q) => q.id),
      };
    }),
  };
}
export function dependentQuestions(questionId: string) {
  const affected = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const q of questions) {
      if (
        q.id !== questionId &&
        !affected.has(q.id) &&
        (q.dependencies.some((d) => d === questionId || affected.has(d)) ||
          (questionId === "identity.business_type" && q.branch))
      ) {
        affected.add(q.id);
        changed = true;
      }
    }
  }
  return [...affected];
}
export function scheduleQuestion(answers: Answer[]) {
  const applicable = applicableAnswers(answers);
  const has = (id: string) => answers.some((a) => a.question_id === id);
  const pending = applicable.filter(
    (q) =>
      q.required &&
      !answers.some(
        (a) => a.question_id === q.id && !a.is_unknown && !a.needs_revalidation,
      ),
  );
  pending.sort(
    (a, b) =>
      a.phase - b.phase ||
      Number(Boolean(b.branch)) - Number(Boolean(a.branch)),
  );
  const unseen = pending.find((q) => !has(q.id) && q.dependencies.every(has));
  const stale = pending.find((q) =>
    answers.some((a) => a.question_id === q.id && a.needs_revalidation),
  );
  const unresolved = pending.find((q) => q.dependencies.every(has));
  const question = unseen ?? stale ?? unresolved ?? pending[0];
  return question
    ? {
        ...question,
        reason: !has(question.id)
          ? question.branch
            ? "Business-specific follow-up"
            : "Missing required facet"
          : stale?.id === question.id
            ? "Revalidate after a correction"
            : "Unknown: identify evidence or choose review with gaps",
      }
    : null;
}
export function classifyAutonomy(action: string, desire: string) {
  let mode: "Observe" | "Assist" | "Governed Execution" = "Observe";
  const text = desire.toLowerCase();
  const bypass =
    /without|no approval|no review|skip|bypass|don't|do not|never/.test(text);
  if (!bypass && /approve|approval|review before|governed/.test(text))
    mode = "Governed Execution";
  else if (!bypass && /draft|suggest|assist|recommend/.test(text))
    mode = "Assist";
  return {
    action,
    desire,
    mode,
    needsReview:
      bypass || /%|percent|autonom|automatic/.test(text) || mode === "Observe",
    externalExecutionAllowed: false as const,
    policy: "prototype.external-effects-disabled" as const,
  };
}
export const transitionSchema = z
  .object({
    status: statusSchema,
    expectedVersion: z.number().int().positive(),
    reviewNote: z.string().trim().max(1000),
  })
  .strict();
export function canTransition(from: SessionStatus, to: SessionStatus) {
  return (
    {
      draft: ["active", "review"],
      active: ["paused", "review", "completed"],
      paused: ["active", "review"],
      review: ["active", "completed"],
      completed: ["active"],
    } as Record<SessionStatus, SessionStatus[]>
  )[from].includes(to);
}
