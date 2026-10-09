"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { signIn, signUp } from "@/app/(auth)/actions";
import { initialFormState } from "@/lib/domain/errors";
import { Button } from "@/components/ui/button";

export function AuthForm({
  mode,
  configured,
  next,
}: {
  mode: "sign-in" | "sign-up";
  configured: boolean;
  next: string;
}) {
  const [state, action, pending] = useActionState(
    mode === "sign-in" ? signIn : signUp,
    initialFormState,
  );
  return (
    <form action={action} className="foundation-form" aria-busy={pending}>
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email">
        Email address
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          disabled={!configured || pending}
        />
      </label>
      <label htmlFor="password">
        Password
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={
            mode === "sign-in" ? "current-password" : "new-password"
          }
          required
          minLength={12}
          maxLength={128}
          aria-describedby="password-help"
          disabled={!configured || pending}
        />
      </label>
      <p id="password-help" className="form-help">
        Use 12–128 characters. Passwords are handled by Supabase Auth.
      </p>
      {state.message && (
        <p
          className={`form-notice ${state.status}`}
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={!configured || pending}>
        {pending
          ? "Please wait…"
          : mode === "sign-in"
            ? "Sign in"
            : "Create account"}
        <ArrowRight size={17} aria-hidden="true" />
      </Button>
      <p className="form-help">
        {mode === "sign-in" ? (
          <>
            New here?{" "}
            <Link href="/sign-up">Create an internal test account</Link>.
          </>
        ) : (
          <>
            Already registered? <Link href="/sign-in">Sign in</Link>.
          </>
        )}
      </p>
    </form>
  );
}
