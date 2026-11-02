"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, Play, RefreshCw, ShieldCheck } from "lucide-react";
import type { ExecutionState } from "@/lib/data/execution";
import { valuesSchema } from "@/lib/execution/model";
import { EmptyState, PageHeader } from "./primitives";
import { Modal } from "./shell";

const label = (value: string) => value.replaceAll("_", " ");
const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
const time = (value: string) =>
  new Date(value).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC";
function DataView({ title, value }: { title: string; value: unknown }) {
  return (
    <details className="ex-data">
      <summary>{title}</summary>
      <pre tabIndex={0} aria-label={title}>
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}
export function Operations({
  tenantId,
  initial,
}: {
  tenantId: string;
  initial: ExecutionState;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeReady, clientReady, serverReady);
  const [state, setState] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [startOpen, setStartOpen] = useState(false),
    [workflowId, setWorkflowId] = useState(initial.workflows[0]?.id ?? ""),
    [input, setInput] = useState(
      '{"record":"Fictional target for a simulation"}',
    ),
    [confirmed, setConfirmed] = useState(false),
    [fault, setFault] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [note, setNote] = useState(""),
    [output, setOutput] = useState(
      '{"result":"Qualified for a fictional introductory brief"}',
    );
  const api = `/api/businesses/${tenantId}/execution`,
    base = `/app/businesses/${tenantId}`,
    r = state.selected;
  const writer = ["owner", "operator"].includes(state.role);
  async function request(data?: unknown, suffix = "") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        api + suffix,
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
          body.error?.details?.join(" ") ||
            body.error?.message ||
            "Could not save. Refresh and retry.",
        );
      if (suffix === "/example") {
        router.push(base + "/workflows?workflow=" + body.data.workflowId);
        return;
      }
      setState(body.data);
      setStartOpen(false);
      if (body.data.selected)
        window.history.replaceState(
          null,
          "",
          base + "/operations?run=" + body.data.selected.id,
        );
      setNotice("Saved. The trace reflects persisted simulation state.");
      setNote("");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection unavailable. Your saved run is safe; refresh and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function command(operation: string) {
    if (!r) return;
    let fields = {};
    if (operation === "human") {
      try {
        fields = valuesSchema.parse(JSON.parse(output));
      } catch {
        setError(
          "Enter an object with the declared output fields and correct types.",
        );
        return;
      }
    }
    void request({
      operation,
      id: r.id,
      revision: r.revision,
      note,
      output: fields,
    });
  }
  function start() {
    try {
      const values = valuesSchema.parse(JSON.parse(input));
      void request({
        operation: "start",
        requestId,
        workflowId,
        input: values,
        ownerConfirmed: confirmed,
        fault: fault ? "once" : "none",
        stepBudget: 120,
        costCapUsd: 0,
      });
    } catch {
      setError(
        "Run input must be a JSON object with at most 20 short text, number or boolean fields.",
      );
    }
  }
  const current = r?.graph.nodes.find((n) => n.id === r.current_node);
  const terminal = r && ["completed", "failed", "cancelled"].includes(r.status);
  return (
    <div className="ex-workbench ws-content">
      <PageHeader
        eyebrow="Operations / simulation lab"
        title={r ? r.graph.name : "See how the work unfolds."}
        description={
          r
            ? `Version ${r.workflow_version} · ${r.policy_version} · ${label(r.status)}`
            : "Run a reviewed process, inspect its evidence and stop at every human boundary."
        }
        action={
          <button
            className="button button-primary"
            disabled={!writer || busy || !state.workflows.length}
            onClick={() => {
              setRequestId(crypto.randomUUID());
              setStartOpen(true);
            }}
          >
            New simulation <Play size={16} />
          </button>
        }
      />
      <div className="ex-banner">
        <ShieldCheck size={21} />
        <div>
          <strong>Simulation only. External execution is disabled.</strong>
          <p>
            Deterministic fixtures, no paid model calls. Progress runs on
            request; waits and retries need Continue. This local adapter is not
            a durable background worker.
          </p>
        </div>
      </div>
      <p role="alert" className="ex-error">
        {error}
      </p>
      <p role="status" aria-live="polite" className="ex-notice">
        {busy ? "Saving simulation state…" : notice}
      </p>
      <div className="ex-toolbar">
        <Link href={base + "/workflows"}>
          Workflow Studio <ArrowRight size={16} />
        </Link>
        {r && <Link href={base + "/operations"}>All runs</Link>}
        <button
          className="button button-secondary"
          disabled={busy}
          onClick={() => void request(undefined, r ? "?run=" + r.id : "")}
        >
          <RefreshCw size={16} /> Refresh saved state
        </button>
      </div>
      {!r && (
        <>
          {!state.runs.length ? (
            <EmptyState
              title="No simulations yet."
              description="Publish a reviewed workflow for simulation, then run it here. Your real systems will remain untouched."
            />
          ) : (
            <div className="ex-table-wrap">
              <table className="ex-table">
                <caption>
                  Latest 100 runs · real timestamps and saved states
                </caption>
                <thead>
                  <tr>
                    <th>Workflow / version</th>
                    <th>State</th>
                    <th>Started</th>
                    <th>Steps attempted</th>
                  </tr>
                </thead>
                <tbody>
                  {state.runs.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <Link href={base + "/operations?run=" + run.id}>
                          {run.graph.name}
                          <span>
                            v{run.workflow_version} · {run.id.slice(0, 8)}
                          </span>
                        </Link>
                      </td>
                      <td>{label(run.status)}</td>
                      <td>{time(run.created_at)}</td>
                      <td>
                        {run.steps_used} / {run.step_budget}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <section className="ex-rehearsals">
            <div>
              <p className="ws-eyebrow">An inspectable starting point</p>
              <h2>Rehearse the handoff.</h2>
              <p>
                Prepare a synthetic draft in Workflow Studio. Review every step
                and publish for simulation before returning here.
              </p>
            </div>
            <div>
              <button
                className="button button-secondary"
                disabled={busy || !writer}
                onClick={() =>
                  void request(
                    { scenario: "partnership", requestId: crypto.randomUUID() },
                    "/example",
                  )
                }
              >
                Prepare partnership example <ArrowRight size={16} />
              </button>
              <button
                className="button button-secondary"
                disabled={busy || !writer}
                onClick={() =>
                  void request(
                    { scenario: "agency", requestId: crypto.randomUUID() },
                    "/example",
                  )
                }
              >
                Prepare agency example <ArrowRight size={16} />
              </button>
            </div>
          </section>
        </>
      )}
      {r && (
        <div className="ex-layout">
          <section aria-label="Execution trace">
            <header className="ex-section-heading">
              <h2>Execution trace</h2>
              <span>
                {state.steps.filter((s) => s.status === "completed").length}{" "}
                completed steps · $0 provider cost
              </span>
            </header>
            <ol className="ex-timeline">
              {r.graph.nodes.map((n) => {
                const step = state.steps.find((s) => s.node_id === n.id),
                  active = r.current_node === n.id;
                return (
                  <li
                    key={n.id}
                    className={active ? "ex-current" : ""}
                    aria-current={active ? "step" : undefined}
                  >
                    <span className="ex-step-dot">
                      {step?.status === "completed" ? "✓" : active ? "→" : "·"}
                    </span>
                    <div>
                      <div className="ex-step-heading">
                        <h3>{n.label}</h3>
                        <span>{step ? label(step.status) : "not reached"}</span>
                      </div>
                      <p>
                        {label(n.kind)} · {n.actor} ·{" "}
                        {step
                          ? `${step.attempts} attempt(s)`
                          : "Declared workflow step"}
                      </p>
                      {step && (
                        <>
                          <p className="ex-meta">
                            Started {time(step.started_at)}
                            {step.completed_at &&
                              ` · Saved ${time(step.completed_at)}`}
                          </p>
                          <DataView
                            title="Inputs, output and evidence"
                            value={{
                              input: step.input,
                              output: step.output,
                              evidence: step.evidence,
                            }}
                          />
                          {state.tools
                            .filter((t) => t.node_id === n.id)
                            .map((t) => (
                              <DataView
                                key={t.id}
                                title="SIMULATED tool receipt"
                                value={t.receipt}
                              />
                            ))}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            <h2 className="ex-log-title">Transition history</h2>
            <ol className="ex-event-list">
              {state.events.map((e) => (
                <li key={e.id}>
                  <span>
                    #{e.sequence} · {time(e.created_at)}
                  </span>
                  <strong>{label(e.action)}</strong>
                  <p>
                    {e.node_id}: {label(e.from_state)} → {label(e.to_state)}
                  </p>
                  <p>{e.summary}</p>
                </li>
              ))}
            </ol>
          </section>
          <aside className="ex-inspector" aria-label="Run controls">
            <p className="ws-eyebrow">
              {terminal ? "Saved outcome" : "Current step"}
            </p>
            <h2>{current?.label}</h2>
            <p>{current?.description}</p>
            <p className="ex-meta">
              Responsible: {current?.owner}. Step timeout:{" "}
              {current?.timeout_seconds} seconds.
            </p>
            {current && (
              <DataView
                title="Task contract and required evidence"
                value={{
                  output_schema: current.output_schema,
                  required_evidence: current.required_evidence,
                  escalation: current.escalation,
                }}
              />
            )}
            <p>{label(r.status)}</p>
            {r.status === "completed" && (
              <p role="status">
                Simulation completed. No real message, payment or external
                change occurred.
              </p>
            )}
            {r.status === "cancelled" && (
              <p>
                Cancelled. No further steps can run. Earlier evidence remains in
                the trace.
              </p>
            )}
            {r.status === "retry_scheduled" && (
              <p>
                Eligible after{" "}
                {r.next_attempt_at
                  ? time(r.next_attempt_at)
                  : "the saved backoff"}
                . Continue after that time; no background timer is claimed.
              </p>
            )}
            {state.errors.map((e) => (
              <p className="ex-error" key={e.id}>
                {e.node_id}: {e.code}.{" "}
                {e.retryable
                  ? "Bounded retry is available after backoff; exhausted attempts need manual retry."
                  : "Stopped safely. Correct the definition or input and start a new reviewed run."}
              </p>
            ))}
            {r.status === "waiting_for_human" && (
              <>
                <p>
                  Review the saved evidence and enter the declared step output.
                </p>
                <label>
                  Human task output
                  <textarea
                    disabled={!ready || busy || !writer}
                    value={output}
                    onChange={(e) => setOutput(e.target.value)}
                    spellCheck={false}
                  />
                </label>
                <DataView
                  title="Required output fields"
                  value={current?.output_schema}
                />
              </>
            )}
            {r.status === "waiting_for_approval" && (
              <>
                <p>
                  Accept or reject this exact simulation payload. Approval never
                  permits a live action.
                </p>
                {state.requests
                  .filter((q) => q.status === "pending")
                  .map((q) => (
                    <DataView
                      key={q.id}
                      title="Exact action payload and hash"
                      value={{ payload: q.payload, hash: q.payload_hash }}
                    />
                  ))}
              </>
            )}
            {(!terminal || r.status === "failed") && (
              <label>
                Reason / review note
                <textarea
                  disabled={!ready || busy || !writer}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={1000}
                  placeholder="Explain your decision (at least 5 characters)."
                />
              </label>
            )}
            <div className="ex-controls">
              {["queued", "running", "retry_scheduled"].includes(r.status) && (
                <button
                  className="button button-primary"
                  disabled={busy || !writer}
                  onClick={() => command("advance")}
                >
                  Continue simulation <Play size={16} />
                </button>
              )}
              {r.status === "waiting_for_human" && (
                <button
                  className="button button-primary"
                  disabled={busy || !writer || note.trim().length < 5}
                  onClick={() => command("human")}
                >
                  Complete human task
                </button>
              )}
              {(r.status === "waiting_for_approval" ||
                current?.capability === "simulate_connector") && (
                <Link
                  className="button button-secondary"
                  href={base + "/approvals"}
                >
                  Open Approval Workbench
                </Link>
              )}
              {r.status === "failed" &&
                state.errors.some(
                  (e) => e.node_id === r.current_node && e.retryable,
                ) &&
                !state.errors.some(
                  (e) => e.node_id === r.current_node && !e.retryable,
                ) &&
                r.manual_retries < 2 && (
                  <button
                    className="button button-secondary"
                    disabled={busy || !writer || note.trim().length < 5}
                    onClick={() => command("retry")}
                  >
                    Retry failed step safely
                  </button>
                )}
              {!terminal && (
                <button
                  className="button button-secondary"
                  disabled={busy || !writer || note.trim().length < 5}
                  onClick={() => command("cancel")}
                >
                  Cancel run
                </button>
              )}
            </div>
            <DataView
              title="Frozen version and input"
              value={{
                workflow_id: r.workflow_id,
                version: r.workflow_version,
                workflow_hash: r.workflow_hash,
                input: r.input_snapshot,
                input_hash: r.input_hash,
                policy: r.policy_version,
                owner_id: r.owner_id,
                deadline: r.deadline,
                step_budget: r.step_budget,
                used: r.steps_used,
                cost_cap_usd: r.cost_cap_usd,
              }}
            />
            <DataView
              title="Recorded approval decisions"
              value={state.decisions}
            />
            <p className="ex-meta">
              To replay, start a new simulation. Completed receipts and
              decisions are never reused as live authority.
            </p>
          </aside>
        </div>
      )}
      {startOpen && (
        <Modal
          title="Start a bounded simulation"
          onClose={() => setStartOpen(false)}
        >
          <div className="ex-start">
            <p>
              Only published versions are available. The accountable business
              owner owns unassigned simulation steps.
            </p>
            <label>
              Published workflow
              <select
                value={workflowId}
                onChange={(e) => setWorkflowId(e.target.value)}
              >
                {state.workflows.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.content.name} · v{w.version}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Immutable input snapshot
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                spellCheck={false}
              />
            </label>
            <label className="ex-check">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I confirm the business owner is accountable for this simulation.
            </label>
            <label className="ex-check">
              <input
                type="checkbox"
                checked={fault}
                onChange={(e) => setFault(e.target.checked)}
              />
              Rehearse one transient failure per tool step.
            </label>
            <p>
              Provider cost cap: $0. Up to 120 step attempts, 24-hour run
              deadline.
            </p>
            {error && (
              <p role="alert" className="ex-error">
                {error}
              </p>
            )}
            <button
              className="button button-primary"
              disabled={busy || !confirmed || !workflowId}
              onClick={start}
            >
              Create simulation
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
