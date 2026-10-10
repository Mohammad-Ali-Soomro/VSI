import Link from "next/link";
import { requirePageIdentity } from "@/lib/auth/authorization";
import { listBusinesses } from "@/lib/data/businesses";
import {
  PageHeader,
  EmptyState,
  StatusLabel,
} from "@/components/workspace/primitives";
export default async function Page() {
  const businesses = await listBusinesses(await requirePageIdentity("/app"));
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow="Your operating space"
        title="Good work starts with context."
        description="Choose a business to see its workspace. Each business has its own members, records and audit history."
        action={
          <Link className="button button-primary" href="/app/businesses/new">
            Create a business &#8599;
          </Link>
        }
      />
      {businesses.length ? (
        <section className="ws-business-list" aria-label="Your businesses">
          <div className="ws-section-heading">
            <h2>Businesses</h2>
            <span>Verified memberships</span>
          </div>
          {businesses.map((b) => (
            <Link
              className="ws-business-row"
              key={b.id}
              href={"/app/businesses/" + b.id}
            >
              <span className="ws-monogram" aria-hidden="true">
                {b.name.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <strong>{b.name}</strong>
                <p>
                  {b.role} &middot; Workspace version {b.version}
                </p>
              </div>
              <StatusLabel>{b.status}</StatusLabel>
              <span aria-hidden="true">&#8599;</span>
            </Link>
          ))}
        </section>
      ) : (
        <EmptyState
          title="A clean slate for your business."
          description="Start with a name and a little context. Your first workspace is where discovery, review and safe simulation will come together."
        >
          <Link href="/app/businesses/new" className="button button-primary">
            Create your first business
          </Link>
        </EmptyState>
      )}
      <p className="ws-footnote">
        This prototype stores business context and audit history. Discovery and
        execution are not available yet.
      </p>
    </div>
  );
}
