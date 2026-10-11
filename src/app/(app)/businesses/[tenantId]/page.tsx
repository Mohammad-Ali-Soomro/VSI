import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageIdentity, requireTenant } from "@/lib/auth/authorization";
import { can } from "@/lib/domain/access";
import { AppError } from "@/lib/domain/errors";
import { listAudit } from "@/lib/data/businesses";
import {
  BusinessForm,
  ArchiveForm,
} from "@/components/businesses/business-forms";

export default async function BusinessPage({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const { tenantId } = await params;
  const identity = await requirePageIdentity(`/businesses/${tenantId}`);
  const context = await requireTenant(identity, tenantId).catch(
    (error: unknown) => {
      if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
      throw error;
    },
  );
  const { tenant, role } = context;
  const audit = await listAudit(identity, tenant.id);
  return (
    <main id="main" className="foundation-main">
      <Link href="/businesses" className="text-link">
        ← All businesses
      </Link>
      <p className="eyebrow">
        BUSINESS FOUNDATION / {tenant.status.toUpperCase()}
      </p>
      <h1 className="business-title">{tenant.name}</h1>
      <p className="foundation-lead">
        Your role: <strong>{role}</strong> · Version {tenant.version}
      </p>
      <p>
        Membership grants access to this workspace. It grants no external
        execution authority.
      </p>
      <div className="business-columns">
        <section aria-labelledby="settings-title">
          <h2 id="settings-title">Business details</h2>
          {tenant.status === "active" && can(role, "business:rename") ? (
            <BusinessForm key={tenant.version} tenant={tenant} />
          ) : (
            <p className="form-notice">
              These details are read only for your role or this business’s
              lifecycle state.
            </p>
          )}
          {tenant.status === "active" && can(role, "business:archive") && (
            <ArchiveForm tenant={tenant} />
          )}
        </section>
        <section aria-labelledby="audit-title">
          <h2 id="audit-title">Recent audit events</h2>
          <p className="form-help">
            Latest 20 committed changes. Redacted summaries; application users
            cannot alter history.
          </p>
          <ol className="audit-list">
            {audit.map((event) => (
              <li key={event.id}>
                <strong>
                  {event.entity_type} · {event.action}
                </strong>
                <span>{event.after_summary ?? event.before_summary}</span>
                <time dateTime={event.occurred_at}>
                  {new Date(event.occurred_at)
                    .toISOString()
                    .replace("T", " ")
                    .slice(0, 19)}{" "}
                  UTC
                </time>
                <span className="audit-id">Request {event.request_id}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <p className="form-notice">
        Use the operator workbench for discovery, blueprint review and workflow
        design. External business operations remain disabled.
      </p>
    </main>
  );
}
