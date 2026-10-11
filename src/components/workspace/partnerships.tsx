"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "./shell";
import {
  demoTarget,
  parseTargetsCsv,
  type PartnershipState,
  type BriefContent,
} from "@/lib/partnerships/model";

const date = (v: string) => new Date(v).toLocaleString();
export function PartnershipWorkbench({
  initial,
  selectedId,
}: {
  initial: PartnershipState;
  selectedId?: string;
}) {
  const [state, setState] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState<"import" | "evidence" | "brief" | null>(null),
    [search, setSearch] = useState(""),
    [csv, setCsv] = useState(""),
    [body, setBody] = useState(
      "Hello, we would like to explore a potential referral partnership. This is a synthetic draft for internal review only.",
    ),
    [destination, setDestination] = useState(
      "partnerships@harbor-partners.example",
    ),
    [content, setContent] = useState<BriefContent | null>(null),
    [reviewer, setReviewer] = useState(
      initial.members.find((m) => m.role === "owner")?.user_id ?? "",
    ),
    [workflow, setWorkflow] = useState(initial.workflows[0]?.id ?? "");
  const router = useRouter(),
    base = "/app/businesses/" + state.tenantId,
    endpoint = "/api/businesses/" + state.tenantId + "/partnerships";
  const writable = ["owner", "operator"].includes(state.role),
    o = state.opportunities.find((x) => x.id === selectedId),
    a = state.accounts.find((x) => x.id === o?.account_id),
    briefs = state.briefs.filter((x) => x.opportunity_id === o?.id),
    claims = state.claims.filter((x) => x.opportunity_id === o?.id);
  async function act(command: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: crypto.randomUUID(), ...command }),
      });
      const j = await r.json();
      if (!r.ok)
        throw new Error(
          [j.error?.message, ...(j.error?.details ?? [])].join(" "),
        );
      setState(j.data.state);
      setNotice("Saved to this business. External actions remain disabled.");
      if (j.data.workflowId)
        router.push(base + "/workflows?workflow=" + j.data.workflowId);
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to save. Reload and retry.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(endpoint);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message);
      setState(j.data);
      setNotice("Refreshed persisted records.");
    } catch {
      setError("Unable to refresh. Check your session and retry.");
    } finally {
      setBusy(false);
    }
  }
  function exportSummary() {
    const data = {
      schema_version: "partnership-export.v1",
      external_execution: "disabled",
      ...state,
      accounts: state.accounts.map((x) => ({ name: x.name, domain: x.domain })),
      members: [],
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const el = document.createElement("a");
    el.href = url;
    el.download = "partnerships-private-review.json";
    el.click();
    URL.revokeObjectURL(url);
  }
  const rows = state.opportunities.filter((x) =>
    state.accounts
      .find((a) => a.id === x.account_id)
      ?.name.toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div className="ws-content pp-workbench">
      <div className="pp-heading">
        <div>
          <p className="eyebrow">VENTURE CONFIGURATION / V1 DEFAULTS</p>
          <h1>{a?.name ?? "Commercial partnerships"}</h1>
          <p>
            {a
              ? "An evidence-led account dossier. Every decision has a source and an owner."
              : "From a qualified target to a reviewed partnership. One governed operating kernel."}
          </p>
        </div>
        <div className="pp-actions">
          <button
            className="button button-secondary"
            disabled={busy}
            onClick={refresh}
          >
            Refresh records
          </button>
          {writable && (
            <button
              className="button button-primary"
              onClick={() => setModal("import")}
            >
              Add target
            </button>
          )}
        </div>
      </div>
      <p className="pp-banner">
        <strong>Simulation only.</strong> V1 stages are proposed defaults.
        Research fixtures are fictional; approved outreach never sends a
        message.
      </p>
      <div aria-live="polite" role="status">
        {busy ? "Saving…" : notice}
      </div>
      {error && (
        <p role="alert" className="pp-error">
          {error}
        </p>
      )}
      <nav className="pp-tabs" aria-label="Partnership views">
        <Link href={base + "/partnerships"}>Pipeline</Link>
        <a href="#tasks">Human task queue</a>
        <Link href={base + "/approvals"}>Approval workbench</Link>
        <button onClick={exportSummary}>Export private review data</button>
      </nav>
      {!o && (
        <>
          <dl className="pp-metrics">
            <div>
              <dt>Targets</dt>
              <dd>{state.metrics.opportunities}</dd>
            </div>
            <div>
              <dt>Ever qualified</dt>
              <dd>{state.metrics.qualified}</dd>
            </div>
            <div>
              <dt>Overdue tasks</dt>
              <dd>{state.metrics.overdue}</dd>
            </div>
            <div>
              <dt>Follow-ups completed</dt>
              <dd>{state.metrics.completed_followups}</dd>
            </div>
            <div>
              <dt>Exceptions</dt>
              <dd>{state.metrics.exceptions}</dd>
            </div>
          </dl>
          <p className="pp-meta">
            Computed from persisted rows at {date(state.metrics.as_of)}.{" "}
            {state.metrics.stage_changes} stage changes. Approval turnaround
            (draft creation to approval):{" "}
            {state.metrics.approval_average_seconds === null
              ? "No approved requests yet"
              : Math.round(state.metrics.approval_average_seconds / 60) +
                " minutes average across " +
                state.metrics.approval_count +
                " decisions"}
            .
          </p>
          <label className="pp-search">
            Find an account
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search this business only"
            />
          </label>
          <div className="pp-table-wrap">
            <table>
              <caption>Partnership pipeline · V1 default stages</caption>
              <thead>
                <tr>
                  <th>Account / verified domain</th>
                  <th>Stage</th>
                  <th>Owner</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => {
                  const ac = state.accounts.find((a) => a.id === x.account_id)!;
                  return (
                    <tr key={x.id}>
                      <td>
                        <Link href={base + "/partnerships/" + x.id}>
                          {ac.name}
                        </Link>
                        <small>{ac.domain} · user-attested identity</small>
                      </td>
                      <td>
                        <span className="pp-status">
                          {x.stage.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>
                        <span title={x.owner_id}>{x.owner_id.slice(0, 8)}</span>
                      </td>
                      <td>{date(x.updated_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <div className="pp-empty">
              <h2>A considered first connection.</h2>
              <p>
                Add a test target, preserve its source, and qualify the
                opportunity before drafting outreach.
              </p>
              {writable && (
                <button
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() =>
                    act({ operation: "import", targets: [demoTarget] })
                  }
                >
                  Load synthetic target
                </button>
              )}
            </div>
          )}
          {!!state.duplicates.length && (
            <section>
              <h2>Identity review queue</h2>
              <p>
                Similar names are suggestions, not proof. Domain aliases require
                explicit human resolution.
              </p>
              {state.duplicates.map((d) => (
                <div className="pp-row" key={d.id}>
                  <div>
                    <strong>{d.target.name}</strong>
                    <p>
                      {d.target.domain} may match{" "}
                      {
                        state.accounts.find((a) => a.id === d.candidate_id)
                          ?.name
                      }
                      .
                    </p>
                  </div>
                  {writable && (
                    <div className="pp-actions">
                      <button
                        disabled={busy}
                        onClick={() =>
                          act({
                            operation: "resolve",
                            id: d.id,
                            resolution: "separate",
                            accountId: null,
                            note: "Operator reviewed domains and confirmed separate businesses.",
                          })
                        }
                      >
                        Keep separate
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          act({
                            operation: "resolve",
                            id: d.id,
                            resolution: "existing",
                            accountId: d.candidate_id,
                            note: "Operator explicitly confirmed the target is an alias of this canonical account.",
                          })
                        }
                      >
                        Confirm same account
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}
        </>
      )}
      {o && a && (
        <div className="pp-dossier">
          <section>
            <div className="pp-row">
              <div>
                <span className="pp-status">
                  {o.stage.replaceAll("_", " ")}
                </span>
                <p>
                  {a.domain} · Owner {o.owner_id.slice(0, 8)} · Revision{" "}
                  {o.revision}
                </p>
              </div>
              <button
                className="button button-secondary"
                onClick={() => setModal("evidence")}
              >
                Inspect sources & evidence
              </button>
            </div>
            {state.contacts
              .filter((c) => c.account_id === a.id)
              .map((c) => (
                <div className="pp-row" key={c.id}>
                  <div>
                    <strong>{c.name || "Operator-supplied contact"}</strong>
                    <p>{c.email}</p>
                    <small>
                      Source: {c.source_url} · {date(c.created_at)} · Unverified
                      operator input
                    </small>
                  </div>
                </div>
              ))}
            <h2>Move with evidence.</h2>
            <p>
              Research → human qualification → versioned brief → exact approval
              → simulated contact.
            </p>
            <div className="pp-actions">
              {writable && ["NEW", "RESEARCH_FAILED"].includes(o.stage) && (
                <button
                  disabled={busy}
                  className="button button-primary"
                  onClick={() =>
                    act({
                      operation: "research",
                      id: o.id,
                      revision: o.revision,
                    })
                  }
                >
                  Run controlled research
                </button>
              )}
              {writable && o.stage === "QUALIFICATION_REVIEW" && (
                <button
                  disabled={busy}
                  className="button button-primary"
                  onClick={() =>
                    act({
                      operation: "transition",
                      id: o.id,
                      revision: o.revision,
                      stage: "QUALIFIED",
                      note: "Operator reviewed fixture evidence and qualified this synthetic opportunity.",
                    })
                  }
                >
                  Qualify for rehearsal
                </button>
              )}
              {writable &&
                [
                  "QUALIFIED",
                  "BRIEF_DRAFT",
                  "APPROVAL_PENDING",
                  "APPROVED_FOR_OUTREACH",
                ].includes(o.stage) && (
                  <button
                    className="button button-primary"
                    onClick={() => {
                      const b = briefs[0];
                      setContent(b?.content ?? null);
                      setBody(b?.body ?? body);
                      setDestination(b?.destination ?? destination);
                      setModal("brief");
                    }}
                  >
                    {" "}
                    {briefs.length
                      ? "Revise brief & draft"
                      : "Prepare partnership brief"}
                  </button>
                )}
            </div>
            {briefs[0] && (
              <article className="pp-brief">
                <p className="eyebrow">
                  PARTNERSHIP HYPOTHESIS / VERSION {briefs[0].version}
                </p>
                <h2>A proposal for human judgment.</h2>
                <p>{briefs[0].content.hypothesis}</p>
                <h3>Potential fit</h3>
                <p>{briefs[0].content.fit}</p>
                <h3>Concerns & unknowns</h3>
                <p>{briefs[0].content.concerns}</p>
                <h3>Next steps</h3>
                <p>{briefs[0].content.next_steps}</p>
                <p className="pp-meta">{briefs[0].content.limitations}</p>
                <h3>Exact outbound draft</h3>
                <p>Destination: {briefs[0].destination}</p>
                <blockquote>{briefs[0].body}</blockquote>
                <small>
                  {date(briefs[0].created_at)} · {briefs[0].content.model} · No
                  model call / $0 provider cost
                </small>
              </article>
            )}
            {briefs.length > 1 && (
              <details>
                <summary>Compare saved versions ({briefs.length})</summary>
                {briefs.map((b) => (
                  <article key={b.id}>
                    <h3>Version {b.version}</h3>
                    <p>{b.note}</p>
                    <p>{b.content.hypothesis}</p>
                    <p>{b.destination}</p>
                    <pre>{b.body}</pre>
                  </article>
                ))}
              </details>
            )}
            <section id="tasks">
              <h2>Human work, with a reason.</h2>
              {state.tasks
                .filter((t) => t.opportunity_id === o.id)
                .map((t) => (
                  <div className="pp-row" key={t.id}>
                    <div>
                      <strong>{t.kind.replaceAll("_", " ")}</strong>
                      <p>{t.reason}</p>
                      <small>
                        Owner {t.owner_id.slice(0, 8)} · Due {date(t.due_at)} ·{" "}
                        {t.status}
                      </small>
                    </div>
                    {writable && t.status === "open" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          act({
                            operation: "task",
                            id: t.id,
                            note: "Operator completed this internal simulation review task; no external contact.",
                          })
                        }
                      >
                        Complete review task
                      </button>
                    )}
                  </div>
                ))}
              {!state.tasks.some((t) => t.opportunity_id === o.id) && (
                <p>
                  No tasks yet. Qualification and exception states create
                  accountable work.
                </p>
              )}
            </section>
          </section>
          <aside className="pp-inspector">
            <h2>Next allowed action</h2>
            {o.stage === "RESEARCH_FAILED" ? (
              <p>
                Research provider unavailable. Intake is intact. This prototype
                supports the Harbor synthetic fixture only.
              </p>
            ) : (
              <p>
                {o.stage === "FOLLOW_UP_DUE"
                  ? "Complete the human follow-up rehearsal, then record a synthetic outcome."
                  : o.stage === "APPROVAL_PENDING"
                    ? "The designated reviewer must decide the exact payload in Approvals."
                    : o.stage === "APPROVED_FOR_OUTREACH"
                      ? "Approval permits simulation only. Inspect the exact request before recording a simulated receipt."
                      : ["CLOSED_WON", "CLOSED_LOST", "ARCHIVED"].includes(
                            o.stage,
                          )
                        ? "This dossier is closed. Inspect its preserved evidence and decision history."
                        : "Review the source, record a human qualification, then prepare the exact draft."}
              </p>
            )}
            {writable && o.stage === "BRIEF_DRAFT" && !o.run_id && (
              <>
                <h3>Use the shared runner</h3>
                <p>
                  Prepare the V1 template, review every step in Workflow Studio,
                  and publish for simulation. Return here and refresh.
                </p>
                <button
                  disabled={busy}
                  onClick={() => act({ operation: "template" })}
                >
                  Prepare workflow template
                </button>
                <label>
                  Published workflow
                  <select
                    value={workflow}
                    onChange={(e) => setWorkflow(e.target.value)}
                  >
                    <option value="">Select reviewed version</option>
                    {state.workflows.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} · v{w.version}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={busy || !workflow}
                  onClick={() =>
                    act({
                      operation: "run",
                      id: o.id,
                      revision: o.revision,
                      workflowId: workflow,
                    })
                  }
                >
                  Start approval rehearsal
                </button>
              </>
            )}
            {o.run_id && (
              <>
                <Link href={base + "/operations?run=" + o.run_id}>
                  Inspect execution trace
                </Link>
                {writable && o.stage === "BRIEF_DRAFT" && (
                  <>
                    <label>
                      Designated reviewer
                      <select
                        value={reviewer}
                        onChange={(e) => setReviewer(e.target.value)}
                      >
                        {state.members
                          .filter((m) => ["owner", "approver"].includes(m.role))
                          .map((m) => (
                            <option key={m.user_id} value={m.user_id}>
                              {m.role} · {m.user_id.slice(0, 8)}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button
                      disabled={busy}
                      onClick={() =>
                        act({
                          operation: "request",
                          id: o.id,
                          revision: o.revision,
                          reviewerId: reviewer,
                        })
                      }
                    >
                      Create exact approval request
                    </button>
                    <p>
                      Requires an explicit email_outbound policy, exact
                      destination and partnership_research evidence. No default
                      authority is granted.
                    </p>
                  </>
                )}
                <Link href={base + "/approvals"}>
                  Review, decide & simulate in Approvals →
                </Link>
              </>
            )}
            {writable && o.stage === "FOLLOW_UP_DUE" && (
              <>
                <p>
                  Record a synthetic outcome after the human follow-up. These
                  are rehearsal outcomes, not revenue.
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    act({
                      operation: "transition",
                      id: o.id,
                      revision: o.revision,
                      stage: "CLOSED_WON",
                      note: "Synthetic rehearsal outcome recorded by operator; no real deal or revenue.",
                    })
                  }
                >
                  Record rehearsal won
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    act({
                      operation: "transition",
                      id: o.id,
                      revision: o.revision,
                      stage: "CLOSED_LOST",
                      note: "Synthetic rehearsal closed without a partnership.",
                    })
                  }
                >
                  Record rehearsal lost
                </button>
              </>
            )}
            {writable &&
              [
                "NEW",
                "RESEARCH_FAILED",
                "RESEARCHED",
                "QUALIFICATION_REVIEW",
                "QUALIFIED",
                "BRIEF_DRAFT",
                "CLOSED_WON",
                "CLOSED_LOST",
              ].includes(o.stage) && (
                <details>
                  <summary>Close this dossier</summary>
                  <p>
                    Archiving preserves records and cancels outstanding
                    authority and its active simulation run.
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      act({
                        operation: "transition",
                        id: o.id,
                        revision: o.revision,
                        stage: "ARCHIVED",
                        note: "Operator explicitly archived the dossier and withdrew outstanding authority.",
                      })
                    }
                  >
                    Archive dossier
                  </button>
                </details>
              )}
            <h3>Activity trail</h3>
            <ol
              className="pp-timeline"
              tabIndex={0}
              aria-label="Scrollable partnership activity history"
            >
              {state.events
                .filter((e) => e.opportunity_id === o.id)
                .map((e) => (
                  <li key={e.id}>
                    <strong>
                      {e.to_stage?.replaceAll("_", " ") ?? e.operation}
                    </strong>
                    <p>{e.note}</p>
                    <small>{date(e.created_at)}</small>
                  </li>
                ))}
            </ol>
            <p className="pp-meta">
              Latest 500 tenant events. Full append-only history remains in
              PostgreSQL and the shared audit log.
            </p>
          </aside>
        </div>
      )}
      {!o && (
        <section id="tasks">
          <h2>Human task queue</h2>
          {!state.tasks.length && <p>No human tasks yet.</p>}
          {state.tasks.map((t) => (
            <div className="pp-row" key={t.id}>
              <div>
                <Link href={base + "/partnerships/" + t.opportunity_id}>
                  {t.kind.replaceAll("_", " ")}
                </Link>
                <p>{t.reason}</p>
                <small>
                  {t.status} · Due {date(t.due_at)} · Owner{" "}
                  {t.owner_id.slice(0, 8)}
                </small>
              </div>
            </div>
          ))}
        </section>
      )}
      {modal === "import" && (
        <Modal title="Add a test target" onClose={() => setModal(null)}>
          {error && (
            <p role="alert" className="pp-error">
              {error}
            </p>
          )}
          <form
            className="pp-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await act({
                  operation: "import",
                  targets: [
                    {
                      name: f.get("name"),
                      contact_name: f.get("contact_name"),
                      contact_email: f.get("contact_email"),
                      domain: f.get("domain"),
                      source_url: f.get("source"),
                      source_title: f.get("title"),
                      note: f.get("note"),
                      verified: true,
                    },
                  ],
                })
              )
                setModal(null);
            }}
          >
            <label>
              Account name
              <input name="name" required maxLength={160} />
            </label>
            <label>
              Domain
              <input
                name="domain"
                required
                placeholder="harbor-partners.example"
              />
            </label>
            <label>
              Source URL
              <input name="source" type="url" required />
            </label>
            <label>
              Source title
              <input name="title" required />
            </label>
            <label>
              Contact name (optional, supplied by you)
              <input name="contact_name" maxLength={160} />
            </label>
            <label>
              Contact email (optional, never inferred)
              <input name="contact_email" type="email" maxLength={254} />
            </label>
            <label>
              Intake reason
              <textarea name="note" required minLength={2} />
            </label>
            <label>
              <input type="checkbox" required /> I checked the domain identity
              against the supplied source. This does not verify ownership or
              research claims.
            </label>
            <button className="button button-primary" disabled={busy}>
              Save target
            </button>
          </form>
          <hr />
          <h3>CSV intake</h3>
          <p>
            Up to 50 rows / 100 KB. Headers:
            name,domain,source_url,source_title,note. Import attests that you
            reviewed domain identities.
          </p>
          <label>
            CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f && f.size <= 100000) setCsv(await f.text());
                else setError("Use a CSV up to 100 KB.");
              }}
            />
          </label>
          <label>
            CSV text
            <textarea
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              maxLength={100000}
            />
          </label>
          <button
            disabled={busy || !csv}
            onClick={async () => {
              try {
                const targets = parseTargetsCsv(csv);
                if (await act({ operation: "import", targets })) setModal(null);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Invalid CSV");
              }
            }}
          >
            Import reviewed CSV
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              if (await act({ operation: "import", targets: [demoTarget] }))
                setModal(null);
            }}
          >
            Use synthetic demo target
          </button>
        </Modal>
      )}
      {modal === "evidence" && (
        <Modal
          title="Research evidence & source provenance"
          onClose={() => setModal(null)}
        >
          {state.sources
            .filter((s) => s.account_id === a?.id)
            .map((s) => (
              <article key={s.id}>
                <h3>{s.title}</h3>
                <p>{s.url}</p>
                <small>
                  {s.status} · {date(s.created_at)}
                </small>
              </article>
            ))}
          {claims.map((c) => (
            <article className="pp-evidence" key={c.id}>
              <strong>FIXTURE / {c.kind}</strong>
              <p>{c.statement}</p>
              <p>
                {c.source_title} · {c.source_url}
              </p>
              <small>
                Retrieved fixture {date(c.retrieved_at)} · confidence{" "}
                {c.confidence}
              </small>
              <p>{c.limitations}</p>
              <code>{c.id}</code>
            </article>
          ))}
          {!claims.length && (
            <p>
              No research claims yet. Intake sources are user-attested, not
              verified public research.
            </p>
          )}
        </Modal>
      )}
      {modal === "brief" && o && (
        <Modal
          title="Versioned partnership brief"
          onClose={() => setModal(null)}
        >
          {error && (
            <p role="alert" className="pp-error">
              {error}
            </p>
          )}
          <form
            className="pp-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await act({
                  operation: "brief",
                  id: o.id,
                  revision: o.revision,
                  content,
                  body,
                  destination,
                  note: f.get("note"),
                })
              )
                setModal(null);
            }}
          >
            <p>
              Saving a revision invalidates outstanding approvals. Evidence
              citations are preserved; proposals never become confirmed facts
              automatically.
            </p>
            {content &&
              (["hypothesis", "fit", "concerns", "next_steps"] as const).map(
                (k) => (
                  <label key={k}>
                    {k.replaceAll("_", " ")}
                    <textarea
                      value={content[k]}
                      onChange={(e) =>
                        setContent({ ...content, [k]: e.target.value })
                      }
                      required
                    />
                  </label>
                ),
              )}
            <label>
              Exact destination
              <input
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                required
                maxLength={250}
              />
            </label>
            <label>
              Exact outbound draft
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                minLength={5}
                maxLength={8000}
              />
            </label>
            <label>
              Revision explanation
              <textarea
                name="note"
                required
                minLength={2}
                defaultValue="Proposed synthetic partnership brief for human review."
              />
            </label>
            <button className="button button-primary" disabled={busy}>
              Save new brief version
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
