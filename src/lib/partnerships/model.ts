import { z } from "zod";

export const stages = [
  "NEW",
  "RESEARCH_QUEUED",
  "RESEARCHED",
  "QUALIFICATION_REVIEW",
  "QUALIFIED",
  "BRIEF_DRAFT",
  "APPROVAL_PENDING",
  "APPROVED_FOR_OUTREACH",
  "CONTACTED_SIMULATED",
  "FOLLOW_UP_DUE",
  "CLOSED_WON",
  "CLOSED_LOST",
  "ARCHIVED",
  "RESEARCH_FAILED",
] as const;
export type Stage = (typeof stages)[number];
export const transitions: Record<Stage, readonly Stage[]> = {
  NEW: ["RESEARCH_QUEUED", "ARCHIVED"],
  RESEARCH_QUEUED: ["RESEARCHED", "RESEARCH_FAILED"],
  RESEARCH_FAILED: ["RESEARCH_QUEUED", "ARCHIVED"],
  RESEARCHED: ["QUALIFICATION_REVIEW", "ARCHIVED"],
  QUALIFICATION_REVIEW: ["QUALIFIED", "CLOSED_LOST", "ARCHIVED"],
  QUALIFIED: ["BRIEF_DRAFT", "CLOSED_LOST", "ARCHIVED"],
  BRIEF_DRAFT: ["APPROVAL_PENDING", "CLOSED_LOST", "ARCHIVED"],
  APPROVAL_PENDING: ["BRIEF_DRAFT", "APPROVED_FOR_OUTREACH"],
  APPROVED_FOR_OUTREACH: ["BRIEF_DRAFT", "CONTACTED_SIMULATED"],
  CONTACTED_SIMULATED: ["FOLLOW_UP_DUE"],
  FOLLOW_UP_DUE: ["CLOSED_WON", "CLOSED_LOST", "ARCHIVED"],
  CLOSED_WON: ["ARCHIVED"],
  CLOSED_LOST: ["ARCHIVED"],
  ARCHIVED: [],
};
export function normalizeDomain(input: string): string {
  const value = input.trim().toLowerCase();
  const url = new URL(value.includes("://") ? value : "https://" + value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw new Error("Use a public domain without credentials or a port.");
  const host = url.hostname.replace(/^www\./, "").replace(/\.$/, "");
  if (
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
    host.endsWith(".local")
  )
    throw new Error("Use a domain, not an IP address or local host.");
  return host;
}
const text = z.string().trim().min(2).max(2000);
export const targetSchema = z
  .object({
    name: text.max(160),
    domain: z
      .string()
      .max(300)
      .transform((v, c) => {
        try {
          return normalizeDomain(v);
        } catch {
          c.addIssue({ code: "custom", message: "Invalid domain" });
          return z.NEVER;
        }
      }),
    verified: z.literal(true),
    source_url: z
      .url()
      .max(1000)
      .refine((v) => /^https?:\/\//.test(v)),
    source_title: text.max(200),
    note: text,
    contact_name: z.string().trim().max(160).default(""),
    contact_email: z.union([z.literal(""), z.email().max(254)]).default(""),
  })
  .strict();
export type Target = z.infer<typeof targetSchema>;
export const claimSchema = z
  .object({
    statement: text,
    kind: z.enum(["fact", "inference"]),
    source_url: z.url().refine((v) => /^https:\/\//.test(v)),
    source_title: text.max(200),
    retrieved_at: z.iso.datetime(),
    confidence: z.number().min(0).max(1),
    limitations: text,
    mode: z.literal("fixture"),
  })
  .strict();
export const briefSchema = z
  .object({
    schema_version: z.literal("partnership-brief.v1"),
    hypothesis: text,
    fit: text,
    concerns: text,
    next_steps: text,
    evidence_ids: z.array(z.uuid()).min(1).max(30),
    limitations: text,
    model: z.literal("deterministic-fixture.v1"),
    prompt_version: z.literal("partnership.v1"),
  })
  .strict();
export type BriefContent = z.infer<typeof briefSchema>;
const base = { requestId: z.uuid() };
export const mutationSchema = z.discriminatedUnion("operation", [
  z
    .object({
      ...base,
      operation: z.literal("import"),
      targets: z.array(targetSchema).min(1).max(50),
    })
    .strict(),
  z
    .object({
      ...base,
      operation: z.literal("resolve"),
      id: z.uuid(),
      resolution: z.enum(["separate", "existing"]),
      accountId: z.uuid().nullable(),
      note: text,
    })
    .strict(),
  z
    .object({
      ...base,
      operation: z.literal("research"),
      id: z.uuid(),
      revision: z.number().int().positive(),
    })
    .strict(),
  z
    .object({
      ...base,
      operation: z.literal("transition"),
      id: z.uuid(),
      revision: z.number().int().positive(),
      stage: z.enum(stages),
      note: text,
    })
    .strict(),
  z
    .object({
      ...base,
      operation: z.literal("brief"),
      id: z.uuid(),
      revision: z.number().int().positive(),
      content: briefSchema.nullable(),
      body: text.max(8000),
      destination: z.string().trim().min(3).max(254),
      note: text,
    })
    .strict(),
  z
    .object({ ...base, operation: z.literal("task"), id: z.uuid(), note: text })
    .strict(),
  z.object({ ...base, operation: z.literal("template") }).strict(),
  z
    .object({
      ...base,
      operation: z.literal("run"),
      id: z.uuid(),
      workflowId: z.uuid(),
      revision: z.number().int().positive(),
    })
    .strict(),
  z
    .object({
      ...base,
      operation: z.literal("request"),
      id: z.uuid(),
      reviewerId: z.uuid(),
      revision: z.number().int().positive(),
    })
    .strict(),
]);
type Stamp = {
  id: string;
  tenant_id: string;
  created_at: string;
  updated_at: string;
};
export type Account = Stamp & {
  name: string;
  domain: string;
  domain_verified_by: string;
  created_by: string;
};
export type Opportunity = Stamp & {
  account_id: string;
  stage: Stage;
  revision: number;
  owner_id: string;
  run_id: string | null;
  latest_brief_id: string | null;
};
export type Source = Stamp & {
  account_id: string;
  url: string;
  title: string;
  status: string;
  created_by: string;
};
export type Claim = Stamp &
  z.infer<typeof claimSchema> & { opportunity_id: string };
export type Brief = Stamp & {
  opportunity_id: string;
  version: number;
  content: BriefContent;
  body: string;
  destination: string;
  note: string;
  created_by: string;
  action_id: string | null;
};
export type Task = Stamp & {
  opportunity_id: string;
  owner_id: string;
  kind: string;
  reason: string;
  due_at: string;
  status: "open" | "completed";
  completed_at: string | null;
  completion_note: string;
};
export type Event = Stamp & {
  opportunity_id: string | null;
  actor_id: string;
  operation: string;
  from_stage: Stage | null;
  to_stage: Stage | null;
  note: string;
};
export type Duplicate = Stamp & {
  target: Target;
  candidate_id: string;
  status: string;
  resolution_note: string;
};
export type PartnershipState = {
  contacts: {
    id: string;
    account_id: string;
    name: string;
    email: string | null;
    source_url: string;
    created_at: string;
  }[];
  tenantId: string;
  role: string;
  accounts: Account[];
  opportunities: Opportunity[];
  sources: Source[];
  claims: Claim[];
  briefs: Brief[];
  tasks: Task[];
  events: Event[];
  duplicates: Duplicate[];
  members: { user_id: string; role: string }[];
  workflows: { id: string; version: number; name: string }[];
  metrics: {
    as_of: string;
    opportunities: number;
    qualified: number;
    open_tasks: number;
    overdue: number;
    completed_followups: number;
    exceptions: number;
    stage_changes: number;
    approval_average_seconds: number | null;
    approval_count: number;
  };
};

/** Strict bounded RFC-style CSV parser, no spreadsheet execution. */
export function parseTargetsCsv(input: string): Target[] {
  if (input.length > 100000) throw new Error("CSV exceeds 100 KB.");
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += ch;
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (ch === "," || ch === "\n") {
      row.push(field.replace(/\r$/, ""));
      field = "";
      closed = false;
      if (ch === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else {
      if (closed && ch !== "\r") throw new Error("Malformed CSV quoting.");
      field += ch;
    }
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  row.push(field.replace(/\r$/, ""));
  if (row.some(Boolean)) rows.push(row);
  const header = rows.shift();
  if (header?.join(",") !== "name,domain,source_url,source_title,note")
    throw new Error("Use headers: name,domain,source_url,source_title,note");
  return z
    .array(targetSchema)
    .min(1)
    .max(50)
    .parse(
      rows.map((r) => {
        if (r.length !== 5) throw new Error("Each row must have five fields.");
        return {
          ...Object.fromEntries(header.map((k, i) => [k, r[i]])),
          verified: true,
        };
      }),
    );
}
export const demoTarget: Target = {
  name: "Harbor Example Partners",
  domain: "harbor-partners.example",
  verified: true,
  source_url: "https://harbor-partners.example/about",
  source_title: "Synthetic company profile",
  note: "Fictional seed for a simulation. Domain identity attested for this fixture only.",
  contact_name: "",
  contact_email: "",
};
export function fixtureClaims(now: string): z.infer<typeof claimSchema>[] {
  return [
    claimSchema.parse({
      statement:
        "This synthetic company is described as a professional services partner in the controlled fixture.",
      kind: "fact",
      source_url: "https://harbor-partners.example/about",
      source_title: "Controlled fictional partner profile",
      retrieved_at: now,
      confidence: 1,
      limitations:
        "Confidence measures fidelity to the fictional fixture, not truth about a real company. No URL was fetched.",
      mode: "fixture",
    }),
    claimSchema.parse({
      statement:
        "A referral partnership could be worth discussing; commercial fit remains unverified.",
      kind: "inference",
      source_url: "https://harbor-partners.example/about",
      source_title: "Controlled fictional partner profile",
      retrieved_at: now,
      confidence: 0.3,
      limitations:
        "Hypothesis only. Validate capacity, incentives, jurisdiction and commercial terms with a human.",
      mode: "fixture",
    }),
  ];
}
