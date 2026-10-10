"use client";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="ws-content" role="alert">
      <p className="ws-eyebrow">Connection interrupted</p>
      <h1>We could not load your workspace.</h1>
      <p>
        Check your connection and try again. If your session has expired, sign
        in again.
      </p>
      <div className="ws-error-actions">
        <button className="button button-primary" onClick={reset}>
          Try again
        </button>
        <Link className="button button-secondary" href="/sign-in?next=/app">
          Sign in again
        </Link>
      </div>
    </div>
  );
}
