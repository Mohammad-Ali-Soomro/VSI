import { requireIdentity } from "@/lib/auth/authorization";
import { conversationState, submitTurn } from "@/lib/data/conversation";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
export const maxDuration = 90;
type Context = { params: Promise<{ tenantId: string; sessionId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () => {
    const p = await c.params;
    return conversationState(await requireIdentity(), p.tenantId, p.sessionId);
  });
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    const p = await c.params;
    return submitTurn(
      await requireIdentity(true),
      p.tenantId,
      p.sessionId,
      await readJson(r, 16384),
    );
  });
}
