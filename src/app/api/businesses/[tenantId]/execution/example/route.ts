import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import { prepareExecutionExample } from "@/lib/data/execution";
export async function POST(
  r: Request,
  c: { params: Promise<{ tenantId: string }> },
) {
  return apiResult(async () => {
    requireSameOrigin(r);
    return prepareExecutionExample(
      await requireIdentity(true),
      (await c.params).tenantId,
      await readJson(r),
    );
  });
}
