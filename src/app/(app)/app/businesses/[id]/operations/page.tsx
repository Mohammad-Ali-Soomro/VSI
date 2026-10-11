import { workspaceContext } from "@/lib/data/workspace";
import { executionState } from "@/lib/data/execution";
import { Operations } from "@/components/workspace/operations";
import "../../../execution.css";
import { notFound } from "next/navigation";
import { AppError } from "@/lib/domain/errors";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ run?: string }>;
}) {
  const { run } = await searchParams;
  const { identity, tenant } = await workspaceContext(
    (await params).id,
    "operations" + (run ? "?run=" + encodeURIComponent(run) : ""),
  );
  const state = await executionState(identity, tenant.id, run).catch(
    (error) => {
      if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
      throw error;
    },
  );
  return (
    <Operations
      key={state.selected?.id ?? "index"}
      tenantId={tenant.id}
      initial={state}
    />
  );
}
