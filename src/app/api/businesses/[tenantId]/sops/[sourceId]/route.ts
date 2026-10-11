import { requireIdentity } from "@/lib/auth/authorization";
import { readSopSource, workflowRpcError } from "@/lib/data/workflows";
import { apiResult, readJson, requireSameOrigin } from "@/lib/http/responses";
import {
  SOP_BUCKET,
  storageAdmin,
  deleteOriginal,
} from "@/lib/workflows/storage";
import { AppError } from "@/lib/domain/errors";
type Context = { params: Promise<{ tenantId: string; sourceId: string }> };
export async function GET(_r: Request, c: Context) {
  let blob: Blob | undefined,
    filename = "SOP";
  const checked = await apiResult(async () => {
    const { tenantId, sourceId } = await c.params;
    const s = await readSopSource(await requireIdentity(), tenantId, sourceId);
    if (
      !s.object_path ||
      s.deletion_status !== "retained" ||
      Date.parse(s.expires_at) <= Date.now()
    )
      throw new AppError("NOT_FOUND");
    const result = await storageAdmin()
      .storage.from(SOP_BUCKET)
      .download(s.object_path);
    if (result.error || !result.data) throw new AppError("NOT_FOUND");
    blob = result.data;
    filename = s.filename;
    return true;
  });
  if (!blob) return checked;
  return new Response(blob, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9 ._-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
    },
  });
}
export async function POST(r: Request, c: Context) {
  return apiResult(async () => {
    requireSameOrigin(r);
    const body = await readJson(r, 100);
    if (JSON.stringify(body) !== '{"operation":"delete_original"}')
      throw new AppError("INVALID_INPUT");
    const identity = await requireIdentity(true),
      { tenantId, sourceId } = await c.params,
      s = await readSopSource(identity, tenantId, sourceId, true);
    if (!s.object_path || ["deleted", "not_stored"].includes(s.deletion_status))
      return { deleted: true };
    workflowRpcError(
      (
        await identity.client.rpc("request_sop_deletion", {
          p_tenant: tenantId,
          p_id: sourceId,
        })
      ).error,
    );
    return { deleted: await deleteOriginal(s.id, s.object_path) };
  });
}
