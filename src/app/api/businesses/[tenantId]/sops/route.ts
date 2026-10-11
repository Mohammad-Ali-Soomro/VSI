import { requireIdentity } from "@/lib/auth/authorization";
import { discoveryAccess } from "@/lib/data/discovery";
import { intakeSop } from "@/lib/data/sop";
import { apiResult } from "@/lib/http/responses";
import { AppError } from "@/lib/domain/errors";
import { appOrigin } from "@/lib/supabase/config";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(
  r: Request,
  c: { params: Promise<{ tenantId: string }> },
) {
  return apiResult(async () => {
    if (r.headers.get("origin") !== appOrigin())
      throw new AppError("FORBIDDEN");
    if (!r.headers.get("content-type")?.startsWith("multipart/form-data"))
      throw new AppError("INVALID_INPUT");
    const identity = await requireIdentity(true),
      { tenantId } = await c.params;
    await discoveryAccess(identity, tenantId, true);
    if (!r.body) throw new AppError("INVALID_INPUT");
    const reader = r.body.getReader(),
      chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 2162688) {
          await reader.cancel();
          throw new AppError("SOP_INPUT");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    let form: FormData;
    try {
      form = await new Response(Buffer.concat(chunks), {
        headers: { "content-type": r.headers.get("content-type")! },
      }).formData();
    } catch {
      throw new AppError("INVALID_INPUT");
    }
    return intakeSop(identity, tenantId, form);
  });
}
