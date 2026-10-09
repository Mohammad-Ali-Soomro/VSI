import { z } from "zod";

// Pure validation for tests; runtime Supabase settings stay in server-only modules.
export const envSchema = z.object({
  APP_ORIGIN: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .url()
      .refine((value) => {
        try {
          const url = new URL(value);
          return (
            ["http:", "https:"].includes(url.protocol) &&
            url.pathname === "/" &&
            !url.search &&
            !url.hash &&
            !url.username &&
            !url.password
          );
        } catch {
          return false;
        }
      }, "Use an HTTP(S) origin without a path or credentials")
      .default("http://localhost:3000"),
  ),
});

export function readEnv(source: Record<string, string | undefined>) {
  return envSchema.parse({ APP_ORIGIN: source.APP_ORIGIN });
}

function isPublicKey(value: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(value)) return true;
  // This inspects key type, not identity. Supabase verifies signatures at runtime.
  try {
    const parts = value.split(".");
    if (parts.length !== 3) return false;
    const payload: unknown = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    return z.object({ role: z.literal("anon") }).safeParse(payload).success;
  } catch {
    return false;
  }
}

const supabaseSchema = z.object({
  url: z.url().refine((value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) &&
        !url.username &&
        !url.password &&
        url.pathname === "/" &&
        !url.search &&
        !url.hash
      );
    } catch {
      return false;
    }
  }),
  key: z.string().refine(isPublicKey),
});

export function parseSupabaseConfig(
  source: Record<string, string | undefined>,
) {
  const result = supabaseSchema.safeParse({
    url: source.SUPABASE_URL,
    key: source.SUPABASE_PUBLISHABLE_KEY,
  });
  // Never return a Zod error containing an environment value to logs or UI.
  return result.success ? result.data : null;
}
