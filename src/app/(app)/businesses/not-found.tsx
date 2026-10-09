import Link from "next/link";
export default function BusinessNotFound() {
  return (
    <main id="main" className="foundation-main">
      <p className="eyebrow">ACCESS BOUNDARY</p>
      <h1>
        Business
        <br />
        <em>unavailable.</em>
      </h1>
      <p>The business is unavailable or you do not have access.</p>
      <Link href="/businesses" className="text-link">
        Return to your businesses →
      </Link>
    </main>
  );
}
