import { requireIdentity } from "@/lib/auth/authorization";
import { apiResult, requireSameOrigin, readJson } from "@/lib/http/responses";
import {
  readSession,
  persistAnswer,
  transitionSession,
} from "@/lib/data/discovery";
import { z } from "zod";
import { AppError } from "@/lib/domain/errors";
import { answerInputSchema, transitionSchema } from "@/lib/discovery/model";
type Context = { params: Promise<{ tenantId: string; sessionId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () => {
    const p = await c.params;
    return readSession(await requireIdentity(), p.tenantId, p.sessionId);
  });
}
export async function PATCH(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    const p = await c.params;
    const input = z
      .discriminatedUnion("operation", [
        z
          .object({ operation: z.literal("answer"), answer: answerInputSchema })
          .strict(),
        z
          .object({
            operation: z.literal("transition"),
            transition: transitionSchema,
          })
          .strict(),
      ])
      .safeParse(await readJson(r, 16384));
    if (!input.success) throw new AppError("INVALID_INPUT");
    const identity = await requireIdentity(true);
    if (input.data.operation === "answer")
      await persistAnswer(identity, p.tenantId, p.sessionId, input.data.answer);
    else
      await transitionSession(
        identity,
        p.tenantId,
        p.sessionId,
        input.data.transition,
      );
    return readSession(identity, p.tenantId, p.sessionId);
  });
}
