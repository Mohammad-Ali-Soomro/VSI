import { workspaceContext } from "@/lib/data/workspace";
import { blueprintState } from "@/lib/data/blueprints";
import { BlueprintWorkspace } from "@/components/workspace/blueprint";
import "../../../blueprint.css";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { id } = await params;
  const { identity, tenant } = await workspaceContext(id, "blueprint");
  return (
    <BlueprintWorkspace
      tenant={tenant}
      initial={await blueprintState(identity, tenant.id)}
      selectedVersion={Number((await searchParams).version) || null}
    />
  );
}
