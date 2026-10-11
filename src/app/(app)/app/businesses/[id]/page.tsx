import { listSessions } from "@/lib/data/discovery";
import Link from "next/link";
import { workspaceContext } from "@/lib/data/workspace";
import { listAudit } from "@/lib/data/businesses";
import {
  PageHeader,
  EmptyState,
  StatusLabel,
  ActivityRow,
} from "@/components/workspace/primitives";
import { businessTypes } from "@/lib/domain/workspace";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { tenant, role, identity } = await workspaceContext(id);
  const sessions = await listSessions(identity, tenant.id);
  const audit = await listAudit(identity, tenant.id);
  const base = "/app/businesses/" + tenant.id;
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow="Business overview"
        title={tenant.name}
        description="Your business context, with clear boundaries and a record of every change."
        action={
          <StatusLabel>
            {tenant.status === "archived"
              ? "Archived - read only"
              : "Workspace ready"}
          </StatusLabel>
        }
      />
      <div className="ws-metadata">
        <span>
          Your role <strong>{role}</strong>
        </span>
        <span>
          Business type{" "}
          <strong>
            {businessTypes[
              tenant.business_type as keyof typeof businessTypes
            ] ?? "Not specified"}
          </strong>
        </span>
        <span>
          Record <strong>v{tenant.version}</strong>
        </span>
      </div>
      <div className="ws-overview-split">
        <EmptyState
          title={
            sessions.length
              ? "Continue business discovery."
              : "No discovery sessions yet."
          }
          description="Explore how this business works, confirm what is learned and review unresolved questions. Review its blueprint, then design workflows for simulation. External operations remain disabled."
        >
          <Link className="button button-secondary" href={base + "/discover"}>
            Open discovery &#8599;
          </Link>
          <Link className="text-link" href={base + "/workflows"}>
            Open Workflow Studio &#8599;
          </Link>
        </EmptyState>
        <aside className="ws-context-panel">
          <span className="ws-eyebrow">Operating boundaries</span>
          <h2>
            A workspace.
            <br />
            Not an autopilot.
          </h2>
          <ul>
            <li>Business context is saved</li>
            <li>Membership controls access</li>
            <li>Material changes are audited</li>
            <li>External actions are disabled</li>
          </ul>
          <Link href={base + "/settings"}>
            Manage business settings &#8599;
          </Link>
        </aside>
      </div>
      <section>
        <div className="ws-section-heading">
          <h2>Recent activity</h2>
          <Link href={base + "/activity"}>View audit history &#8599;</Link>
        </div>
        {audit.length ? (
          <ul className="ws-activity-list">
            {audit.slice(0, 4).map((e) => (
              <ActivityRow key={e.id} event={e} />
            ))}
          </ul>
        ) : (
          <p>No recorded business activity yet.</p>
        )}
      </section>
    </div>
  );
}
