// Local-only scheduler. Run alongside Next.js; no production scheduler is configured.
const watch = process.argv.includes("--watch");
const secret = process.env.CRON_SECRET;
if (!secret || secret.length < 32) {
  console.error("Cleanup setup required: CRON_SECRET");
  process.exit(2);
}
const origin = new URL(process.env.APP_ORIGIN || "http://localhost:3000");
if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) {
  console.error("Local scheduler requires a localhost APP_ORIGIN");
  process.exit(2);
}
async function tick() {
  try {
    const result = await fetch(new URL("/api/internal/sop-cleanup", origin), {
      method: "POST",
      headers: { authorization: "Bearer " + secret },
      signal: AbortSignal.timeout(60000),
    });
    if (!result.ok) throw new Error("CLEANUP_UNAVAILABLE");
    const body = await result.json();
    console.log(JSON.stringify({ event: "sop_cleanup_tick", ...body.data }));
    return true;
  } catch {
    console.error(
      JSON.stringify({ event: "sop_cleanup_tick", code: "RETRY_NEXT_TICK" }),
    );
    return false;
  }
}
if (watch) {
  console.log(
    "Local SOP cleanup scheduler: every 60 seconds; keep running alongside the app.",
  );
  await tick();
  setInterval(tick, 60000);
} else if (!(await tick())) process.exitCode = 1;
