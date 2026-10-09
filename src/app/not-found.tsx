import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/marketing/brand";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container standalone">
      <Brand />
      <main id="main">
        <p className="eyebrow">404 / UNCHARTED TERRITORY</p>
        <h1>
          This path isn’t
          <br />
          in the <em>blueprint.</em>
        </h1>
        <p>The page may have moved, or the address may be incomplete.</p>
        <Link href="/" className={buttonVariants()}>
          <ArrowLeft size={18} aria-hidden="true" /> Return to the overview
        </Link>
      </main>
    </div>
  );
}
