"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  questions,
  framework,
  applicableAnswers,
  classifyAutonomy,
  type Answer,
  type Message,
  type Revision,
  type AnswerInput,
} from "@/lib/discovery/model";
import type { readSession } from "@/lib/data/discovery";
type Interview = Awaited<ReturnType<typeof readSession>>;
export function NewInterview({
  tenantId,
  disabled,
}: {
  tenantId: string;
  disabled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div>
      <button
        className="button button-primary"
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const response = await fetch(
              "/api/businesses/" + tenantId + "/discovery",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{}",
              },
            );
            const body = await response.json();
            if (!response.ok)
              throw new Error(
                body.error?.message ?? "Unable to create interview",
              );
            router.push(
              "/app/businesses/" + tenantId + "/discover/" + body.data.id,
            );
            router.refresh();
          } catch (e) {
            setError(
              e instanceof Error
                ? e.message
                : "Check your connection and try again.",
            );
            setBusy(false);
          }
        }}
      >
        {busy ? "Creating interview..." : "Start interview"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function InterviewDebug({
  initial,
  history,
  editable,
}: {
  initial: Interview;
  history: { messages: Message[]; revisions: Revision[] };
  editable: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [questionId, setQuestionId] = useState(
    initial.next?.id ?? "identity.business_type",
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const selected = questions.find((q) => q.id === questionId)!;
  const previous = data.answers.find((a) => a.question_id === questionId);
  const available = applicableAnswers(data.answers);
  const endpoint =
    "/api/businesses/" +
    data.session.tenant_id +
    "/discovery/" +
    data.session.id;
  async function mutate(input: unknown) {
    setBusy(true);
    setNotice("");
    setFailed(false);
    try {
      const r = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await r.json();
      if (!r.ok)
        throw new Error(
          body.error?.code === "CONFLICT"
            ? "This interview changed in another tab. Reload before saving."
            : (body.error?.message ?? "Unable to save"),
        );
      setData(body.data);
      setNotice("Saved to this interview. Audit history updated.");
      router.refresh();
      return true;
    } catch (e) {
      setFailed(true);
      setNotice(
        e instanceof Error ? e.message : "Check your connection and retry.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="ws-metadata">
        <span>
          Status <strong>{data.session.status}</strong>
        </span>
        <span>
          Schema <strong>{data.session.schema_version}</strong>
        </span>
        <span>
          Revision <strong>{data.session.version}</strong>
        </span>
      </div>
      <p>
        Deterministic developer view. No model calls. Raw answers and references
        cannot grant permissions. Do not enter credentials or personal customer
        data.
      </p>
      {notice && (
        <p
          className={"form-notice " + (failed ? "error" : "success")}
          role={failed ? "alert" : "status"}
        >
          {notice}
        </p>
      )}
      <div className="discovery-controls">
        {editable && (
          <>
            {["draft", "paused", "review", "completed"].includes(
              data.session.status,
            ) && (
              <button
                className="button button-secondary"
                disabled={busy}
                onClick={() =>
                  mutate({
                    operation: "transition",
                    transition: {
                      status: "active",
                      expectedVersion: data.session.version,
                      reviewNote: "",
                    },
                  })
                }
              >
                Resume interview
              </button>
            )}
            {data.session.status === "active" && (
              <button
                className="button button-secondary"
                disabled={busy}
                onClick={() =>
                  mutate({
                    operation: "transition",
                    transition: {
                      status: "paused",
                      expectedVersion: data.session.version,
                      reviewNote: "",
                    },
                  })
                }
              >
                Pause interview
              </button>
            )}
            {["active", "review"].includes(data.session.status) && (
              <button
                className="button button-secondary"
                disabled={busy || !data.coverage.ready}
                onClick={() =>
                  mutate({
                    operation: "transition",
                    transition: {
                      status: "completed",
                      expectedVersion: data.session.version,
                      reviewNote: "",
                    },
                  })
                }
              >
                Mark complete
              </button>
            )}
          </>
        )}
      </div>
      <div className="discovery-grid">
        <section>
          <h2>Next question</h2>
          <p>
            {data.next?.prompt ??
              "All required facets are covered. Review contradictions and optional questions before completion."}
          </p>
          <p className="form-help">{data.next?.reason}</p>
          <label className="discovery-select">
            Question to answer or correct
            <select
              aria-label="Question to answer or correct"
              value={questionId}
              onChange={(e) => setQuestionId(e.target.value)}
            >
              {available.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.id}
                  {q.required ? " *" : " (optional)"}
                </option>
              ))}
            </select>
          </label>
          <AnswerEditor
            key={questionId}
            question={selected}
            previous={previous}
            raw={
              history.messages.find((m) => m.id === previous?.raw_message_id)
                ?.content ?? ""
            }
            version={data.session.version}
            disabled={!editable || data.session.status !== "active" || busy}
            save={(answer) => mutate({ operation: "answer", answer })}
          />
          {!editable && (
            <p>
              Read only. An owner, admin or operator can edit an active
              interview.
            </p>
          )}
          {editable && data.session.status !== "active" && (
            <p>Resume this interview to answer or correct a fact.</p>
          )}
        </section>
        <aside>
          <h2>Required coverage</h2>
          <p>
            {data.coverage.missingRequired.length} required facets unresolved.
            Coverage measures recorded detail, not factual verification.
          </p>
          {data.coverage.contradictions.length > 0 && (
            <div role="status" className="form-notice error">
              <strong>Contradictions require review</strong>
              <ul>
                {data.coverage.contradictions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <ul className="discovery-coverage">
            {data.coverage.domains.map((d) => (
              <li key={d.id}>
                <strong>{d.label}</strong>
                <span>
                  {d.answered} / {d.required}
                </span>
                {d.missing.length > 0 && (
                  <details>
                    <summary>Unanswered or stale facets</summary>
                    <p>{d.missing.join(", ")}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </div>
      <section className="discovery-review">
        <h2>Review with explicit gaps</h2>
        <p>
          Review preserves unanswered areas and contradictions. It does not mark
          the interview complete or authorize execution.
        </p>
        <label>
          Reason for review
          <textarea
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            minLength={12}
            maxLength={1000}
          />
        </label>
        <button
          className="button button-secondary"
          disabled={
            !editable ||
            busy ||
            reviewNote.trim().length < 12 ||
            !["draft", "active", "paused"].includes(data.session.status)
          }
          onClick={() =>
            mutate({
              operation: "transition",
              transition: {
                status: "review",
                expectedVersion: data.session.version,
                reviewNote,
              },
            })
          }
        >
          Request review with gaps
        </button>
        {data.session.review_note && (
          <p>Recorded review note: {data.session.review_note}</p>
        )}
      </section>
      <section>
        <h2>Normalized answers</h2>
        <ul className="discovery-history">
          {data.answers.map((a) => (
            <li key={a.id}>
              <strong>{a.question_id}</strong>
              <p>{a.is_unknown ? "Unknown" : a.value}</p>
              <p>
                Revision {a.revision} /{" "}
                {a.needs_revalidation ? "Needs revalidation" : "Current"} /{" "}
                {a.source_type}
              </p>
              <button
                className="text-link"
                disabled={
                  !available.some((question) => question.id === a.question_id)
                }
                onClick={() => {
                  setQuestionId(a.question_id);
                  document
                    .getElementById("answer-editor")
                    ?.scrollIntoView({ block: "start" });
                }}
              >
                Review or correct answer
              </button>
            </li>
          ))}
        </ul>
        <details>
          <summary>Raw transcript (latest 100 entries)</summary>
          {history.messages.map((m) => (
            <article className="discovery-history-entry" key={m.id}>
              <strong>
                {m.question_id} / revision {m.revision}
              </strong>
              <p>{m.content}</p>
              <small>
                {m.source_type} / {m.created_at} / actor {m.answered_by}
              </small>
            </article>
          ))}
        </details>
        <details>
          <summary>Normalized revision history (latest 100 entries)</summary>
          {history.revisions.map((r) => (
            <article className="discovery-history-entry" key={r.id}>
              <strong>
                {r.question_id} / revision {r.revision}
              </strong>
              <p>{r.is_unknown ? "Unknown" : r.value}</p>
              <p>
                Correction: {r.correction || "Initial answer"} / Source:{" "}
                {r.source_type}
              </p>
              <p>{r.references.join(", ")}</p>
            </article>
          ))}
        </details>
      </section>
      <Link
        className="text-link"
        href={"/app/businesses/" + data.session.tenant_id + "/discover"}
      >
        All interviews
      </Link>
    </>
  );
}
function AnswerEditor({
  question,
  previous,
  raw,
  version,
  disabled,
  save,
}: {
  question: (typeof questions)[number];
  previous?: Answer;
  raw: string;
  version: number;
  disabled: boolean;
  save: (a: AnswerInput) => Promise<boolean>;
}) {
  const [value, setValue] = useState(previous?.value ?? "");
  const [rawText, setRaw] = useState(raw);
  const [unknown, setUnknown] = useState(previous?.is_unknown ?? false);
  const [source, setSource] = useState<"user" | "document_reference">("user");
  const [references, setReferences] = useState(
    previous?.references.join("\n") ?? "",
  );
  const [correction, setCorrection] = useState("");
  const [invalid, setInvalid] = useState("");
  const domain = framework.domains.find((d) => d.id === question.domain)!;
  return (
    <form
      id="answer-editor"
      className="foundation-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setInvalid("");
        const input = {
          questionId: question.id,
          raw: rawText,
          value: unknown ? "" : value,
          unknown,
          sourceType: source,
          references: references
            .split("\n")
            .map((r) => r.trim())
            .filter(Boolean),
          correction,
          expectedVersion: version,
        };
        const { answerInputSchema } = await import("@/lib/discovery/model");
        const parsed = answerInputSchema.safeParse(input);
        if (!parsed.success) {
          setInvalid(parsed.error.issues.map((i) => i.message).join(". "));
          return;
        }
        await save(parsed.data);
      }}
    >
      <h3>{question.prompt}</h3>
      <p className="form-help">
        {question.required ? "Required" : "Optional"} / {domain.sensitivity}.
        Suggested evidence: {question.evidence.join(", ")}. Dependencies:{" "}
        {question.dependencies.join(", ") || "None"}.
      </p>
      <label>
        Raw response
        <textarea
          name="raw"
          aria-label="Raw response"
          value={rawText}
          onChange={(e) => setRaw(e.target.value)}
          required
          maxLength={2000}
          disabled={disabled}
        />
      </label>
      <label className="discovery-check">
        <input
          type="checkbox"
          checked={unknown}
          onChange={(e) => setUnknown(e.target.checked)}
          disabled={disabled}
        />
        This fact is unknown
      </label>
      <label>
        Normalized answer
        {question.kind === "choice" ? (
          <select
            aria-label="Normalized answer"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required={!unknown}
            disabled={disabled || unknown}
          >
            <option value="">Select a value</option>
            {question.choices.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        ) : (
          <textarea
            aria-label="Normalized answer"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required={!unknown}
            maxLength={1000}
            disabled={disabled || unknown}
          />
        )}
      </label>
      {question.id.startsWith("involvement.") && (
        <p className="form-notice">
          Proposed interpretation of raw intent:{" "}
          {classifyAutonomy(question.id, rawText).mode}. Confirm using the
          normalized choice. Percentages and automatic-operation requests
          require review. External execution remains disabled.
        </p>
      )}
      <label>
        Source type
        <select
          value={source}
          onChange={(e) =>
            setSource(e.target.value as "user" | "document_reference")
          }
          disabled={disabled}
        >
          <option value="user">User statement</option>
          <option value="document_reference">
            Document reference (not verified)
          </option>
        </select>
      </label>
      <label>
        References (up to 3 URLs or file:UUID entries, one per line)
        <textarea
          value={references}
          onChange={(e) => setReferences(e.target.value)}
          disabled={disabled}
        />
      </label>
      {previous && (
        <label>
          Correction or revalidation reason
          <input
            value={correction}
            onChange={(e) => setCorrection(e.target.value)}
            required
            minLength={5}
            maxLength={500}
            disabled={disabled}
          />
        </label>
      )}
      {invalid && (
        <p role="alert" className="form-notice error">
          {invalid}
        </p>
      )}
      <button className="button button-primary" disabled={disabled}>
        Save answer
      </button>
    </form>
  );
}
