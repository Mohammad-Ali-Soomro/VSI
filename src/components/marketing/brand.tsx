import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="VSI home">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M4 6h7l7 21 7-21h7L21 32h-6Z" fill="currentColor" />
        <path d="M14 6h8l-4 11Z" fill="currentColor" />
      </svg>
      <span>
        vsi<span className="brand-period">.</span>
      </span>
    </Link>
  );
}
