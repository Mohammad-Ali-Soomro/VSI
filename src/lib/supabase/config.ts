import "server-only";
import { parseSupabaseConfig, readEnv } from "@/lib/env";

export function supabaseConfig() {
  return parseSupabaseConfig(process.env);
}
export function appOrigin() {
  return new URL(readEnv(process.env).APP_ORIGIN).origin;
}
