import { z } from "zod";

export const roleSchema = z.enum([
  "owner",
  "admin",
  "operator",
  "approver",
  "viewer",
]);
export type Role = z.infer<typeof roleSchema>;
export type Permission =
  | "business:read"
  | "business:rename"
  | "business:archive"
  | "action:approve"
  | "action:execute";

export function can(role: Role, permission: Permission): boolean {
  switch (permission) {
    case "business:read":
      return true;
    case "business:rename":
      return role === "owner" || role === "admin";
    case "business:archive":
      return role === "owner";
    // No operational approval/execute subsystem exists in P02, for any role.
    case "action:approve":
    case "action:execute":
      return false;
    default:
      return false;
  }
}

export const tenantIdSchema = z.uuid();
export const businessNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .refine(
    (value) => !/[\u0000-\u001f\u007f]/.test(value),
    "Use a name without control characters",
  );
export const createBusinessSchema = z
  .object({ name: businessNameSchema })
  .strict();
export const updateBusinessSchema = z
  .object({
    name: businessNameSchema,
    version: z.number().int().positive(),
  })
  .strict();
export const credentialsSchema = z.object({
  email: z.email().trim().max(254),
  password: z.string().min(12).max(128),
});

// An allowlist also excludes protocol-relative URLs, encoded slashes, fragments,
// backslashes, redirect chains and arbitrary same-origin routes.
export function safeReturnPath(input: unknown): string {
  if (typeof input !== "string") return "/app";
  if (
    input === "/businesses" ||
    input === "/app" ||
    input === "/app/businesses/new"
  )
    return input;
  const dossier =
    /^\/app\/businesses\/([0-9a-f-]+)\/partnerships\/([0-9a-f-]+)$/i.exec(
      input,
    );
  if (
    dossier &&
    tenantIdSchema.safeParse(dossier[1]).success &&
    tenantIdSchema.safeParse(dossier[2]).success
  )
    return input;
  const interview =
    /^\/app\/businesses\/([0-9a-f-]+)\/discover\/([0-9a-f-]+)$/i.exec(input);
  if (
    interview &&
    tenantIdSchema.safeParse(interview[1]).success &&
    tenantIdSchema.safeParse(interview[2]).success
  )
    return input;
  const run =
    /^\/app\/businesses\/([0-9a-f-]+)\/operations\?run=([0-9a-f-]+)$/i.exec(
      input,
    );
  if (
    run &&
    tenantIdSchema.safeParse(run[1]).success &&
    tenantIdSchema.safeParse(run[2]).success
  )
    return input;
  const workspace =
    /^\/app\/businesses\/([0-9a-f-]+)(?:\/(discover|blueprint|workflows|operations|approvals|partnerships|configurations|activity|settings))?$/i.exec(
      input,
    );
  if (workspace && tenantIdSchema.safeParse(workspace[1]).success) return input;
  const match = /^\/businesses\/([0-9a-f-]+)$/i.exec(input);
  return match && tenantIdSchema.safeParse(match[1]).success ? input : "/app";
}
