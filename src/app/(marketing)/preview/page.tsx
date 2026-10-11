import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { ConceptPreview } from "@/components/marketing/concept-preview";

export const metadata: Metadata = { title: "The concept preview" };

export default function PreviewPage() {
  return (
    <main id="main" className="container preview-page">
      <Link className="text-link back-link" href="/">
        <ArrowLeft size={16} aria-hidden="true" /> Back to the overview
      </Link>
      <div className="preview-heading">
        <p className="eyebrow">AN INTERACTIVE CONCEPT</p>
        <h1>
          How it’s intended
          <br />
          to <em>come together.</em>
        </h1>
        <p>
          Follow the planned journey. These examples explain the direction;
          <br className="desktop-break" /> they don’t run agents, save data or
          perform work.
        </p>
      </div>
      <ConceptPreview />
      <section id="boundaries" className="preview-boundaries">
        <LockKeyhole size={26} aria-hidden="true" />
        <div>
          <p className="eyebrow">THE BOUNDARY IS PART OF THE PRODUCT</p>
          <h2>A preview, with clear limits.</h2>
          <p>
            Available in the signed-in prototype: business workspaces, saved
            discovery interviews, versioned blueprints and human review for
            design. This public explorer uses illustrative examples; it does not
            save an interview or generate a blueprint. Workflow editing and
            deterministic simulations are available after sign-in. All external
            sends, purchases, contracts, payouts, publishing, deletions and
            sensitive-data disclosure remain disabled.
          </p>
          <p>
            <strong>Try the founder prototype.</strong> Sign in with your test
            account to explore discovery and blueprint review. AI can run in
            explicitly labeled scripted mock mode; live generation requires
            server-side provider configuration. Approval is for design only.
          </p>
        </div>
      </section>
    </main>
  );
}
