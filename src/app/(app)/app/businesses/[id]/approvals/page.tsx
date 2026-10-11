import { workspaceContext } from "@/lib/data/workspace";
import { governanceState } from "@/lib/governance/server";
import { ApprovalWorkbench } from "@/components/workspace/approvals";
import "../../../governance.css";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { identity, tenant } = await workspaceContext(
    (await params).id,
    "approvals",
  );
  return (
    <ApprovalWorkbench initial={await governanceState(identity, tenant.id)} />
  );
}
