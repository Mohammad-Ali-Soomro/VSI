import { requirePageIdentity } from "@/lib/auth/authorization";
import { listBusinesses } from "@/lib/data/businesses";
import { WorkspaceShell } from "@/components/workspace/shell";
import "./workspace.css";
import { headers } from "next/headers";
import { safeReturnPath } from "@/lib/domain/access";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await requirePageIdentity(
    safeReturnPath((await headers()).get("x-vsi-path")),
  );
  const businesses = await listBusinesses(identity);
  return (
    <WorkspaceShell
      businesses={businesses.map(({ id, name, status, role }) => ({
        id,
        name,
        status,
        role,
      }))}
    >
      {children}
    </WorkspaceShell>
  );
}
