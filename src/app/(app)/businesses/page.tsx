import Link from "next/link";
import type { Metadata } from "next";
import { requirePageIdentity } from "@/lib/auth/authorization";
import { listBusinesses } from "@/lib/data/businesses";
import { BusinessForm } from "@/components/businesses/business-forms";
export const metadata: Metadata = { title: "Your businesses" };

export default async function BusinessesPage() {
  const identity = await requirePageIdentity();
  const businesses = await listBusinesses(identity);
  return (
    <main id="main" className="foundation-main">
      <p className="eyebrow">YOUR BUSINESS WORKSPACES</p>
      <h1>
        A clear place
        <br />
        <em>to begin.</em>
      </h1>
      <p className="foundation-lead">
        Choose a business you belong to, or create an isolated workspace.
      </p>
      <div className="business-columns">
        <section aria-labelledby="business-list-title">
          <h2 id="business-list-title">Your businesses</h2>
          {businesses.length ? (
            <ul className="business-list">
              {businesses.map((business) => (
                <li key={business.id}>
                  <Link href={`/businesses/${business.id}`}>
                    <strong>{business.name}</strong>
                    <span>
                      {business.role} · {business.status}{" "}
                      <span aria-hidden="true">↗</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-businesses">
              <p>No business memberships yet.</p>
              <p>
                Create a test business to become its accountable owner.
                Membership in one business does not grant access to another.
              </p>
            </div>
          )}
        </section>
        <section aria-labelledby="create-title" className="create-business">
          <p className="eyebrow">A SEPARATE WORKSPACE</p>
          <h2 id="create-title">Create a business.</h2>
          <BusinessForm />
        </section>
      </div>
    </main>
  );
}
