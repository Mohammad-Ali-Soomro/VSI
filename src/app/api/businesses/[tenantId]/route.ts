import { requireIdentity, requireTenant } from "@/lib/auth/authorization";
import { renameBusiness } from "@/lib/data/businesses";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";

type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_request: Request, context: Context) {
  return apiResult(async () => {
    const identity = await requireIdentity(true);
    const { tenant } = await requireTenant(
      identity,
      (await context.params).tenantId,
    );
    return tenant;
  });
}
export async function PATCH(request: Request, context: Context) {
  return apiResult(async () => {
    requireSameOrigin(request);
    const identity = await requireIdentity(true);
    return renameBusiness(
      identity,
      (await context.params).tenantId,
      await readJson(request),
    );
  });
}
