export default function Loading() {
  return (
    <main id="main" className="loading-state" aria-busy="true">
      <p role="status" className="eyebrow">
        Checking your business access…
      </p>
      <div className="loading-line" />
    </main>
  );
}
