import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import { mutateWorkflow, workflowState } from "@/lib/data/workflows";
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () =>
    workflowState(await requireIdentity(), (await c.params).tenantId),
  );
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    return mutateWorkflow(
      await requireIdentity(true),
      (await c.params).tenantId,
      await readJson(r, 320000),
    );
  });
}
