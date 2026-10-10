"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { credentialsSchema, safeReturnPath } from "@/lib/domain/access";
import { type FormState } from "@/lib/domain/errors";
import { createSupabaseServer } from "@/lib/supabase/server";
import { appOrigin } from "@/lib/supabase/config";

async function authenticate(
  mode: "sign-in" | "sign-up",
  form: FormData,
): Promise<FormState> {
  const parsed = credentialsSchema.safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success)
    return {
      status: "error",
      message:
        "Enter a valid email and a password between 12 and 128 characters.",
    };
  let destination: string | null = null;
  try {
    const client = await createSupabaseServer(true);
    if (mode === "sign-in") {
      const { error } = await client.auth.signInWithPassword(parsed.data);
      if (error)
        return {
          status: "error",
          message:
            "Unable to sign in. Check your details and email confirmation, or try again later.",
        };
      destination = safeReturnPath(form.get("next"));
    } else {
      const { data, error } = await client.auth.signUp({
        ...parsed.data,
        options: { emailRedirectTo: `${appOrigin()}/auth/callback` },
      });
      if (error)
        return {
          status: "error",
          message:
            "Unable to create an account. Check your details or try again later.",
        };
      if (data.session) destination = "/app";
      else
        return {
          status: "success",
          message:
            "If your account is eligible, a confirmation email is on its way. Confirm it, then sign in. Check spam if it does not arrive.",
        };
    }
  } catch {
    return {
      status: "error",
      message:
        "Authentication is unavailable. Check your connection or try again later.",
    };
  }
  revalidatePath("/businesses", "layout");
  revalidatePath("/app", "layout");
  redirect(destination);
}

export async function signIn(_state: FormState, form: FormData) {
  return authenticate("sign-in", form);
}
export async function signUp(_state: FormState, form: FormData) {
  return authenticate("sign-up", form);
}

export async function signOut(): Promise<FormState> {
  try {
    const client = await createSupabaseServer(true);
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error)
      return {
        status: "error",
        message: "Sign-out did not complete. Please try again.",
      };
  } catch {
    return {
      status: "error",
      message: "Sign-out is unavailable. Please try again.",
    };
  }
  revalidatePath("/businesses", "layout");
  revalidatePath("/app", "layout");
  redirect("/sign-in");
}
