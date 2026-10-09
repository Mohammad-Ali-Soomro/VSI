import Link from "next/link";
import { Brand } from "./brand";

export function Footer() {
  return (
    <footer className="container site-footer">
      <div>
        <Brand />
        <p>Ventured Super Intelligence</p>
      </div>
      <p>Thoughtfully governed. Intentionally built.</p>
      <div className="footer-links">
        <Link href="/preview">Prototype scope</Link>
        <a href="#top">Back to top ↑</a>
      </div>
    </footer>
  );
}
