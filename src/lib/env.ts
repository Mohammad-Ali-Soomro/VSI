import { z } from "zod";

// Only server code should import this module. No provider keys exist in P01.
export const envSchema = z.object({
  APP_ORIGIN: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .url()
      .refine(
        (value) => ["http:", "https:"].includes(new URL(value).protocol),
        "Use an HTTP(S) origin",
      )
      .default("http://localhost:3000"),
  ),
});

export function readEnv(source: Record<string, string | undefined>) {
  return envSchema.parse({ APP_ORIGIN: source.APP_ORIGIN });
}
