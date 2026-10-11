import "server-only";
import { NextResponse } from "next/server";
import { AppError, publicError } from "@/lib/domain/errors";
import { appOrigin } from "@/lib/supabase/config";

export function requireSameOrigin(request: Request) {
  // Never derive the trusted origin from Host/X-Forwarded-Host input.
  if (request.headers.get("origin") !== appOrigin())
    throw new AppError("FORBIDDEN");
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError("INVALID_INPUT");
}

export async function readJson(
  request: Request,
  maxBytes = 4096,
): Promise<unknown> {
  if (!request.body) throw new AppError("INVALID_INPUT");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new AppError("INVALID_INPUT");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new AppError("INVALID_INPUT");
  } finally {
    reader.releaseLock();
  }
}

export async function apiResult(
  work: () => Promise<unknown>,
  successStatus = 200,
) {
  const requestId = crypto.randomUUID();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Request-ID": requestId,
  };
  try {
    return NextResponse.json(
      { data: await work(), request_id: requestId },
      { status: successStatus, headers },
    );
  } catch (error) {
    const failure = publicError(error);
    // Only a server-generated correlation ID and bounded code, never raw errors,
    // credentials, query strings, tenant IDs, request bodies or record content.
    console.warn(
      JSON.stringify({
        event: "request_denied_or_failed",
        request_id: requestId,
        code: failure.code,
      }),
    );
    return NextResponse.json(
      {
        error: {
          code: failure.code,
          message: failure.message,
          ...(failure.details ? { details: failure.details } : {}),
        },
        request_id: requestId,
      },
      { status: failure.status, headers },
    );
  }
}
