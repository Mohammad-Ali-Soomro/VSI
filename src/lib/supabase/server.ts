import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { AppError } from "@/lib/domain/errors";
import { appOrigin, supabaseConfig } from "./config";
import type { Database } from "./database.types";

export async function createSupabaseServer(writable = false) {
  const config = supabaseConfig();
  if (!config) throw new AppError("UNAVAILABLE");
  const store = await cookies();
  return createServerClient<Database>(config.url, config.key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: appOrigin().startsWith("https://"),
      path: "/",
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll(values) {
        // Server Components cannot write; proxy refreshes cookies before rendering.
        // Actions/handlers pass writable=true so cookie failures are never swallowed.
        if (writable)
          values.forEach(({ name, value, options }) =>
            store.set(name, value, options),
          );
      },
    },
  });
}
