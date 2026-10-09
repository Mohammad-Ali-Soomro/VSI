"use client";
import { useActionState } from "react";
import { signOut } from "@/app/(auth)/actions";
import { initialFormState } from "@/lib/domain/errors";
import { Button } from "@/components/ui/button";

export function LogoutForm() {
  const [state, action, pending] = useActionState(signOut, initialFormState);
  return (
    <form action={action}>
      <Button variant="secondary" size="small" disabled={pending}>
        {pending ? "Signing out…" : "Sign out"}
      </Button>
      {state.message && (
        <p className="form-notice error" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
