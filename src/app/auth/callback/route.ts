import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { appOrigin } from "@/lib/supabase/config";
import { safeReturnPath } from "@/lib/domain/access";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  let target = "/sign-in?notice=confirmation-failed";
  if (code && code.length <= 2048) {
    try {
      const client = await createSupabaseServer(true);
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error)
        target = safeReturnPath(request.nextUrl.searchParams.get("next"));
    } catch {
      /* Generic failure below; never reflect or log the code. */
    }
  }
  const response = NextResponse.redirect(new URL(target, appOrigin()), 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
