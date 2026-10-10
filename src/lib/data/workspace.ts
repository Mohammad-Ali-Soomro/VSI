import "server-only";
import { notFound } from "next/navigation";
import { requirePageIdentity, requireTenant } from "@/lib/auth/authorization";
import { AppError } from "@/lib/domain/errors";
export async function workspaceContext(id: string, section = "") {
  const identity = await requirePageIdentity(
    "/app/businesses/" + id + (section ? "/" + section : ""),
  );
  try {
    return { identity, ...(await requireTenant(identity, id)) };
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")
    )
      notFound();
    throw error;
  }
}
