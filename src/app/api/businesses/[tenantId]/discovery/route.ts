import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, requireSameOrigin, readJson } from "@/lib/http/responses";
import { listSessions, createSession } from "@/lib/data/discovery";
import { z } from "zod";
import { AppError } from "@/lib/domain/errors";
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () =>
    listSessions(await requireIdentity(), (await c.params).tenantId),
  );
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    if (
      !z
        .object({})
        .strict()
        .safeParse(await readJson(r)).success
    )
      throw new AppError("INVALID_INPUT");
    return {
      id: await createSession(
        await requireIdentity(true),
        (await c.params).tenantId,
      ),
    };
  }, 201);
}
