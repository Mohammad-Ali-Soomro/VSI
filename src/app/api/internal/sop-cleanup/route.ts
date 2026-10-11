import { timingSafeEqual, createHash } from "node:crypto";
import { cleanupOriginals } from "@/lib/workflows/storage";
import { apiResult } from "@/lib/http/responses";
import { AppError } from "@/lib/domain/errors";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  return apiResult(async () => {
    const key = process.env.CRON_SECRET;
    if (!key || key.length < 32) throw new AppError("UNAVAILABLE");
    const supplied = request.headers.get("authorization") ?? "";
    if (
      !timingSafeEqual(
        createHash("sha256").update(supplied).digest(),
        createHash("sha256")
          .update("Bearer " + key)
          .digest(),
      )
    )
      throw new AppError("FORBIDDEN");
    return cleanupOriginals();
  });
}
