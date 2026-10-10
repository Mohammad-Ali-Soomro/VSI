"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Pause, Pencil, ShieldCheck } from "lucide-react";
import { Modal } from "./shell";
import { agentOutputSchema, type Turn } from "@/lib/discovery/conversation";
import { questions } from "@/lib/discovery/model";
import type { conversationState } from "@/lib/data/conversation";
type State = Awaited<ReturnType<typeof conversationState>>;
type Edit = {
  id: string;
  value: string;
  raw: string;
  unknown: boolean;
  reason: string;
};
export function Conversation({
  initial,
  business,
  editable,
}: {
  initial: State;
  business: string;
  editable: boolean;
}) {
  const [data, setData] = useState(initial),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null),
    [review, setReview] = useState(false),
    [reviewNote, setReviewNote] = useState("");
  const [hasPending, setHasPending] = useState(false);
  const pending = useRef<{ requestId: string; message: string } | null>(null),
    composer = useRef<HTMLTextAreaElement>(null),
    latest = useRef<HTMLDivElement>(null);
  const base =
    "/api/businesses/" +
    data.session.tenant_id +
    "/discovery/" +
    data.session.id;
  const [refreshing, setRefreshing] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(base + "/conversation", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            "Unable to reload the saved interview. Refresh to retry.",
          );
        const body = await response.json();
        setData(body.data);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Unable to reload interview.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false);
      });
    return () => controller.abort();
  }, [base]);
  const active = data.session.status === "active" && editable && !refreshing;
  const next = data.next;
  const lastProposal = agentOutputSchema.safeParse(
    data.turns.filter((t) => t.status === "succeeded").at(-1)?.output,
  ).data;
  const followUp =
    lastProposal?.custom_follow_up?.question_id === next?.id
      ? lastProposal?.custom_follow_up
      : null;
  async function request(path: string, body?: unknown) {
    const r = await fetch(
      path,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : undefined,
    );
    const result = await r.json();
    if (!r.ok)
      throw new Error(result.error?.message ?? "Unable to save. Try again.");
    return result.data;
  }
  async function reload() {
    const fresh = await request(base + "/conversation");
    setData(fresh);
    return fresh;
  }
  async function send(retry?: Turn) {
    const submission = retry
      ? { requestId: retry.request_id, message: retry.message }
      : (pending.current ?? { requestId: crypto.randomUUID(), message });
    if (!submission.message.trim()) return;
    pending.current = submission;
    setHasPending(true);
    setBusy(true);
    setError("");
    setNotice("Preparing follow-up. Your message is being saved.");
    try {
      const fresh: State = await request(base + "/conversation", submission);
      setData(fresh);
      pending.current = null;
      setHasPending(false);
      setMessage("");
      setNotice("Conversation saved.");
      requestAnimationFrame(() => {
        latest.current?.scrollIntoView({
          block: "nearest",
          behavior: "instant",
        });
        composer.current?.focus({ preventScroll: true });
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection interrupted. Retry the same message.",
      );
      setNotice("");
    } finally {
      setBusy(false);
    }
  }
  async function mutate(body: unknown) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(base, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error?.message ?? "Unable to save");
      await reload();
      setNotice("Saved. Coverage and dependent answers recalculated.");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function transition(status: string) {
    if (
      await mutate({
        operation: "transition",
        transition: {
          status,
          expectedVersion: data.session.version,
          reviewNote,
        },
      })
    )
      setReview(false);
  }
  const total = data.coverage.domains.reduce((n, d) => n + d.required, 0),
    known = total - data.coverage.missingRequired.length;
  return (
    <div className="conversation-page">
      <header className="conversation-heading">
        <div>
          <Link
            className="eyebrow"
            href={"/app/businesses/" + data.session.tenant_id + "/discover"}
          >
            Discovery / All interviews
          </Link>
          <h1>
            Understand the business.
            <br />
            <em>Before changing it.</em>
          </h1>
          <p className="conversation-subtitle">
            {business} <span> / </span> Interview {data.session.id.slice(0, 8)}
          </p>
        </div>
        <div className="conversation-stamp">
          <ShieldCheck size={20} />
          <span>
            {data.mode === "mock"
              ? "Scripted preview"
              : data.mode === "live"
                ? "AI-assisted discovery"
                : "AI setup required"}
            <small>Human confirmation, always</small>
          </span>
        </div>
      </header>
      <div className="conversation-toolbar">
        <span className="conversation-status">
          {data.session.status} / {known} of {total} required facets confirmed
        </span>
        <div>
          {editable && (
            <button
              disabled={busy || refreshing}
              onClick={() =>
                transition(
                  data.session.status === "active" ? "paused" : "active",
                )
              }
            >
              <Pause size={14} />
              {data.session.status === "active" ? "Pause" : "Resume interview"}
            </button>
          )}
          <button onClick={() => setReview(true)}>Review gaps</button>
          <Link href={"?view=debug"}>Structured editor</Link>
          {["review", "completed"].includes(data.session.status) && (
            <Link href={`/app/businesses/${data.session.tenant_id}/blueprint`}>
              Review operating blueprint
            </Link>
          )}
        </div>
      </div>
      <div className="conversation-layout">
        <section
          className="conversation-canvas"
          aria-label="Business interview"
        >
          <div className="conversation-intro">
            <span className="eyebrow">
              01 / Establish the operating contract
            </span>
            <h2>Let’s start with the work.</h2>
            <p>
              We’ll explore how this business runs, one question at a time. I’ll
              separate what you confirm from what we still need to learn.
              Nothing here activates an operation.
            </p>
          </div>
          <ol
            className="conversation-transcript"
            aria-label="Saved conversation"
          >
            {data.turns.map((t) => {
              const out = agentOutputSchema.safeParse(t.output).data;
              return (
                <li key={t.id}>
                  <div className="conversation-person">
                    <span>
                      You{" "}
                      <time dateTime={t.created_at}>
                        {new Date(t.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </span>
                    <p>{t.message}</p>
                  </div>
                  {t.status === "succeeded" && out ? (
                    <div className="conversation-response">
                      <span className="eyebrow">
                        VSI /{" "}
                        {t.model === "mock-script.v1"
                          ? "Scripted response"
                          : "Suggested interpretation"}
                      </span>
                      <p>{out.assistant_reply}</p>
                      {out.explanation_for_user && (
                        <small>{out.explanation_for_user}</small>
                      )}
                      {out.sensitivity_flags.includes("manual_assessment") && (
                        <p className="conversation-warning">
                          Manual assessment required. Do not share sensitive
                          records. No activation is available.
                        </p>
                      )}
                      {out.contradictions.map((c, i) => (
                        <p className="conversation-warning" key={i}>
                          {c}
                        </p>
                      ))}
                      {out.unknowns.length > 0 && (
                        <p>Still unknown: {out.unknowns.join("; ")}</p>
                      )}
                      {out.new_facts.length > 0 && (
                        <div className="conversation-proposals">
                          <span className="eyebrow">
                            Proposed facts / confirm before use
                          </span>
                          {out.new_facts.map((f) => {
                            const saved = data.answers.find(
                              (a) =>
                                a.question_id === f.question_id &&
                                !a.is_unknown &&
                                !a.needs_revalidation &&
                                a.value === f.value,
                            );
                            return (
                              <div
                                className="conversation-fact"
                                key={f.question_id}
                              >
                                <div>
                                  <small>
                                    {f.question_id} / {f.kind}
                                  </small>
                                  <p>{f.value}</p>
                                  <details>
                                    <summary>Source quote</summary>
                                    <q>{f.quote}</q>
                                  </details>
                                </div>
                                {saved ? (
                                  <span className="conversation-confirmed">
                                    <Check size={14} />
                                    Confirmed
                                  </span>
                                ) : (
                                  <button
                                    disabled={!active || busy}
                                    onClick={() =>
                                      setEdit({
                                        id: f.question_id,
                                        value: f.value,
                                        raw: t.message,
                                        unknown: false,
                                        reason: "",
                                      })
                                    }
                                  >
                                    Review fact
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <small className="conversation-usage">
                        {t.input_tokens === null
                          ? "Usage unavailable"
                          : `${t.input_tokens} input / ${t.output_tokens} output tokens`}
                        {t.estimated_cost_usd !== null
                          ? ` / Estimated $${Number(t.estimated_cost_usd).toFixed(5)}`
                          : " / Cost unavailable"}
                      </small>
                    </div>
                  ) : (
                    <div className="conversation-response">
                      <p>
                        {t.status === "pending"
                          ? "This follow-up is pending. Reload to check it, or retry after 90 seconds if interrupted."
                          : `Follow-up unavailable (${t.error_code}). Your original message is saved; confirmed facts are unchanged.`}
                      </p>
                      {editable && t.attempt < 2 && (
                        <button
                          disabled={busy || !active}
                          onClick={() => send(t)}
                        >
                          Retry follow-up
                        </button>
                      )}
                      <button
                        disabled={busy}
                        onClick={() =>
                          reload().catch(() =>
                            setError(
                              "Unable to reload. Check your connection.",
                            ),
                          )
                        }
                      >
                        Reload conversation
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <div ref={latest} className="conversation-current">
            <span className="eyebrow">Next / {next?.domain ?? "Review"}</span>
            <h2>
              {followUp?.prompt ??
                next?.prompt ??
                "The required record is ready for your review."}
            </h2>
            <p>
              {next?.followUp ??
                "Review sources and unresolved assumptions before any future blueprint."}
            </p>
            {active && next && (
              <div className="conversation-suggestions">
                <button
                  onClick={() => {
                    setMessage("A typical example is ");
                    composer.current?.focus();
                  }}
                >
                  Describe an example
                </button>
                <button
                  onClick={() =>
                    setEdit({
                      id: next.id,
                      value: "",
                      raw: "",
                      unknown: true,
                      reason: "",
                    })
                  }
                >
                  Skip or mark uncertain
                </button>
              </div>
            )}
          </div>
          <div className="conversation-composer">
            <p role="status" aria-live="polite">
              {refreshing
                ? "Loading saved conversation…"
                : busy
                  ? "Preparing follow-up…"
                  : notice || "Saved facts stay under your control."}
            </p>
            {error && (
              <p role="alert" className="conversation-warning">
                {error}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <label className="sr-only" htmlFor="discovery-message">
                Your answer
              </label>
              <textarea
                ref={composer}
                id="discovery-message"
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  pending.current = null;
                  setHasPending(false);
                }}
                maxLength={2000}
                placeholder={
                  active
                    ? "Describe how it works. An example helps."
                    : "Resume the interview to continue."
                }
                disabled={!active || busy || data.mode === "unconfigured"}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <button
                aria-label="Send answer"
                disabled={
                  !active ||
                  busy ||
                  !message.trim() ||
                  data.mode === "unconfigured"
                }
              >
                <ArrowUp size={20} />
              </button>
            </form>
            <div>
              <small>Ctrl / ⌘ + Enter to send · {message.length}/2000</small>
              <small>No credentials or sensitive records</small>
            </div>
            {hasPending && !busy && (
              <button onClick={() => send()}>Retry saved submission</button>
            )}
            {data.mode === "unconfigured" && (
              <p>
                Enable MOCK_AI=true locally, or configure the server model and
                API key. The structured editor remains available.
              </p>
            )}
          </div>
        </section>
        <aside className="conversation-inspector">
          <details open>
            <summary>
              What VSI has learned <span>{known}</span>
            </summary>
            <p>Confirmed by you. Proposals do not count as coverage.</p>
            {data.answers.length ? (
              data.answers.map((a) => (
                <div className="conversation-learned" key={a.id}>
                  <small>
                    {a.question_id} /{" "}
                    {a.needs_revalidation
                      ? "Revalidation needed"
                      : a.is_unknown
                        ? "Unknown"
                        : "Confirmed"}
                  </small>
                  <p>{a.is_unknown ? "Not established" : a.value}</p>
                  <small>
                    Edited {new Date(a.updated_at).toLocaleDateString()} /{" "}
                    {a.source_type}
                  </small>
                  <button
                    aria-label={"Edit " + a.question_id}
                    disabled={!active || busy}
                    onClick={() =>
                      setEdit({
                        id: a.question_id,
                        value: a.value,
                        raw: a.value || "Previously recorded as unknown",
                        unknown: a.is_unknown,
                        reason: "",
                      })
                    }
                  >
                    <Pencil size={13} />
                    Revisit
                  </button>
                </div>
              ))
            ) : (
              <p className="conversation-empty">
                No confirmed facts yet. Tell us about the business, then review
                what we’ve understood.
              </p>
            )}
          </details>
          <details className="conversation-domains">
            <summary>
              Coverage / {data.coverage.missingRequired.length} gaps
            </summary>
            {data.coverage.domains.map((d) => (
              <div key={d.id}>
                <span>{d.label}</span>
                <small>
                  {d.answered}/{d.required}
                </small>
              </div>
            ))}
          </details>
          <div className="conversation-boundary">
            <ShieldCheck size={18} />
            <p>
              Discovery is learning.
              <br />
              It is never permission.
            </p>
            <small>
              Blueprint generation comes next. All external operations remain
              disabled.
            </small>
          </div>
        </aside>
      </div>
      {edit && (
        <Modal
          title={edit.unknown ? "Record uncertainty" : "Review a fact"}
          onClose={() => setEdit(null)}
        >
          <form
            className="foundation-form conversation-edit"
            onSubmit={async (e) => {
              e.preventDefault();
              const existing = data.answers.some(
                (a) => a.question_id === edit.id,
              );
              const ok = await mutate({
                operation: "answer",
                answer: {
                  questionId: edit.id,
                  raw: edit.raw,
                  value: edit.unknown ? "" : edit.value,
                  unknown: edit.unknown,
                  sourceType: "user",
                  references: [],
                  correction: existing ? edit.reason : "",
                  expectedVersion: data.session.version,
                },
              });
              if (ok) setEdit(null);
            }}
          >
            <p>{questions.find((q) => q.id === edit.id)?.prompt}</p>
            <label>
              Source / your explanation
              <textarea
                aria-label="Fact source"
                required
                maxLength={2000}
                value={edit.raw}
                onChange={(e) => setEdit({ ...edit, raw: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={edit.unknown}
                onChange={(e) =>
                  setEdit({ ...edit, unknown: e.target.checked })
                }
              />
              Uncertain or skipped: keeps this coverage gap open
            </label>
            {!edit.unknown && (
              <label>
                Confirmed value
                {questions.find((q) => q.id === edit.id)?.kind === "choice" ? (
                  <select
                    aria-label="Confirmed value"
                    value={edit.value}
                    onChange={(e) =>
                      setEdit({ ...edit, value: e.target.value })
                    }
                  >
                    {questions
                      .find((q) => q.id === edit.id)
                      ?.choices.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                  </select>
                ) : (
                  <textarea
                    aria-label="Confirmed value"
                    required
                    maxLength={1000}
                    value={edit.value}
                    onChange={(e) =>
                      setEdit({ ...edit, value: e.target.value })
                    }
                  />
                )}
              </label>
            )}
            {data.answers.some((a) => a.question_id === edit.id) && (
              <label>
                Reason for correction
                <input
                  required
                  minLength={5}
                  maxLength={500}
                  value={edit.reason}
                  onChange={(e) => setEdit({ ...edit, reason: e.target.value })}
                />
              </label>
            )}
            <p>
              Changing a foundational fact reopens dependent answers for review.
              Skipping requires an explanation in the source field.
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="button button-primary" disabled={busy}>
              Confirm and save
            </button>
          </form>
        </Modal>
      )}
      {review && (
        <Modal
          title="Review the operating record"
          onClose={() => setReview(false)}
        >
          <div className="conversation-review">
            <h2>
              {data.coverage.missingRequired.length} facets still need
              attention.
            </h2>
            <p>
              A review preserves these gaps. It does not activate a blueprint or
              external operation.
            </p>
            <ul>
              {data.coverage.domains
                .filter((d) => d.missing.length)
                .map((d) => (
                  <li key={d.id}>
                    {d.label}: {d.missing.length} unresolved
                  </li>
                ))}
            </ul>
            {data.session.review_note && (
              <p>Saved review note: {data.session.review_note}</p>
            )}
            <label>
              Review note
              <textarea
                aria-label="Review note"
                value={reviewNote}
                maxLength={1000}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button
              className="button button-primary"
              disabled={
                !editable ||
                busy ||
                reviewNote.trim().length < 12 ||
                !["draft", "active", "paused"].includes(data.session.status)
              }
              onClick={() => transition("review")}
            >
              Save review with gaps
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
