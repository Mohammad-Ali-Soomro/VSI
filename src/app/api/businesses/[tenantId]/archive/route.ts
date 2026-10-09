import { requireIdentity } from "@/lib/auth/authorization";
import { archiveBusiness } from "@/lib/data/businesses";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";

export async function POST(
  request: Request,
  context: { params: Promise<{ tenantId: string }> },
) {
  return apiResult(async () => {
    requireSameOrigin(request);
    const identity = await requireIdentity(true);
    return archiveBusiness(
      identity,
      (await context.params).tenantId,
      await readJson(request),
    );
  });
}
