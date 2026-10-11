import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import { executionState, mutateExecution } from "@/lib/data/execution";
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(r: Request, c: Context) {
  return apiResult(async () =>
    executionState(
      await requireIdentity(),
      (await c.params).tenantId,
      new URL(r.url).searchParams.get("run") ?? undefined,
    ),
  );
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    return mutateExecution(
      await requireIdentity(true),
      (await c.params).tenantId,
      await readJson(r, 20000),
    );
  });
}
