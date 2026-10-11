import { workspaceContext } from "@/lib/data/workspace";
import { workflowState } from "@/lib/data/workflows";
import { WorkflowStudio } from "@/components/workspace/workflow-studio";
import "../../../workflows.css";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workflow?: string }>;
}) {
  const { id } = await params,
    { identity, tenant } = await workspaceContext(id, "workflows");
  return (
    <WorkflowStudio
      tenant={tenant}
      initial={await workflowState(identity, tenant.id)}
      selectedId={(await searchParams).workflow ?? null}
    />
  );
}
