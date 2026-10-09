export default function Loading() {
  return (
    <main id="main" className="container loading-state" aria-busy="true">
      <p className="eyebrow" role="status">
        Preparing your view…
      </p>
      <div className="loading-line" />
      <div className="loading-line short" />
    </main>
  );
}
