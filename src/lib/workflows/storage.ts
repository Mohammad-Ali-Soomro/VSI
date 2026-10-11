import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { AppError } from "@/lib/domain/errors";
export const SOP_BUCKET = "vsi-sop-originals";
export function storageAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || !process.env.SUPABASE_URL)
    throw new AppError("SOP_STORAGE_SETUP");
  return createClient<Database>(process.env.SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function deleteOriginal(
  id: string,
  path: string,
  client = storageAdmin(),
) {
  let success = false;
  try {
    const result = await client.storage.from(SOP_BUCKET).remove([path]);
    success = !result.error;
  } catch {
    // Network failures must also receive a persisted retry and redacted audit event.
  }
  const saved = await client.rpc("finish_sop_deletion", {
    p_id: id,
    p_success: success,
  });
  if (saved.error) throw new AppError("UNAVAILABLE");
  return success;
}
export async function cleanupOriginals(client = storageAdmin()) {
  const days = Number(process.env.SOP_RETENTION_DAYS || 7);
  if (!Number.isInteger(days) || days < 1 || days > 90)
    throw new AppError("INVALID_INPUT");
  const setting = await client.rpc("set_sop_retention", { p_days: days });
  if (setting.error) throw new AppError("UNAVAILABLE");
  const claim = await client.rpc("claim_sop_cleanup", {});
  if (claim.error) throw new AppError("UNAVAILABLE");
  let deleted = 0,
    failed = 0;
  for (const source of claim.data ?? []) {
    try {
      if (
        source.object_path &&
        (await deleteOriginal(source.id, source.object_path, client))
      )
        deleted++;
      else failed++;
    } catch {
      failed++;
    }
  }
  // No filenames, source text, paths, keys or personal data in scheduler logs.
  console.info(
    JSON.stringify({
      event: "sop_cleanup",
      claimed: claim.data?.length ?? 0,
      deleted,
      failed,
    }),
  );
  return { claimed: claim.data?.length ?? 0, deleted, failed };
}
