import { notFound } from "next/navigation";
import { workspaceContext } from "@/lib/data/workspace";
import { partnershipState } from "@/lib/partnerships/server";
import { PartnershipWorkbench } from "@/components/workspace/partnerships";
import "../../../../partnerships.css";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; opportunityId: string }>;
}) {
  const { id, opportunityId } = await params;
  const { identity, tenant } = await workspaceContext(
    id,
    "partnerships/" + opportunityId,
  );
  const state = await partnershipState(identity, tenant.id);
  if (!state.opportunities.some((o) => o.id === opportunityId)) notFound();
  return <PartnershipWorkbench initial={state} selectedId={opportunityId} />;
}
