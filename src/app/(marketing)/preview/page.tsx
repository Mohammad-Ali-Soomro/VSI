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
        <p className="eyebrow">AN INTERACTIVE CONCEPT / P01</p>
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
            Available today: this website, the concept explorer, and business
            account access when Supabase is configured. Discovery, saved
            interviews, generated blueprints, approvals and workflow execution
            are planned capabilities. All external sends, purchases, contracts,
            payouts, publishing, deletions and sensitive-data disclosure remain
            disabled.
          </p>
          <p>
            <strong>Next milestone: the authenticated workbench.</strong> The
            identity and tenancy foundation comes before discovery interviews,
            operating blueprints or agents.
          </p>
        </div>
      </section>
    </main>
  );
}
