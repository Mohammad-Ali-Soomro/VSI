import { workspaceContext } from "@/lib/data/workspace";
import { partnershipState } from "@/lib/partnerships/server";
import { PartnershipWorkbench } from "@/components/workspace/partnerships";
import "../../../partnerships.css";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { identity, tenant } = await workspaceContext(
    (await params).id,
    "partnerships",
  );
  return (
    <PartnershipWorkbench
      initial={await partnershipState(identity, tenant.id)}
    />
  );
}
