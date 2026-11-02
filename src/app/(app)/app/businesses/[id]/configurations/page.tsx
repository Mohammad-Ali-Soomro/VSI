import { workspaceContext } from "@/lib/data/workspace";
import { configurationState } from "@/lib/configurations/server";
import { ConfigurationWorkbench } from "@/components/workspace/configurations";
import "../../../configurations.css";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { identity, tenant } = await workspaceContext(id, "configurations");
  return (
    <ConfigurationWorkbench
      initial={await configurationState(identity, tenant.id)}
    />
  );
}
