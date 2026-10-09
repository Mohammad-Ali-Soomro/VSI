import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import {
  can,
  roleSchema,
  safeReturnPath,
  tenantIdSchema,
  type Permission,
} from "@/lib/domain/access";
import { AppError } from "@/lib/domain/errors";

export async function requireIdentity(writable = false) {
  const client = await createSupabaseServer(writable);
  // getUser consults Auth rather than trusting the cookie's user payload.
  const { data, error } = await client.auth.getUser().catch(() => {
    throw new AppError("UNAVAILABLE");
  });
  if (error && error.status && error.status >= 500)
    throw new AppError("UNAVAILABLE");
  if (error || !data.user || data.user.is_anonymous)
    throw new AppError("UNAUTHENTICATED");
  return { client, user: data.user };
}
export type Identity = Awaited<ReturnType<typeof requireIdentity>>;

export async function requirePageIdentity(path = "/businesses") {
  try {
    return await requireIdentity();
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === "UNAUTHENTICATED" || error.code === "UNAVAILABLE")
    ) {
      redirect(`/sign-in?next=${encodeURIComponent(safeReturnPath(path))}`);
    }
    throw error;
  }
}

export async function requireTenant(
  identity: Identity,
  candidate: unknown,
  permission: Permission = "business:read",
) {
  const parsed = tenantIdSchema.safeParse(candidate);
  if (!parsed.success) throw new AppError("NOT_FOUND");
  const { data: membership, error } = await identity.client
    .from("memberships")
    .select("*")
    .eq("tenant_id", parsed.data)
    .eq("user_id", identity.user.id)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new AppError("UNAVAILABLE");
  if (!membership) throw new AppError("NOT_FOUND");
  const role = roleSchema.safeParse(membership.role);
  if (!role.success || !can(role.data, permission))
    throw new AppError("FORBIDDEN");
  // Only the membership-derived tenant ID is used for the subsequent data query.
  const { data: tenant, error: tenantError } = await identity.client
    .from("tenants")
    .select("*")
    .eq("id", membership.tenant_id)
    .maybeSingle();
  if (tenantError) throw new AppError("UNAVAILABLE");
  if (!tenant) throw new AppError("NOT_FOUND");
  if (permission !== "business:read" && tenant.status !== "active")
    throw new AppError("FORBIDDEN");
  return { tenant, membership, role: role.data };
}
