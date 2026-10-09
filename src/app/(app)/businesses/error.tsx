"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function BusinessError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main" className="foundation-main">
      <p className="eyebrow">UNABLE TO LOAD</p>
      <h1>
        A moment
        <br />
        <em>to reconnect.</em>
      </h1>
      <p>
        We could not verify access or load this workspace. Check your
        connection, then retry.
      </p>
      <div className="hero-actions">
        <Button onClick={reset}>Try again</Button>
        <Link href="/sign-in" className="text-link">
          Return to sign in
        </Link>
      </div>
    </main>
  );
}
