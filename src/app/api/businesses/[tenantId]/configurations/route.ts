import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import {
  configurationState,
  instantiateConfiguration,
} from "@/lib/configurations/server";
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () =>
    configurationState(await requireIdentity(), (await c.params).tenantId),
  );
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    return instantiateConfiguration(
      await requireIdentity(true),
      (await c.params).tenantId,
      await readJson(r),
    );
  });
}
