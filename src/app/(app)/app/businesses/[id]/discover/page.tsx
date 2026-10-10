import Link from "next/link";
import { workspaceContext } from "@/lib/data/workspace";
import { listSessions } from "@/lib/data/discovery";
import { PageHeader, EmptyState } from "@/components/workspace/primitives";
import { NewInterview } from "@/components/workspace/discovery-debug";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { identity, tenant, role } = await workspaceContext(id, "discover");
  const sessions = await listSessions(identity, tenant.id);
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow="Discovery / Business understanding"
        title="Understand the work."
        description="A considered conversation about how your business works. Confirm facts, explore exceptions and keep unknowns visible."
      />
      <NewInterview
        tenantId={tenant.id}
        disabled={
          !["owner", "admin", "operator"].includes(role) ||
          tenant.status !== "active"
        }
      />
      {sessions.length ? (
        <ul className="discovery-history">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link href={"/app/businesses/" + tenant.id + "/discover/" + s.id}>
                <strong>Interview {s.id.slice(0, 8)}</strong>
                <p>
                  {s.status} / {s.schema_version} / {s.missing_required.length}{" "}
                  gaps / updated {s.updated_at}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No discovery sessions yet."
          description="Start an interview to record the facts and unresolved questions that should shape this business."
        />
      )}
      <p className="form-help">
        Showing the latest 100 interviews. Historical answers remain separate
        from raw input.
      </p>
    </div>
  );
}
