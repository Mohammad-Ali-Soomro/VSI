import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, requireSameOrigin, readJson } from "@/lib/http/responses";
import { blueprintState, mutateBlueprint } from "@/lib/data/blueprints";
export const maxDuration = 90;
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () =>
    blueprintState(await requireIdentity(), (await c.params).tenantId),
  );
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    return mutateBlueprint(
      await requireIdentity(true),
      (await c.params).tenantId,
      await readJson(r, 24000),
    );
  });
}
