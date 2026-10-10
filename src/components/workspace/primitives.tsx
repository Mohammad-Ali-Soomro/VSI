import Link from "next/link";
import type { AuditEvent } from "@/lib/supabase/database.types";
export function StatusLabel({ children }: { children: React.ReactNode }) {
  return <span className="ws-status">{children}</span>;
}
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="ws-page-header">
      <div>
        <p className="ws-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="ws-description">{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Topology() {
  return (
    <svg
      className="ws-topology"
      viewBox="0 0 440 190"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M20 95H115Q140 95 140 65V40H290V95H420M140 95V150H290V95M140 95H290"
        stroke="currentColor"
      />
      <circle
        cx="140"
        cy="95"
        r="23"
        fill="var(--accent)"
        stroke="currentColor"
      />
      <path d="m132 95 6 6 11-13" stroke="currentColor" />
      <rect
        x="275"
        y="80"
        width="30"
        height="30"
        rx="5"
        fill="var(--canvas)"
        stroke="currentColor"
      />
      <circle cx="20" cy="95" r="5" fill="currentColor" />
      <circle cx="420" cy="95" r="5" fill="currentColor" />
      <path d="M50 175H390M50 15H390" stroke="currentColor" opacity=".12" />
    </svg>
  );
}
export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="ws-empty">
      <Topology />
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </section>
  );
}
export function ActivityRow({ event }: { event: AuditEvent }) {
  return (
    <li className="ws-activity">
      <span className="ws-event-dot" />
      <div>
        <strong>
          {event.entity_type === "discovery_sessions"
            ? "Discovery session"
            : event.entity_type === "discovery_answers"
              ? "Discovery answer"
              : event.entity_type === "tenants"
                ? "Business"
                : event.entity_type === "memberships"
                  ? "Membership"
                  : "Profile"}{" "}
          {event.action === "insert" ? "created" : "updated"}
        </strong>
        <p>
          {event.outcome} &middot;{" "}
          {event.actor_kind === "user"
            ? "Authenticated member"
            : "Database operation"}
        </p>
        <details>
          <summary>Event details</summary>
          <p>Event {event.id}</p>
          <p>Request {event.request_id}</p>
        </details>
      </div>
      <time dateTime={event.occurred_at}>
        {new Date(event.occurred_at)
          .toISOString()
          .slice(0, 16)
          .replace("T", " ")}{" "}
        UTC
      </time>
    </li>
  );
}
export function PageSkeleton() {
  return (
    <div className="ws-content" role="status" aria-label="Loading workspace">
      <div className="ws-skeleton" />
      <div className="ws-skeleton tall" />
      <p>Loading your workspace...</p>
    </div>
  );
}
export function Unavailable() {
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow="Access"
        title="Business unavailable."
        description="This business is unavailable or you do not have access. No business details have been displayed."
      />
      <Link className="button button-primary" href="/app">
        Back to your businesses
      </Link>
    </div>
  );
}
