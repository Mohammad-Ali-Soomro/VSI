import { notFound } from "next/navigation";
import { workspaceContext } from "@/lib/data/workspace";
import { listAudit } from "@/lib/data/businesses";
import { plannedSections, type PlannedSection } from "@/lib/domain/workspace";
import {
  PageHeader,
  EmptyState,
  StatusLabel,
  ActivityRow,
} from "@/components/workspace/primitives";
import {
  BusinessForm,
  ArchiveForm,
} from "@/components/businesses/business-forms";
import { can } from "@/lib/domain/access";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; section: string }>;
}) {
  const { id, section } = await params;
  const { identity, tenant, role } = await workspaceContext(id, section);
  if (section === "activity") {
    const events = await listAudit(identity, tenant.id);
    return (
      <div className="ws-content">
        <PageHeader
          eyebrow="Evidence / Activity"
          title="A record, not a guess."
          description="The latest 20 committed business changes, newest first. Times are UTC. Audit history is read only for application users."
        />
        {events.length ? (
          <ul className="ws-activity-list">
            {events.map((e) => (
              <ActivityRow key={e.id} event={e} />
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No activity recorded yet."
            description="Committed changes to this business will appear here."
          />
        )}
      </div>
    );
  }
  if (section === "settings")
    return (
      <div className="ws-content">
        <PageHeader
          eyebrow="Business / Settings"
          title="The essentials."
          description="Keep your business identifiable. Name changes are saved with a version and audit event."
        />
        <div className="ws-settings">
          <h2>Business identity</h2>
          {tenant.status === "active" && can(role, "business:rename") ? (
            <BusinessForm tenant={tenant} />
          ) : (
            <p>
              This workspace is read only for your current access. Contact its
              owner for changes.
            </p>
          )}
          {tenant.status === "active" && can(role, "business:archive") && (
            <ArchiveForm tenant={tenant} />
          )}
          <p className="ws-footnote">
            Member management and ownership transfer are not available in this
            milestone.
          </p>
        </div>
      </div>
    );
  if (!Object.hasOwn(plannedSections, section)) notFound();
  const info = plannedSections[section as PlannedSection];
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow={"Roadmap / " + info.label}
        title={info.title}
        action={<StatusLabel>Planned</StatusLabel>}
      />
      <EmptyState
        title={info.label + " is not available yet."}
        description={info.description}
      />
      <p className="ws-footnote">
        This is an informational preview. No discovery AI, live integration or
        external action is running.
      </p>
    </div>
  );
}
