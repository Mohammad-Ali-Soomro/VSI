"use client";
import Link from "next/link";
import { useState } from "react";
import { ShieldCheck, ArrowRight, RefreshCw } from "lucide-react";
import type { GovernanceState } from "@/lib/governance/server";
import {
  categories,
  profiles,
  sensitivities,
  policySchema,
  payloadSchema,
  type ActionRow,
  type PolicyRule,
  type Payload,
} from "@/lib/governance/model";
import { Modal } from "./shell";

const label = (s: string) => s.replaceAll("_", " ");
const time = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC"
    : "Not submitted";
const defaults = (): PolicyRule => ({
  schema_version: "policy.v1",
  category: "internal_handoff",
  capability: "simulate_connector",
  profile: "Assist",
  destinations: [],
  max_amount_minor: null,
  currency: "USD",
  required_evidence: ["reviewed_brief"],
  min_sources: 1,
  min_confidence: 0.8,
  max_sensitivity: "internal",
  utc_start_hour: 0,
  utc_end_hour: 24,
  owner_role: "owner",
  approver_role: "owner",
  separation_of_duties: true,
  expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
  approval_minutes: 60,
  escalation_minutes: 30,
  fallback: "escalate_to_owner",
  requires_human: true,
  intent_note: "",
});
type Send = (data: unknown) => Promise<boolean>;
export function ApprovalWorkbench({ initial }: { initial: GovernanceState }) {
  const [state, setState] = useState(initial),
    [selected, setSelected] = useState(initial.actions[0]?.id ?? ""),
    [tab, setTab] = useState("inbox"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [policy, setPolicy] = useState<PolicyRule | null>(null),
    [draft, setDraft] = useState<ActionRow | "new" | null>(null),
    [decision, setDecision] = useState<string | null>(null),
    [note, setNote] = useState("");
  const api = `/api/businesses/${state.tenantId}/governance`,
    base = `/app/businesses/${state.tenantId}`;
  const writer = ["owner", "operator"].includes(state.role),
    admin = ["owner", "admin"].includes(state.role);
  const a = state.actions.find((a) => a.id === selected),
    previous = state.actions.find((p) => p.id === a?.previous_id);
  async function request(data?: unknown) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        api,
        data
          ? {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(data),
            }
          : { cache: "no-store" },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          body.error?.details?.join(" · ") ||
            body.error?.message ||
            "Could not save. Refresh and retry.",
        );
      setState(body.data);
      setNotice(data ? "Saved and audited." : "Up to date.");
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save. Refresh and retry.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  const latest = categories.flatMap((c) => {
    const p = state.policies.find((p) => p.category === c);
    return p ? [p] : [];
  });
  function decide(operation: string) {
    setNote("");
    setDecision(operation);
  }
  return (
    <div className="ws-content gov-page">
      <header className="gov-heading">
        <div>
          <p className="gov-eyebrow">Authority / human review</p>
          <h1>Decide with the whole picture.</h1>
          <p>
            Exact actions. Explicit boundaries. A human decision you can trace.
          </p>
        </div>
        <ShieldCheck size={38} aria-hidden="true" />
      </header>
      <div className="gov-banner">
        <strong>Simulation only</strong>
        <span>
          Approval permits a recorded rehearsal. Real sends, payments,
          publishing and other external effects remain disabled.
        </span>
      </div>
      <div className="gov-toolbar">
        <div className="gov-tabs" aria-label="Approval views">
          <button
            aria-pressed={tab === "inbox"}
            onClick={() => setTab("inbox")}
          >
            Approval inbox
          </button>
          <button
            aria-pressed={tab === "policies"}
            onClick={() => setTab("policies")}
          >
            Authority policies
          </button>
        </div>
        <button
          className="button button-secondary"
          disabled={busy}
          onClick={() => request()}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>
      {error && (
        <p role="alert" className="gov-error">
          {error}{" "}
          <button onClick={() => request()} disabled={busy}>
            Refresh current state
          </button>
        </p>
      )}
      <p className="gov-notice" role="status">
        {busy ? "Checking authority and saving…" : notice}
      </p>
      {tab === "policies" ? (
        <section aria-label="Authority policies">
          <div className="gov-section-heading">
            <div>
              <h2>Permission is specific.</h2>
              <p>
                No configured rule means deny. A new policy revision invalidates
                pending approvals in its category.
              </p>
            </div>
            {admin && (
              <button
                className="button button-primary"
                onClick={() => setPolicy(defaults())}
              >
                New policy
              </button>
            )}
          </div>
          {!latest.length && (
            <div className="gov-empty">
              <h3>No authority has been granted.</h3>
              <p>
                An owner or admin must explicitly configure a category,
                destination and reviewer. Membership alone does not authorize an
                action.
              </p>
            </div>
          )}
          {latest.map((p) => (
            <article className="gov-policy-row" key={p.id}>
              <div>
                <h3>{label(p.category)}</h3>
                <p>
                  {p.content.profile} · version {p.version} ·{" "}
                  {p.content.approver_role} review
                </p>
                <p>{p.content.destinations.join(", ")}</p>
                <small>Expires {time(p.content.expires_at)}</small>
              </div>
              {admin && (
                <button
                  className="button button-secondary"
                  onClick={() => setPolicy(p.content)}
                >
                  Revise policy
                </button>
              )}
              <details>
                <summary>History &amp; constraints</summary>
                {state.policies
                  .filter((v) => v.category === p.category)
                  .map((v) => (
                    <div key={v.id}>
                      <strong>Version {v.version}</strong>
                      <p>
                        {time(v.created_at)} · {v.content.profile} ·{" "}
                        {v.content.separation_of_duties
                          ? "Separate reviewer required"
                          : "Self-review explicitly permitted"}
                      </p>
                      <p>
                        Evidence: {v.content.required_evidence.join(", ")} ·
                        confidence ≥ {v.content.min_confidence} ·{" "}
                        {v.content.utc_start_hour}–{v.content.utc_end_hour} UTC
                      </p>
                      <code>{v.hash}</code>
                    </div>
                  ))}
              </details>
            </article>
          ))}
        </section>
      ) : (
        <>
          <div className="gov-section-heading">
            <div>
              <h2>Actions awaiting judgment</h2>
              <p>
                Review content, source evidence and policy before making a
                decision.
              </p>
            </div>
            {writer && (
              <button
                className="button button-primary"
                disabled={!state.runs.length}
                onClick={() => setDraft("new")}
              >
                Prepare action request
              </button>
            )}
          </div>
          {!state.actions.length && (
            <div className="gov-empty">
              <span className="gov-orbit" aria-hidden="true">
                ◎
              </span>
              <h3>Nothing is waiting for your signature.</h3>
              <p>
                Run a reviewed workflow to its approval or simulated connector
                step, then prepare an exact action request here.
              </p>
              <Link href={base + "/operations"}>
                Open Operations <ArrowRight size={16} />
              </Link>
            </div>
          )}
          {!!state.actions.length && (
            <div className="gov-split">
              <section className="gov-inbox" aria-label="Requests">
                <table>
                  <thead>
                    <tr>
                      <th>Priority / request</th>
                      <th>Recipient / workflow</th>
                      <th>Risk / state</th>
                      <th>Deadline / reviewer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.actions.map((x) => (
                      <tr key={x.id} data-selected={selected === x.id}>
                        <td>
                          <small>
                            {x.escalated_at
                              ? "Escalated"
                              : x.status === "submitted"
                                ? "Review needed"
                                : "Recorded"}
                          </small>
                          <button
                            className="gov-select"
                            aria-pressed={selected === x.id}
                            onClick={() => setSelected(x.id)}
                          >
                            {x.payload.title}
                          </button>
                          <small>
                            {label(x.payload.category)} · v{x.version}
                          </small>
                        </td>
                        <td>
                          {x.payload.destination}
                          <small>Run {x.run_id.slice(0, 8)}</small>
                        </td>
                        <td>
                          {label(x.payload.sensitivity)}
                          <small>{label(x.status)}</small>
                        </td>
                        <td>
                          {time(x.expires_at)}
                          <small>
                            {state.members.find(
                              (m) => m.user_id === x.reviewer_id,
                            )?.role ?? "Unavailable"}{" "}
                            · {x.reviewer_id.slice(0, 8)}
                          </small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              {a && (
                <aside className="gov-inspector" aria-label="Action inspector">
                  <p className="gov-eyebrow">
                    Exact action / version {a.version}
                  </p>
                  <h2>{a.payload.title}</h2>
                  <p className="gov-state">
                    {label(a.status)} · {label(a.payload.category)}
                  </p>
                  <dl>
                    <dt>Recipient</dt>
                    <dd>{a.payload.destination}</dd>
                    <dt>Reviewer</dt>
                    <dd>
                      {a.reviewer_id === state.userId ? "You" : a.reviewer_id}
                    </dd>
                    <dt>Value</dt>
                    <dd>
                      {a.payload.amount_minor === null
                        ? "No monetary value"
                        : `${a.payload.amount_minor} ${a.payload.currency} minor units`}
                    </dd>
                    <dt>Deadline</dt>
                    <dd>{time(a.expires_at)}</dd>
                  </dl>
                  <Link href={base + "/operations?run=" + a.run_id}>
                    Inspect originating workflow
                  </Link>
                  <section>
                    <h3>Canonical payload</h3>
                    <p className="gov-payload">{a.payload.body}</p>
                    <details>
                      <summary>Payload hash &amp; policy snapshot</summary>
                      <code>{a.payload_hash}</code>
                      <p>
                        {a.policy_snapshot
                          ? `${a.policy_snapshot.profile} · ${a.policy_snapshot.approver_role} review`
                          : "Policy binds at submission."}
                      </p>
                      <code>{a.policy_hash}</code>
                    </details>
                  </section>
                  {previous && (
                    <section>
                      <h3>Changes from version {previous.version}</h3>
                      {(
                        [
                          "title",
                          "category",
                          "capability",
                          "schema_version",
                          "destination",
                          "body",
                          "amount_minor",
                          "sensitivity",
                          "currency",
                        ] as const
                      )
                        .filter((k) => previous.payload[k] !== a.payload[k])
                        .map((k) => (
                          <div className="gov-diff" key={k}>
                            <strong>{label(k)}</strong>
                            <del>{String(previous.payload[k] ?? "None")}</del>
                            <ins>{String(a.payload[k] ?? "None")}</ins>
                          </div>
                        ))}
                      {JSON.stringify(previous.payload.evidence) !==
                        JSON.stringify(a.payload.evidence) && (
                        <details>
                          <summary>
                            Evidence changed · inspect previous sources
                          </summary>
                          {previous.payload.evidence.map((e, i) => (
                            <div className="gov-evidence" key={i}>
                              <strong>{e.requirement}</strong>
                              <p>{e.summary}</p>
                              <p>{e.citation}</p>
                              <small>
                                {label(e.source_type)} · claimed confidence{" "}
                                {e.confidence}
                              </small>
                              <code>{e.id}</code>
                            </div>
                          ))}
                          <p>
                            Compare with the current evidence and source IDs
                            below.
                          </p>
                        </details>
                      )}
                      {previous.reviewer_id !== a.reviewer_id && (
                        <div className="gov-diff">
                          <strong>Eligible reviewer</strong>
                          <del>{previous.reviewer_id}</del>
                          <ins>{a.reviewer_id}</ins>
                        </div>
                      )}
                      <p>Previous approval cannot authorize this version.</p>
                    </section>
                  )}
                  <section>
                    <h3>Evidence &amp; citations</h3>
                    {a.payload.evidence.map((e, i) => (
                      <div className="gov-evidence" key={i}>
                        <strong>{e.requirement}</strong>
                        <p>{e.summary}</p>
                        <small>
                          {label(e.source_type)} · claimed confidence{" "}
                          {e.confidence}
                        </small>
                        <p>{e.citation}</p>
                        <details>
                          <summary>Source identifier</summary>
                          <code>{e.id}</code>
                        </details>
                      </div>
                    ))}
                    <small>
                      Human attestations are claims, not independently verified
                      sources.
                    </small>
                  </section>
                  <section>
                    <h3>Policy check now</h3>
                    {state.reasons[a.id]?.length ? (
                      <ul>
                        {state.reasons[a.id].map((r) => (
                          <li key={r}>{label(r)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>
                        Current rule checks pass. The server checks again at
                        decision and execution.
                      </p>
                    )}
                  </section>
                  <div className="gov-actions">
                    {writer && a.status === "draft" && (
                      <button
                        className="button button-primary"
                        disabled={busy}
                        onClick={() => decide("submit")}
                      >
                        Submit for review
                      </button>
                    )}
                    {a.status === "submitted" &&
                      a.reviewer_id === state.userId &&
                      ["owner", "approver"].includes(state.role) && (
                        <>
                          <button
                            className="button button-primary"
                            onClick={() => decide("approve")}
                          >
                            Approve simulation
                          </button>
                          <button
                            className="button button-secondary"
                            onClick={() => decide("needs_changes")}
                          >
                            Request changes
                          </button>
                          <button
                            className="button button-secondary"
                            onClick={() => decide("reject")}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    {writer && a.status === "approved" && (
                      <button
                        className="button button-primary"
                        onClick={() => decide("execute")}
                      >
                        Execute simulation
                      </button>
                    )}
                    {writer &&
                      !["executed_simulated", "execution_failed"].includes(
                        a.status,
                      ) && (
                        <button
                          className="button button-secondary"
                          onClick={() => setDraft(a)}
                        >
                          Revise as new version
                        </button>
                      )}
                    {writer &&
                      [
                        "draft",
                        "submitted",
                        "approved",
                        "needs_changes",
                      ].includes(a.status) && (
                        <button
                          className="button button-secondary"
                          onClick={() => decide("cancel")}
                        >
                          Cancel request
                        </button>
                      )}
                  </div>
                  {a.status === "submitted" &&
                    a.reviewer_id !== state.userId && (
                      <p>
                        Waiting for the designated reviewer. Your role does not
                        substitute for their authority.
                      </p>
                    )}
                  {state.receipts
                    .filter((r) => r.action_id === a.id)
                    .map((r) => (
                      <div className="gov-banner" key={r.id}>
                        <strong>SIMULATED receipt</strong>
                        <p>No external effect · {time(r.created_at)}</p>
                        <code>{a.payload_hash}</code>
                      </div>
                    ))}
                  <section>
                    <h3>Decision timeline</h3>
                    <ol className="gov-timeline">
                      {state.events
                        .filter((e) =>
                          state.actions.some(
                            (x) =>
                              x.family_id === a.family_id &&
                              x.id === e.action_id,
                          ),
                        )
                        .map((e) => (
                          <li key={e.id}>
                            <strong>{label(e.operation)}</strong>
                            <p>{label(e.reason)}</p>
                            {e.note && <p>{e.note}</p>}
                            <small>
                              {time(e.created_at)} ·{" "}
                              {e.actor_id?.slice(0, 8) ?? "System"}
                            </small>
                          </li>
                        ))}
                    </ol>
                  </section>
                </aside>
              )}
            </div>
          )}
        </>
      )}
      <details className="gov-history">
        <summary>
          Workspace governance activity ({state.events.length} recent events)
        </summary>
        <ol className="gov-timeline">
          {state.events.map((e) => (
            <li key={e.id}>
              <strong>
                {label(e.operation)} · {label(e.reason)}
              </strong>
              <p>{e.note}</p>
              <small>{time(e.created_at)}</small>
            </li>
          ))}
        </ol>
      </details>
      {policy && (
        <Modal
          title="Configure authority policy"
          onClose={() => !busy && setPolicy(null)}
        >
          {error && (
            <p role="alert" className="gov-error">
              {error}
            </p>
          )}
          <PolicyForm
            initial={policy}
            busy={busy}
            send={async (content) => {
              const ok = await request({
                operation: "policy",
                requestId: crypto.randomUUID(),
                content,
                expectedVersion:
                  state.policies.find((p) => p.category === content.category)
                    ?.version ?? 0,
                note: "Explicit guided policy configuration by workspace administrator.",
              });
              if (ok) setPolicy(null);
              return ok;
            }}
          />
        </Modal>
      )}
      {draft && (
        <Modal
          title={
            draft === "new"
              ? "Prepare exact action"
              : "Revise action · new immutable version"
          }
          onClose={() => !busy && setDraft(null)}
        >
          {error && (
            <p role="alert" className="gov-error">
              {error}
            </p>
          )}
          <ActionForm
            state={state}
            prior={draft === "new" ? null : draft}
            busy={busy}
            send={async (data) => {
              const ok = await request(data);
              if (ok) {
                setDraft(null);
                if (typeof data === "object" && data && "requestId" in data)
                  setSelected(String(data.requestId));
              }
              return ok;
            }}
          />
        </Modal>
      )}
      {decision && a && (
        <Modal
          title={label(decision) + " · simulation only"}
          onClose={() => !busy && setDecision(null)}
        >
          <form
            className="gov-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await request({
                  operation: decision,
                  id: a.id,
                  revision: a.revision,
                  note,
                })
              )
                setDecision(null);
            }}
          >
            <p>
              You are deciding version {a.version} for{" "}
              <strong>{a.payload.destination}</strong>. A stale or changed
              request will be denied.
            </p>
            <label>
              Decision explanation
              <textarea
                required
                minLength={5}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="gov-error">
                {error}
              </p>
            )}
            <button
              className="button button-primary"
              disabled={busy || note.trim().length < 5}
            >
              {busy ? "Saving…" : "Confirm " + label(decision)}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function PolicyForm({
  initial,
  busy,
  send,
}: {
  initial: PolicyRule;
  busy: boolean;
  send: (p: PolicyRule) => Promise<boolean>;
}) {
  const [p, set] = useState(initial),
    [dest, setDest] = useState(initial.destinations.join("\n")),
    [proof, setProof] = useState(initial.required_evidence.join("\n")),
    [error, setError] = useState("");
  const update = <K extends keyof PolicyRule>(key: K, value: PolicyRule[K]) =>
    set((v) => ({ ...v, [key]: value }));
  return (
    <form
      className="gov-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const parsed = policySchema.safeParse({
          ...p,
          destinations: dest.split("\n").filter(Boolean),
          required_evidence: proof.split("\n").filter(Boolean),
        });
        if (!parsed.success) {
          setError(parsed.error.issues.map((i) => i.message).join(" · "));
          return;
        }
        if (!(await send(parsed.data)))
          setError(
            "Policy was not saved. Review the error in the workbench and retry.",
          );
      }}
    >
      <p>
        All profiles remain simulation-only. Observe and Assist cannot submit
        executable actions. Higher-risk categories require a separate reviewer.
      </p>
      <div className="gov-fields">
        <label>
          Action category
          <select
            value={p.category}
            onChange={(e) =>
              update("category", e.target.value as PolicyRule["category"])
            }
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Participation profile
          <select
            value={p.profile}
            onChange={(e) =>
              update("profile", e.target.value as PolicyRule["profile"])
            }
          >
            {profiles.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Exact destinations · one per line
        <textarea
          required
          value={dest}
          onChange={(e) => setDest(e.target.value)}
          placeholder="partner@example.test"
        />
      </label>
      <label>
        Required evidence labels · one per line
        <textarea
          required
          value={proof}
          onChange={(e) => setProof(e.target.value)}
        />
      </label>
      <div className="gov-fields">
        <label>
          Maximum value · minor units (blank = none)
          <input
            type="number"
            min="0"
            max="1000000000"
            value={p.max_amount_minor ?? ""}
            onChange={(e) =>
              update(
                "max_amount_minor",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </label>
        <label>
          Currency
          <select
            value={p.currency}
            onChange={(e) =>
              update("currency", e.target.value as PolicyRule["currency"])
            }
          >
            {["USD", "GBP", "EUR", "PKR"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Minimum source count
          <input
            type="number"
            min="1"
            max="20"
            value={p.min_sources}
            onChange={(e) => update("min_sources", Number(e.target.value))}
          />
        </label>
        <label>
          Minimum claimed confidence · 0 to 1
          <input
            type="number"
            min="0"
            max="1"
            step="0.05"
            value={p.min_confidence}
            onChange={(e) => update("min_confidence", Number(e.target.value))}
          />
        </label>
        <label>
          Maximum sensitivity
          <select
            value={p.max_sensitivity}
            onChange={(e) =>
              update(
                "max_sensitivity",
                e.target.value as PolicyRule["max_sensitivity"],
              )
            }
          >
            {sensitivities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Eligible reviewer role
          <select
            value={p.approver_role}
            onChange={(e) =>
              update("approver_role", e.target.value as "owner" | "approver")
            }
          >
            <option>owner</option>
            <option>approver</option>
          </select>
        </label>
        <label>
          Allowed UTC start hour
          <input
            type="number"
            min="0"
            max="23"
            value={p.utc_start_hour}
            onChange={(e) => update("utc_start_hour", Number(e.target.value))}
          />
        </label>
        <label>
          Allowed UTC end hour
          <input
            type="number"
            min="1"
            max="24"
            value={p.utc_end_hour}
            onChange={(e) => update("utc_end_hour", Number(e.target.value))}
          />
        </label>
        <label>
          Approval lifetime · minutes
          <input
            type="number"
            min="1"
            max="1440"
            value={p.approval_minutes}
            onChange={(e) => update("approval_minutes", Number(e.target.value))}
          />
        </label>
        <label>
          Escalate after · minutes
          <input
            type="number"
            min="1"
            max="1440"
            value={p.escalation_minutes}
            onChange={(e) =>
              update("escalation_minutes", Number(e.target.value))
            }
          />
        </label>
        <label>
          Policy expires · UTC
          <input
            type="datetime-local"
            required
            value={p.expires_at.slice(0, 16)}
            onChange={(e) => {
              if (e.target.value)
                update(
                  "expires_at",
                  new Date(e.target.value + "Z").toISOString(),
                );
            }}
          />
        </label>
        <label>
          Escalation fallback
          <select
            value={p.fallback}
            onChange={(e) =>
              update("fallback", e.target.value as PolicyRule["fallback"])
            }
          >
            <option value="deny">Deny</option>
            <option value="escalate_to_owner">Flag for owner</option>
          </select>
        </label>
      </div>
      <label className="gov-check">
        <input
          type="checkbox"
          checked={p.separation_of_duties}
          onChange={(e) => update("separation_of_duties", e.target.checked)}
        />
        Requester must not approve their own action
      </label>
      <label>
        Involvement preference · intent only
        <textarea
          maxLength={1000}
          value={p.intent_note}
          onChange={(e) => update("intent_note", e.target.value)}
          placeholder="e.g. I prefer to review 80% of proposals"
        />
      </label>
      <p>
        Accountable role: owner. Capability: simulated connector only. Deadlines
        are checked on refresh and commands; no unattended notifications.
      </p>
      {error && (
        <p role="alert" className="gov-error">
          {error}
        </p>
      )}
      <button className="button button-primary" disabled={busy}>
        {busy ? "Saving…" : "Save policy version"}
      </button>
    </form>
  );
}

function ActionForm({
  state,
  prior,
  busy,
  send,
}: {
  state: GovernanceState;
  prior: ActionRow | null;
  busy: boolean;
  send: Send;
}) {
  const [id] = useState(() => crypto.randomUUID()),
    [run, setRun] = useState(prior?.run_id ?? state.runs[0]?.id ?? ""),
    [reviewer, setReviewer] = useState(
      prior?.reviewer_id ??
        state.members.find((m) => m.role === "owner")?.user_id ??
        "",
    ),
    [error, setError] = useState(""),
    [note, setNote] = useState("");
  const [p, set] = useState<Payload>(
    prior?.payload ?? {
      schema_version: "action.v1",
      category: "internal_handoff",
      capability: "simulate_connector",
      title: "",
      destination: "",
      body: "",
      amount_minor: null,
      currency: "USD",
      sensitivity: "internal",
      evidence: [
        {
          id: crypto.randomUUID(),
          requirement: "reviewed_brief",
          source_type: "human_attestation",
          citation: "Human review of the simulation brief",
          summary: "",
          confidence: 0.8,
        },
      ],
    },
  );
  const update = <K extends keyof Payload>(k: K, v: Payload[K]) =>
    set((p) => ({ ...p, [k]: v }));
  return (
    <form
      className="gov-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const parsed = payloadSchema.safeParse(p);
        if (!parsed.success) {
          setError(parsed.error.issues.map((i) => i.message).join(" · "));
          return;
        }
        if (
          !(await send({
            operation: "create",
            requestId: id,
            runId: run,
            reviewerId: reviewer,
            payload: parsed.data,
            previousId: prior?.id ?? null,
            note,
          }))
        )
          setError(
            "Could not save this version. Close the dialog and refresh before retrying.",
          );
      }}
    >
      <p>
        The exact payload is frozen when saved. Editing creates a new version
        and invalidates previous authority.
      </p>
      <label>
        Originating workflow run
        <select
          required
          value={run}
          disabled={!!prior}
          onChange={(e) => setRun(e.target.value)}
        >
          {state.runs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.graph.name} · {r.id.slice(0, 8)} · {r.status}
            </option>
          ))}
        </select>
      </label>
      <div className="gov-fields">
        <label>
          Action category
          <select
            value={p.category}
            onChange={(e) =>
              update("category", e.target.value as Payload["category"])
            }
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Designated reviewer
          <select
            required
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
          >
            {state.members
              .filter((m) => ["owner", "approver"].includes(m.role))
              .map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.user_id === state.userId ? "You" : m.user_id.slice(0, 8)} ·{" "}
                  {m.role}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label>
        Request title
        <input
          required
          minLength={3}
          maxLength={150}
          value={p.title}
          onChange={(e) => update("title", e.target.value)}
        />
      </label>
      <label>
        Exact recipient or destination
        <input
          required
          minLength={3}
          maxLength={250}
          value={p.destination}
          onChange={(e) => update("destination", e.target.value)}
          placeholder="partner@example.test"
        />
      </label>
      <label>
        Exact action content
        <textarea
          required
          minLength={5}
          maxLength={8000}
          value={p.body}
          onChange={(e) => update("body", e.target.value)}
          rows={5}
        />
      </label>
      <div className="gov-fields">
        <label>
          Value · minor units (blank = none)
          <input
            type="number"
            min="0"
            value={p.amount_minor ?? ""}
            onChange={(e) =>
              update(
                "amount_minor",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </label>
        <label>
          Currency
          <select
            value={p.currency}
            onChange={(e) =>
              update("currency", e.target.value as Payload["currency"])
            }
          >
            {["USD", "GBP", "EUR", "PKR"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Sensitivity
          <select
            value={p.sensitivity}
            onChange={(e) =>
              update("sensitivity", e.target.value as Payload["sensitivity"])
            }
          >
            {sensitivities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <h3>Supporting evidence</h3>
      {p.evidence.map((e, i) => (
        <fieldset key={i}>
          <legend>Source {i + 1}</legend>
          <label>
            Requirement label
            <input
              required
              value={e.requirement}
              onChange={(v) =>
                update(
                  "evidence",
                  p.evidence.map((x, j) =>
                    j === i ? { ...x, requirement: v.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            Source
            <select
              value={e.source_type === "human_attestation" ? "human" : e.id}
              onChange={(v) => {
                const step = state.steps.find((s) => s.id === v.target.value);
                update(
                  "evidence",
                  p.evidence.map((x, j) =>
                    j === i
                      ? {
                          ...x,
                          id: step?.id ?? crypto.randomUUID(),
                          source_type: step
                            ? "simulation_step"
                            : "human_attestation",
                          citation: step
                            ? `Run ${run} / step ${step.node_id}`
                            : "Human attestation",
                        }
                      : x,
                  ),
                );
              }}
            >
              <option value="human">
                Human attestation · unverified claim
              </option>
              {state.steps
                .filter((s) => s.run_id === run)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    Completed simulation step: {s.node_id}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Citation
            <input
              required
              maxLength={500}
              value={e.citation}
              onChange={(v) =>
                update(
                  "evidence",
                  p.evidence.map((x, j) =>
                    j === i ? { ...x, citation: v.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            Evidence summary
            <textarea
              required
              minLength={5}
              maxLength={1000}
              value={e.summary}
              onChange={(v) =>
                update(
                  "evidence",
                  p.evidence.map((x, j) =>
                    j === i ? { ...x, summary: v.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label>
            Claimed confidence · 0 to 1
            <input
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={e.confidence}
              onChange={(v) =>
                update(
                  "evidence",
                  p.evidence.map((x, j) =>
                    j === i ? { ...x, confidence: Number(v.target.value) } : x,
                  ),
                )
              }
            />
          </label>
          {p.evidence.length > 1 && (
            <button
              type="button"
              onClick={() =>
                update(
                  "evidence",
                  p.evidence.filter((_, j) => j !== i),
                )
              }
            >
              Remove source {i + 1}
            </button>
          )}
        </fieldset>
      ))}
      {p.evidence.length < 20 && (
        <button
          type="button"
          className="button button-secondary"
          onClick={() =>
            update("evidence", [
              ...p.evidence,
              {
                id: crypto.randomUUID(),
                requirement: "",
                source_type: "human_attestation",
                citation: "Human attestation",
                summary: "",
                confidence: 0,
              },
            ])
          }
        >
          Add evidence
        </button>
      )}
      <label>
        Why this action or revision?
        <textarea
          required
          minLength={5}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="gov-error">
          {error}
        </p>
      )}
      <button className="button button-primary" disabled={busy || !run}>
        {busy ? "Saving…" : "Save immutable draft"}
      </button>
    </form>
  );
}
