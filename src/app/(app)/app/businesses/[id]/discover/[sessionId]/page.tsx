import { notFound } from "next/navigation";
import { workspaceContext } from "@/lib/data/workspace";
import { readSession, sessionHistory } from "@/lib/data/discovery";
import { AppError } from "@/lib/domain/errors";
import { PageHeader } from "@/components/workspace/primitives";
import { InterviewDebug } from "@/components/workspace/discovery-debug";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; sessionId: string }>;
}) {
  const { id, sessionId } = await params;
  const { identity, tenant, role } = await workspaceContext(
    id,
    "discover/" + sessionId,
  );
  let initial;
  let history;
  try {
    initial = await readSession(identity, tenant.id, sessionId);
    history = await sessionHistory(identity, tenant.id, sessionId);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow="Discovery / Structured interview"
        title={"Interview " + initial.session.id.slice(0, 8)}
        description="Record one fact at a time. Corrections preserve history and reopen dependent questions."
      />
      <InterviewDebug
        key={sessionId}
        initial={initial}
        history={history}
        editable={
          tenant.status === "active" &&
          ["owner", "admin", "operator"].includes(role)
        }
      />
    </div>
  );
}
