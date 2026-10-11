"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  GitCompare,
  Pencil,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { Modal } from "./shell";
import type { Tenant } from "@/lib/supabase/database.types";
import type { BlueprintState } from "@/lib/data/blueprints";
import { questions } from "@/lib/discovery/model";
import {
  categories,
  changedCategories,
  exportSummary,
  isStale,
  type Category,
  type Review,
} from "@/lib/blueprint/model";
type Dialog = "generate" | "approve" | "compare" | "source" | "audit" | null;
export function BlueprintWorkspace({
  tenant,
  initial,
  selectedVersion,
}: {
  tenant: Tenant;
  initial: BlueprintState;
  selectedVersion: number | null;
}) {
  const [state, setState] = useState(initial),
    [version, setVersion] = useState(selectedVersion);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null),
    [edit, setEdit] = useState<Category | null>(null);
  const [decision, setDecision] = useState<Review["decision"]>("accept"),
    [note, setNote] = useState("");
  const [sourceIds, setSourceIds] = useState<string[]>([]),
    [sessionId, setSessionId] = useState("");
  const [ack, setAck] = useState(false),
    [compareVersion, setCompareVersion] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const api = `/api/businesses/${tenant.id}/blueprints`;
  useEffect(() => {
    const updateVersion = () =>
      setVersion(
        Number(new URLSearchParams(window.location.search).get("version")) ||
          null,
      );
    window.addEventListener("popstate", updateVersion);
    return () => window.removeEventListener("popstate", updateVersion);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(api, { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error?.message ?? "Reload failed.");
        setState(json.data);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError("Could not refresh. Reload before making changes.");
      });
    return () => controller.abort();
  }, [api]);
  const b =
    state.blueprints.find((b) => b.blueprint_version === version) ??
    state.blueprints[0];
  const previous =
    state.blueprints.find(
      (x) => x.blueprint_version === compareVersion && x.id !== b?.id,
    ) ??
    state.blueprints.find(
      (x) => b && x.blueprint_version < b.blueprint_version,
    ) ??
    state.blueprints.find((x) => x.id !== b?.id);
  const reviews = b
    ? state.reviews
        .filter((r) => r.blueprint_id === b.id)
        .filter(
          (r, i, all) =>
            all.findIndex((x) => x.category_id === r.category_id) === i,
        )
    : [];
  const reviewed = reviews.filter((r) => r.decision !== "reject").length;
  const stale = b
    ? isStale(
        b,
        state.sessions.find((s) => s.id === b.source_session_id),
      )
    : false;
  const approved = b?.status === "approved_for_design";
  const owner = state.role === "owner" && tenant.status === "active";
  const canGenerate =
    ["owner", "admin", "operator"].includes(state.role) &&
    tenant.status === "active";
  const eligible = state.sessions.filter((s) =>
    ["review", "completed"].includes(s.status),
  );
  const priorEdits = previous?.edited_categories ?? [];
  async function send(input: unknown, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = await r.json();
      if (!r.ok)
        throw new Error(json.error?.message ?? "Could not save. Try again.");
      setState(json.data);
      setDialog(null);
      setEdit(null);
      setNotice(message);
      if ((input as { operation: string }).operation === "generate") {
        const nextVersion = json.data.blueprints[0]?.blueprint_version ?? null;
        setVersion(nextVersion);
        if (nextVersion)
          window.history.replaceState(null, "", `?version=${nextVersion}`);
      }
      title.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function openGenerate() {
    setSessionId(eligible[0]?.id ?? "");
    setNote(
      b
        ? "Regenerate after reviewing discovery changes."
        : "Initial proposal for founder design review.",
    );
    setDialog("generate");
  }
  function download() {
    if (!b) return;
    const blob = new Blob([exportSummary(b, stale, reviews)], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vsi-blueprint-v${b.blueprint_version}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(
      "Private text summary downloaded. Review its business details before sharing.",
    );
  }
  return (
    <div className="bp-workspace">
      <header className="bp-header">
        <div className="bp-kicker">BUSINESS DESIGN / {tenant.name}</div>
        <div className="bp-title-row">
          <h1 ref={title} tabIndex={-1}>
            Operating
            <br />
            <em>Blueprint.</em>
          </h1>
          <div className="bp-seal">
            <ShieldCheck size={26} aria-hidden="true" />
            <span>
              Designed for review.
              <br />
              Never activated by approval.
            </span>
          </div>
        </div>
        <p className="bp-deck">
          An inspectable proposal for how this business could work. Evidence,
          unknowns and human decisions stay in view.
        </p>
        <div className="bp-toolbar">
          {approved && !stale && (
            <Link
              href={`/app/businesses/${tenant.id}/workflows`}
              className="button button-secondary"
            >
              Open Workflow Studio <ArrowRight size={16} />
            </Link>
          )}
          <span className="bp-mode">
            {state.mode === "mock"
              ? "Scripted proposal"
              : state.mode === "live"
                ? "AI proposal"
                : "Generation not configured"}
          </span>
          {canGenerate && (
            <button
              className="button button-primary"
              onClick={openGenerate}
              disabled={busy}
            >
              <Plus size={16} />
              {b ? "Generate revision" : "Generate blueprint"}
            </button>
          )}
          {b && (
            <>
              <button
                className="button button-secondary"
                onClick={() => {
                  setCompareVersion(previous?.blueprint_version ?? 0);
                  setDialog("compare");
                }}
                disabled={!previous}
              >
                <GitCompare size={16} />
                Compare revisions
              </button>
              <button className="bp-text-button" onClick={download}>
                <ArrowDownToLine size={16} />
                Export summary
              </button>
            </>
          )}
        </div>
      </header>
      <div aria-live="polite" className="bp-live">
        {busy
          ? "Preparing and saving your proposal. Existing versions remain safe…"
          : notice}
      </div>
      {error && (
        <p role="alert" className="bp-alert">
          {error}{" "}
          <button onClick={() => window.location.reload()}>Reload</button>
        </p>
      )}
      {!b ? (
        <section className="bp-empty">
          <div className="bp-diagram" aria-hidden="true">
            <span>Interview</span>
            <ArrowRight />
            <span>Evidence</span>
            <ArrowRight />
            <span>Design</span>
          </div>
          <h2>First, a shared understanding.</h2>
          <p>
            Move an interview to review, with its gaps clearly recorded. Confirm
            the business type, then generate a proposal to inspect together.
          </p>
          <Link
            className="text-link"
            href={`/app/businesses/${tenant.id}/discover`}
          >
            Open discovery <ArrowRight size={16} />
          </Link>
          {!canGenerate && (
            <p>
              Your membership provides read-only access to design proposals.
            </p>
          )}
        </section>
      ) : (
        <>
          <div className="bp-metadata">
            <label>
              Revision{" "}
              <select
                aria-label="Blueprint version"
                value={b.blueprint_version}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVersion(v);
                  window.history.replaceState(null, "", `?version=${v}`);
                }}
              >
                {state.blueprints.map((x) => (
                  <option key={x.id} value={x.blueprint_version}>
                    v{x.blueprint_version} / {x.status.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <span>
              {new Date(b.generated_at).toLocaleDateString("en-GB", {
                timeZone: "UTC",
              })}{" "}
              / {b.model}
            </span>
            <span>
              {stale
                ? "Source changed · regenerate"
                : "Source snapshot current"}
            </span>
            <span>{reviewed} / 12 categories reviewed</span>
          </div>
          {stale && (
            <p className="bp-alert">
              Discovery changed after this snapshot. This version is retained
              for history; regenerate and review before approval.
            </p>
          )}
          {priorEdits.length > 0 && !approved && (
            <div className="bp-alert">
              Earlier version has owner edits in{" "}
              {priorEdits
                .map((id) => categories[id as keyof typeof categories])
                .join(", ")}
              . Compare before accepting: new proposals do not silently replace
              those decisions.{" "}
              <button onClick={() => setDialog("compare")}>
                Inspect merge differences
              </button>
            </div>
          )}
          <div className="bp-layout">
            <nav className="bp-outline" aria-label="Blueprint outline">
              <p>IN THIS DOCUMENT</p>
              {b.content.categories.map((c, i) => (
                <a key={c.id} href={`#bp-${c.id}`}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {categories[c.id]}
                  {reviews.some(
                    (r) => r.category_id === c.id && r.decision !== "reject",
                  ) && <Check size={13} aria-label="Reviewed" />}
                </a>
              ))}
              <a href="#bp-decision">Review decision</a>
            </nav>
            <article className="bp-document">
              <div className="bp-intro">
                <span className="bp-kicker">
                  THE OPERATING CONTRACT / PROPOSED
                </span>
                <h2>
                  From intent
                  <br />
                  to accountable work.
                </h2>
                <p>{b.change_notes}</p>
                <p>
                  Every item below is a proposal or assumption. A citation
                  connects the idea to discovery; it does not confirm the
                  design.
                </p>
              </div>
              <div className="bp-stage-strip" aria-label="Proposed lifecycle">
                {b.content.categories
                  .find((c) => c.id === "workflows")
                  ?.items.map((i, n) => (
                    <div key={i.id}>
                      <span>0{n + 1}</span>
                      <strong>{i.label.replace(/^\d+ \/ /, "")}</strong>
                      <small>{i.trigger}</small>
                    </div>
                  ))}
              </div>
              {b.content.categories.map((c, index) => {
                const review = reviews.find((r) => r.category_id === c.id);
                return (
                  <section className="bp-category" id={`bp-${c.id}`} key={c.id}>
                    <div className="bp-category-heading">
                      <span className="bp-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h2>{categories[c.id]}</h2>
                      {owner && !approved && (
                        <button
                          aria-label={`Review ${categories[c.id]}`}
                          onClick={() => {
                            setEdit(structuredClone(c));
                            setDecision("accept");
                            setNote("");
                          }}
                          className="bp-text-button"
                        >
                          <Pencil size={14} />
                          Review
                        </button>
                      )}
                    </div>
                    <p className="bp-summary">{c.summary}</p>
                    {c.items.map((i) => (
                      <div className="bp-item" key={i.id}>
                        <div>
                          <h3>{i.label}</h3>
                          <span className="bp-basis">
                            {i.basis}
                            {i.capability
                              ? ` / ${i.capability.replaceAll("_", " ")}`
                              : ""}
                            {i.availability
                              ? ` / ${i.availability.replaceAll("_", " ")}`
                              : ""}
                          </span>
                        </div>
                        <p>{i.detail}</p>
                        {i.trigger && (
                          <p className="bp-detail">
                            <strong>Trigger</strong> {i.trigger}
                          </p>
                        )}
                        {i.proof && (
                          <p className="bp-detail">
                            <strong>Required proof</strong> {i.proof}
                          </p>
                        )}
                        {i.formula && (
                          <p className="bp-detail">
                            <strong>Formula</strong> {i.formula}
                            <br />
                            <strong>Baseline</strong>{" "}
                            {i.baseline ??
                              "Unknown — measure before claiming value"}
                          </p>
                        )}
                        <details>
                          <summary>
                            Basis & source evidence ({i.evidence.length})
                          </summary>
                          <p>This is a {i.basis}. Human review is required.</p>
                          {i.evidence.length ? (
                            <button
                              className="text-link"
                              onClick={() => {
                                setSourceIds(i.evidence);
                                setDialog("source");
                              }}
                            >
                              Inspect {i.evidence.join(", ")}
                            </button>
                          ) : (
                            <p>
                              No supporting discovery answer yet. Treat as an
                              unresolved design suggestion.
                            </p>
                          )}
                        </details>
                      </div>
                    ))}
                    <div className="bp-review-state">
                      {review ? (
                        <>
                          <Check size={14} />
                          {review.decision === "reject"
                            ? "Clarification requested"
                            : review.decision === "modify"
                              ? "Modified by owner"
                              : "Accepted by owner"}
                          <span>{review.note}</span>
                        </>
                      ) : (
                        "Awaiting category review"
                      )}
                    </div>
                  </section>
                );
              })}
              <section className="bp-decision" id="bp-decision">
                <ShieldCheck aria-hidden="true" />
                <h2>
                  {approved
                    ? "Approved for design."
                    : "A human decision. Always."}
                </h2>
                <p>
                  {approved
                    ? "This approved document is preserved. New ideas require a new version and fresh review."
                    : "Accept, modify or request clarification in every category. A rejection or stale source blocks approval. Gaps remain visible after design approval."}
                </p>
                <strong>External execution is disabled.</strong>
                {owner && !approved && (
                  <button
                    className="button button-primary"
                    disabled={busy || stale || reviewed !== 12}
                    onClick={() => {
                      setAck(false);
                      setDialog("approve");
                    }}
                  >
                    Approve for design
                  </button>
                )}
                {!owner && (
                  <p>
                    Only the business owner can review and approve this design.
                  </p>
                )}
                <button
                  className="bp-text-button"
                  onClick={() => setDialog("audit")}
                >
                  View design audit trail <ArrowRight size={14} />
                </button>
                <Link href={`/app/businesses/${tenant.id}/activity`}>
                  All business activity
                </Link>
              </section>
            </article>
            <aside className="bp-inspector">
              <h2>What still needs an answer</h2>
              <p>
                {b.snapshot.missing_required.length} required facets unresolved
                in this snapshot. This is a count, not a readiness score.
              </p>
              <details open>
                <summary>
                  Missing inputs & risks ({b.content.unresolved_inputs.length})
                </summary>
                <ul tabIndex={0} aria-label="Unresolved blueprint inputs">
                  {b.content.unresolved_inputs.map((x, i) => (
                    <li key={i}>
                      {questions.find((q) => q.id === x)?.prompt ?? x}
                    </li>
                  ))}
                </ul>
              </details>
              <Link
                href={`/app/businesses/${tenant.id}/discover/${b.source_session_id}`}
              >
                Revisit interview <ArrowRight size={14} />
              </Link>
              <details>
                <summary>Provenance</summary>
                <p>
                  Schema {b.schema_version}
                  <br />
                  Prompt {b.prompt_version}
                </p>
                <p className="bp-hash">
                  Snapshot SHA-256
                  <br />
                  {b.input_snapshot_hash}
                </p>
                <p>
                  Source interview version {b.snapshot.session_version}. Review
                  notes: {b.snapshot.review_note}
                </p>
              </details>
            </aside>
          </div>
        </>
      )}
      {dialog === "generate" && (
        <Modal
          title="Generate an operating proposal"
          onClose={() => !busy && setDialog(null)}
        >
          <form
            className="bp-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send(
                {
                  operation: "generate",
                  sessionId,
                  requestId: crypto.randomUUID(),
                  changeNotes: note,
                },
                "A new proposal is saved. Review each category before design approval.",
              );
            }}
          >
            <p>
              Generation uses confirmed answers from a reviewed interview. Gaps
              remain explicit. Earlier versions and owner edits stay available
              for comparison.
            </p>
            <label>
              Reviewed interview
              <select
                required
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
              >
                <option value="">Select interview</option>
                {eligible.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id.slice(0, 8)} / {s.status} /{" "}
                    {s.missing_required.length} gaps
                  </option>
                ))}
              </select>
            </label>
            {!eligible.length && (
              <p>
                Open discovery and request review first. A known business type
                is required.
              </p>
            )}
            <label>
              Change notes
              <textarea
                required
                minLength={5}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <p>
              {state.mode === "mock"
                ? "Scripted preview: zero model calls."
                : "One bounded model call; request and token caps apply."}
            </p>
            {error && <p role="alert">{error}</p>}
            <button
              className="button button-primary"
              disabled={busy || !sessionId}
            >
              {busy ? "Preparing proposal…" : "Generate proposal"}
            </button>
          </form>
        </Modal>
      )}
      {edit && b && (
        <Modal
          title={`Review ${categories[edit.id]}`}
          onClose={() => !busy && setEdit(null)}
        >
          <form
            className="bp-form bp-edit"
            onSubmit={(e) => {
              e.preventDefault();
              void send(
                {
                  operation: "review",
                  blueprintId: b.id,
                  revision: b.revision,
                  categoryId: edit.id,
                  decision,
                  note,
                  category: decision === "modify" ? edit : null,
                },
                "Category decision saved with its audit event.",
              );
            }}
          >
            <div>
              <p>
                Decide explicitly. Edits change this draft only; source answers
                stay untouched.
              </p>
              <label>
                Decision
                <select
                  aria-label="Decision"
                  value={decision}
                  onChange={(e) =>
                    setDecision(e.target.value as Review["decision"])
                  }
                >
                  <option value="accept">Accept for design</option>
                  <option value="modify">Modify and accept</option>
                  <option value="reject">Request clarification / reject</option>
                </select>
              </label>
              <label>
                Explanation
                <textarea
                  required
                  minLength={5}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <details>
                <summary>Source answers for this category</summary>
                {b.snapshot.answers
                  .filter((a) =>
                    edit.items.some((i) => i.evidence.includes(a.question_id)),
                  )
                  .map((a) => (
                    <p key={a.question_id}>
                      <strong>{a.question_id}</strong>
                      <br />
                      {a.value}
                    </p>
                  ))}
              </details>
            </div>
            <div>
              {decision === "modify" ? (
                <>
                  <label>
                    Category summary
                    <textarea
                      required
                      maxLength={1600}
                      aria-label="Category summary"
                      value={edit.summary}
                      onChange={(e) =>
                        setEdit({ ...edit, summary: e.target.value })
                      }
                    />
                  </label>
                  {edit.items.map((i, n) => (
                    <label key={i.id}>
                      {i.label}
                      <textarea
                        required
                        maxLength={1200}
                        aria-label={i.label}
                        value={i.detail}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            items: edit.items.map((item, k) =>
                              k === n
                                ? { ...item, detail: e.target.value }
                                : item,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  {edit.items.some(
                    (i) => i.trigger || i.proof || i.formula,
                  ) && (
                    <details>
                      <summary>Edit structured requirements</summary>
                      {edit.items.map((i, n) => (
                        <div key={i.id}>
                          {(
                            ["trigger", "proof", "formula", "baseline"] as const
                          )
                            .filter(
                              (field) =>
                                i[field] !== null ||
                                (field === "baseline" &&
                                  edit.id === "measurement"),
                            )
                            .map((field) => (
                              <label key={field}>
                                {i.label} / {field}
                                {field === "baseline"
                                  ? " (blank means unknown)"
                                  : ""}
                                <textarea
                                  required={field !== "baseline"}
                                  maxLength={
                                    field === "proof"
                                      ? 400
                                      : field === "baseline"
                                        ? 200
                                        : 300
                                  }
                                  value={i[field] ?? ""}
                                  onChange={(e) =>
                                    setEdit({
                                      ...edit,
                                      items: edit.items.map((item, k) =>
                                        k === n
                                          ? {
                                              ...item,
                                              [field]:
                                                field === "baseline" &&
                                                !e.target.value.trim()
                                                  ? null
                                                  : e.target.value,
                                            }
                                          : item,
                                      ),
                                    })
                                  }
                                />
                              </label>
                            ))}
                        </div>
                      ))}
                    </details>
                  )}
                </>
              ) : (
                <>
                  <h3>Proposed category</h3>
                  <p>{edit.summary}</p>
                  {edit.items.map((i) => (
                    <p key={i.id}>
                      <strong>{i.label}</strong>
                      <br />
                      {i.detail}
                    </p>
                  ))}
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button className="button button-primary" disabled={busy}>
                {busy ? "Saving…" : "Save category decision"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === "approve" && b && (
        <Modal
          title="Approve for design only"
          onClose={() => !busy && setDialog(null)}
        >
          <div className="bp-form">
            <p>
              All 12 categories have explicit decisions.{" "}
              {b.content.unresolved_inputs.length} unresolved inputs remain
              attached. This approval cannot activate any agent, workflow or
              external action.
            </p>
            <label className="bp-check">
              <input
                type="checkbox"
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              I accept this design direction and acknowledge the highlighted
              gaps. Execution remains disabled.
            </label>
            {error && <p role="alert">{error}</p>}
            <button
              className="button button-primary"
              disabled={!ack || busy}
              onClick={() =>
                void send(
                  {
                    operation: "approve",
                    blueprintId: b.id,
                    revision: b.revision,
                    acknowledgeGaps: true,
                  },
                  "Approved for design. This version is now preserved; external execution remains disabled.",
                )
              }
            >
              Confirm design approval
            </button>
          </div>
        </Modal>
      )}
      {dialog === "source" && b && (
        <Modal title="Discovery evidence" onClose={() => setDialog(null)}>
          <div className="bp-form">
            <p>
              Confirmed interview answers at generation time. A citation
              supports context, not automatic approval of a proposal.
            </p>
            {b.snapshot.answers
              .filter((a) => sourceIds.includes(a.question_id))
              .map((a) => (
                <section key={a.question_id}>
                  <h3>{a.question_id}</h3>
                  <p>{a.value}</p>
                  <small>
                    Answer revision {a.revision} /{" "}
                    {new Date(a.updated_at).toLocaleString("en-GB", {
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </small>
                </section>
              ))}
          </div>
        </Modal>
      )}
      {dialog === "compare" && b && (
        <Modal title="Compare revisions" onClose={() => setDialog(null)}>
          <div className="bp-form">
            <label>
              Compare current v{b.blueprint_version} with
              <select
                value={previous?.blueprint_version ?? ""}
                onChange={(e) => setCompareVersion(Number(e.target.value))}
              >
                {state.blueprints
                  .filter((x) => x.id !== b.id)
                  .map((x) => (
                    <option key={x.id} value={x.blueprint_version}>
                      Version {x.blueprint_version}
                    </option>
                  ))}
              </select>
            </label>
            {previous ? (
              <>
                <p>
                  Snapshot{" "}
                  {previous.input_snapshot_hash === b.input_snapshot_hash
                    ? "unchanged"
                    : "changed"}
                  . Owner edits in the earlier version are retained there; copy
                  the intended wording through category review to resolve
                  differences.
                </p>
                {changedCategories(previous.content, b.content).length ? (
                  changedCategories(previous.content, b.content).map((id) => (
                    <section key={id}>
                      <h3>
                        {categories[id]}{" "}
                        {previous.edited_categories.includes(id) &&
                          "— owner edit to reconcile"}
                      </h3>
                      <div className="bp-compare">
                        <div>
                          <strong>Version {previous.blueprint_version}</strong>
                          <p>
                            {
                              previous.content.categories.find(
                                (c) => c.id === id,
                              )?.summary
                            }
                          </p>
                          {previous.content.categories
                            .find((c) => c.id === id)
                            ?.items.map((i) => (
                              <p key={i.id}>
                                {i.label}: {i.detail}
                              </p>
                            ))}
                        </div>
                        <div>
                          <strong>Version {b.blueprint_version}</strong>
                          <p>
                            {
                              b.content.categories.find((c) => c.id === id)
                                ?.summary
                            }
                          </p>
                          {b.content.categories
                            .find((c) => c.id === id)
                            ?.items.map((i) => (
                              <p key={i.id}>
                                {i.label}: {i.detail}
                              </p>
                            ))}
                        </div>
                      </div>
                    </section>
                  ))
                ) : (
                  <p>
                    No category content changed. The versions retain independent
                    source snapshots and reviews.
                  </p>
                )}
              </>
            ) : (
              <p>Generate a second revision to compare.</p>
            )}
          </div>
        </Modal>
      )}
      {dialog === "audit" && (
        <Modal title="Design audit trail" onClose={() => setDialog(null)}>
          <div className="bp-form">
            <p>
              The latest 200 committed blueprint events for this business,
              newest first. No application identity can edit or delete these
              events.
            </p>
            {state.audit.map((e) => (
              <section key={e.id}>
                <strong>{e.after_summary}</strong>
                <p>
                  {new Date(e.occurred_at).toLocaleString("en-GB", {
                    timeZone: "UTC",
                  })}{" "}
                  UTC
                </p>
                <details>
                  <summary>Correlation & actor</summary>
                  <p className="bp-hash">
                    Actor: {e.actor_id}
                    <br />
                    Request: {e.request_id}
                    <br />
                    Entity: {e.entity_id}
                  </p>
                </details>
              </section>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
