import "server-only";
import { z } from "zod";
import { requireTenant, type Identity } from "@/lib/auth/authorization";
import {
  createBusinessSchema,
  updateBusinessSchema,
} from "@/lib/domain/access";
import { AppError } from "@/lib/domain/errors";

export async function listBusinesses({ client, user }: Identity) {
  const { data: memberships, error } = await client
    .from("memberships")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "active");
  if (error) throw new AppError("UNAVAILABLE");
  if (!memberships?.length) return [];
  const { data: tenants, error: tenantError } = await client
    .from("tenants")
    .select("*")
    .in(
      "id",
      memberships.map((membership) => membership.tenant_id),
    )
    .order("created_at", { ascending: false });
  if (tenantError) throw new AppError("UNAVAILABLE");
  return (tenants ?? []).map((tenant) => ({
    ...tenant,
    role: memberships.find((membership) => membership.tenant_id === tenant.id)!
      .role,
  }));
}

export async function createBusiness(identity: Identity, input: unknown) {
  const parsed = createBusinessSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const { data, error } = await identity.client.rpc("create_tenant", {
    p_name: parsed.data.name,
  });
  if (error || !data) throw new AppError("UNAVAILABLE");
  return data;
}

export async function renameBusiness(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const parsed = updateBusinessSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const { tenant } = await requireTenant(
    identity,
    candidate,
    "business:rename",
  );
  const { data, error } = await identity.client
    .from("tenants")
    .update({ name: parsed.data.name })
    .eq("id", tenant.id)
    .eq("version", parsed.data.version)
    .select("id")
    .maybeSingle();
  if (error) throw new AppError("FORBIDDEN");
  if (!data) throw new AppError("CONFLICT");
  return data;
}

export async function archiveBusiness(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const parsed = z
    .object({
      version: z.number().int().positive(),
      confirmation: z.literal("ARCHIVE"),
    })
    .strict()
    .safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const { tenant } = await requireTenant(
    identity,
    candidate,
    "business:archive",
  );
  const { data, error } = await identity.client
    .from("tenants")
    .update({ status: "archived" })
    .eq("id", tenant.id)
    .eq("version", parsed.data.version)
    .select("id")
    .maybeSingle();
  if (error) throw new AppError("FORBIDDEN");
  if (!data) throw new AppError("CONFLICT");
  return data;
}

export async function listAudit(identity: Identity, candidate: unknown) {
  const { tenant } = await requireTenant(identity, candidate);
  const { data, error } = await identity.client
    .from("audit_events")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("occurred_at", { ascending: false })
    .limit(20);
  if (error) throw new AppError("UNAVAILABLE");
  return data ?? [];
}
