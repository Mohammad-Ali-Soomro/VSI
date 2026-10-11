import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, supabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/lib/supabase/database.types";

// Refresh is not authorization. Each protected page/action/API verifies identity
// again and obtains fresh membership proof. Public marketing never queries tenants.
export async function proxy(request: NextRequest) {
  request.headers.set(
    "x-vsi-path",
    request.nextUrl.pathname +
      (request.nextUrl.pathname.endsWith("/operations")
        ? request.nextUrl.search
        : ""),
  );
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  const config = supabaseConfig();
  if (!config) return response;
  const client = createServerClient<Database>(config.url, config.key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: appOrigin().startsWith("https://"),
      path: "/",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
        response.headers.set("Cache-Control", "private, no-store, max-age=0");
        response.headers.set("Referrer-Policy", "no-referrer");
      },
    },
  });
  try {
    await client.auth.getClaims();
  } catch {
    // No data or authorization granted here. Guards fail closed if Auth is down.
  }
  return response;
}

export const config = {
  matcher: [
    "/app/:path*",
    "/businesses/:path*",
    "/sign-in",
    "/sign-up",
    "/auth/:path*",
    "/api/businesses/:path*",
  ],
};
