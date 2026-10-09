import { AuthForm } from "./auth-form";
import { supabaseConfig } from "@/lib/supabase/config";
import { safeReturnPath } from "@/lib/domain/access";

export function AuthPage({
  mode,
  next,
  notice,
}: {
  mode: "sign-in" | "sign-up";
  next?: string;
  notice?: string;
}) {
  const configured = !!supabaseConfig();
  return (
    <main id="main" className="auth-main">
      <div className="auth-story">
        <p className="eyebrow">THE FOUNDATION / P02</p>
        <h1>
          {mode === "sign-in" ? (
            <>
              A place for
              <br />
              <em>your business.</em>
            </>
          ) : (
            <>
              A considered
              <br />
              <em>first step.</em>
            </>
          )}
        </h1>
        <p>
          {mode === "sign-in"
            ? "Sign in to create or select an isolated business workspace."
            : "Create an account for internal testing. Confirm your email before signing in."}
        </p>
        <div className="auth-principle">
          <span>01 / IDENTITY BEFORE AUTHORITY</span>
          <p>
            Access belongs to a person.
            <br />
            Permission belongs to a business.
          </p>
        </div>
      </div>
      <section className="auth-panel" aria-labelledby="auth-title">
        <p className="eyebrow">INTERNAL ACCESS</p>
        <h2 id="auth-title">
          {mode === "sign-in" ? "Welcome back." : "Start with your account."}
        </h2>
        {!configured && (
          <div className="form-notice" role="status">
            <strong>Authentication is not configured.</strong>
            <p>
              Set the Supabase project URL and publishable key on the server,
              apply the core migration, then restart. No account data is
              collected while setup is incomplete.
            </p>
          </div>
        )}
        {notice === "confirmation-failed" && (
          <p className="form-notice error" role="alert">
            The confirmation link is invalid, expired or was opened in another
            browser. Try signing in after confirming your email, or restart
            sign-up.
          </p>
        )}
        <AuthForm
          mode={mode}
          configured={configured}
          next={safeReturnPath(next)}
        />
      </section>
    </main>
  );
}
