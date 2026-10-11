import "server-only";
import { z } from "zod";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess } from "./discovery";
import { workflowRpcError, workflowState } from "./workflows";
import { extractText, fileMetadata, sourceHash } from "@/lib/workflows/extract";
import { proposeSop } from "@/lib/workflows/agent";
import { containsCredential } from "@/lib/discovery/conversation";
import { SOP_BUCKET, storageAdmin } from "@/lib/workflows/storage";
import { AppError } from "@/lib/domain/errors";
export async function intakeSop(
  identity: Identity,
  candidate: unknown,
  form: FormData,
) {
  const { tenant } = await discoveryAccess(identity, candidate, true);
  const id = z.uuid().safeParse(form.get("requestId"));
  if (!id.success) throw new AppError("INVALID_INPUT");
  const file = form.get("file"),
    paste = form.get("text");
  let bytes: Uint8Array,
    text: string,
    filename = "Pasted SOP.txt",
    media_type: string = "text/plain";
  const original = file instanceof File && file.size > 0;
  if (original) {
    if (typeof paste === "string" && paste.trim())
      throw new AppError("SOP_INPUT");
    storageAdmin(); // Fail before extraction when private original storage is unavailable.
    try {
      ({ filename, media_type } = fileMetadata(
        file.name,
        file.type,
        file.size,
      ));
      bytes = new Uint8Array(await file.arrayBuffer());
      text = await extractText(bytes, media_type);
    } catch {
      throw new AppError("SOP_INPUT");
    }
  } else {
    const value = z.string().trim().min(20).max(50000).safeParse(paste);
    if (!value.success) throw new AppError("SOP_INPUT");
    text = value.data.replace(/\r\n?/g, "\n");
    bytes = new TextEncoder().encode(text);
  }
  if (containsCredential(text)) throw new AppError("SENSITIVE_INPUT");
  const claim = await identity.client.rpc("create_sop_source", {
    p_tenant: tenant.id,
    p_id: id.data,
    p_filename: filename,
    p_media: media_type,
    p_text: text,
    p_hash: sourceHash(bytes),
    p_original: original,
  });
  workflowRpcError(claim.error);
  if (!claim.data) {
    const state = await workflowState(identity, tenant.id);
    const existing = state.workflows.find((w) => w.sop_source_id === id.data);
    if (existing) return { state, selectedId: existing.id };
    throw new AppError("SOP_RETRY");
  }
  if (original) {
    const upload = await storageAdmin()
      .storage.from(SOP_BUCKET)
      .upload(`${tenant.id}/${id.data}/original`, bytes, {
        contentType: media_type,
        upsert: false,
      });
    if (upload.error) throw new AppError("SOP_RETRY");
  }
  let proposed;
  try {
    proposed = await proposeSop(text);
  } catch {
    throw new AppError("SOP_RETRY");
  }
  const workflowId = crypto.randomUUID();
  const saved = await identity.client.rpc("save_workflow", {
    p_tenant: tenant.id,
    p_id: workflowId,
    p_revision: 0,
    p_content: proposed.graph,
    p_blueprint: null,
    p_proposal: null,
    p_source: id.data,
    p_notes: `Untrusted SOP proposal; model=${proposed.model}; prompt=${proposed.prompt}. Review every step and unknown.`,
  });
  workflowRpcError(saved.error);
  return {
    state: await workflowState(identity, tenant.id),
    selectedId: saved.data,
  };
}
