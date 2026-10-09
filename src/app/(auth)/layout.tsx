import Link from "next/link";
import { Brand } from "@/components/marketing/brand";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="container auth-layout">
      <header className="foundation-header">
        <Brand />
        <Link href="/" className="text-link">
          Back to overview ↗
        </Link>
      </header>
      {children}
      <footer className="auth-footer">
        Internal prototype · External business actions remain disabled.
      </footer>
    </div>
  );
}
