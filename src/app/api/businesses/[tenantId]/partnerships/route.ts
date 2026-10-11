import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import { mutatePartnership, partnershipState } from "@/lib/partnerships/server";
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () =>
    partnershipState(await requireIdentity(), (await c.params).tenantId),
  );
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    return mutatePartnership(
      await requireIdentity(true),
      (await c.params).tenantId,
      await readJson(r, 150000),
    );
  });
}
