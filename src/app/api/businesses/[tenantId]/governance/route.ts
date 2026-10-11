import { requireIdentity, type Identity } from "@/lib/auth/authorization";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import {
  governanceState,
  mutateGovernance,
  recordDenial,
} from "@/lib/governance/server";
import { AppError } from "@/lib/domain/errors";
type Context = { params: Promise<{ tenantId: string }> };
export async function GET(_r: Request, c: Context) {
  return apiResult(async () => {
    let identity: Identity;
    try {
      identity = await requireIdentity();
    } catch (error) {
      await recordDenial(
        null,
        null,
        "read",
        error instanceof AppError ? error.code : "AUTH_UNAVAILABLE",
      );
      throw error;
    }
    return governanceState(identity, (await c.params).tenantId);
  });
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    let identity: Identity;
    try {
      identity = await requireIdentity(true);
    } catch (error) {
      await recordDenial(
        null,
        null,
        "request",
        error instanceof AppError ? error.code : "AUTH_UNAVAILABLE",
      );
      throw error;
    }
    let input: unknown;
    try {
      requireSameOrigin(r);
      input = await readJson(r, 50000);
    } catch (error) {
      await recordDenial(
        identity.user.id,
        null,
        "request",
        error instanceof AppError ? error.code : "INVALID_INPUT",
      );
      throw error;
    }
    return mutateGovernance(identity, (await c.params).tenantId, input);
  });
}
