"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main" className="container standalone">
      <p className="eyebrow">A PAUSE, NOT THE END</p>
      <h1>
        Let’s find our
        <br />
        <em>footing again.</em>
      </h1>
      <p>This page couldn’t load. Check your connection and try again.</p>
      <div className="hero-actions">
        <Button onClick={reset}>Try again</Button>
        <Link className="text-link" href="/">
          Return to the overview
        </Link>
      </div>
    </main>
  );
}
