import Link from "next/link";
import { Brand } from "@/components/marketing/brand";
import { LogoutForm } from "@/components/auth/logout-form";
import { requirePageIdentity } from "@/lib/auth/authorization";

export const dynamic = "force-dynamic";
export default async function BusinessesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageIdentity();
  return (
    <div className="container foundation-layout">
      <header className="foundation-header">
        <Brand />
        <nav aria-label="Business navigation">
          <Link href="/businesses" className="text-link">
            Your businesses
          </Link>
          <LogoutForm />
        </nav>
      </header>
      {children}
      <footer className="auth-footer">
        P02 · Identity, membership and audit foundation. All external business
        actions are disabled.
      </footer>
    </div>
  );
}
