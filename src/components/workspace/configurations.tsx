"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ConfigurationState } from "@/lib/configurations/server";
import { EmptyState, PageHeader } from "./primitives";

export function ConfigurationWorkbench({
  initial,
}: {
  initial: ConfigurationState;
}) {
  const { config: c, tenantId, blueprints, metrics, runs } = initial;
  const [blueprintId, setBlueprint] = useState(blueprints[0]?.id ?? "");
  const b = blueprints.find((b) => b.id === blueprintId);
  const [proposalId, setProposal] = useState(
    b?.proposals.find((p) => p.id === "operating_configuration")?.id ??
      b?.proposals[0]?.id ??
      "",
  );
  const [acknowledge, setAcknowledge] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const router = useRouter(),
    base = `/app/businesses/${tenantId}`;
  async function instantiate() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/businesses/${tenantId}/configurations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation: "instantiate",
          blueprintId,
          proposalId,
          requestId,
          acknowledge,
        }),
      });
      const body = await r.json();
      if (!r.ok)
        throw new Error(
          body.error?.message ?? "Unable to create draft. Refresh and retry.",
        );
      router.push(base + "/workflows?workflow=" + body.data.selectedId);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection unavailable. Retry with the same request.",
      );
      setBusy(false);
    }
  }
  if (!c)
    return (
      <div className="ws-content">
        <PageHeader
          eyebrow="Configurations"
          title="A deliberate starting point."
          description="Agency and wholesaling rehearsals are available for matching business types."
        />
        <EmptyState
          title="No reference configuration for this business type."
          description="Continue discovery and design your own reviewed workflow. This catalog does not imply support for every industry."
        />
        <Link className="button button-secondary" href={base + "/discover"}>
          Open discovery
        </Link>
      </div>
    );
  return (
    <div className="cfg-page ws-content">
      <PageHeader
        eyebrow={`Configurations / v${c.version} / simulation only`}
        title={c.name + "."}
        description={c.summary}
      />
      <nav className="cfg-journey" aria-label="Configuration journey">
        {[
          ["discover", "1. Discover"],
          ["blueprint", "2. Review blueprint"],
          ["workflows", "3. Review workflow"],
          ["operations", "4. Run tasks"],
          ["approvals", "5. Review actions"],
        ].map(([path, text]) => (
          <Link key={path} href={base + "/" + path}>
            {text}
          </Link>
        ))}
      </nav>
      <div className="cfg-layout">
        <section aria-labelledby="cfg-path">
          <h2 id="cfg-path">The proposed operating path</h2>
          <ol className="cfg-path">
            {c.steps.map((s, i) => (
              <li key={s.id}>
                <span className="cfg-number">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{s.label}</h3>
                  <p>{s.description}</p>
                  <small>Evidence: {s.proof}</small>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <aside className="cfg-inspector">
          <section>
            <h2>Readiness & boundaries</h2>
            <p className="cfg-disabled">External execution disabled</p>
            <ul>
              {c.blockers.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <details>
              <summary>Disabled features</summary>
              <ul>
                {c.disabled_features.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
            <p>
              Each task has a 24-hour timeout and an exception route to the
              accountable tenant owner. Timers are checked on Continue;
              notifications are not sent.
            </p>
          </section>
          <section>
            <h2>Create a reviewable draft</h2>
            <p>
              Use this business’s current approved blueprint. Instantiation adds
              a draft; review every node in Workflow Studio before publishing
              for simulation.
            </p>
            {blueprints.length ? (
              <>
                <label>
                  Approved blueprint
                  <select
                    value={blueprintId}
                    onChange={(e) => {
                      setRequestId(crypto.randomUUID());
                      setBlueprint(e.target.value);
                      const next = blueprints.find(
                        (x) => x.id === e.target.value,
                      );
                      setProposal(
                        next?.proposals.find(
                          (p) => p.id === "operating_configuration",
                        )?.id ??
                          next?.proposals[0]?.id ??
                          "",
                      );
                    }}
                  >
                    <option value="" disabled>
                      Select a blueprint
                    </option>
                    {blueprints.map((b) => (
                      <option key={b.id} value={b.id}>
                        Version {b.version}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Source workflow proposal
                  <select
                    value={proposalId}
                    onChange={(e) => {
                      setProposal(e.target.value);
                      setRequestId(crypto.randomUUID());
                    }}
                  >
                    {b?.proposals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cfg-check">
                  <input
                    type="checkbox"
                    checked={acknowledge}
                    onChange={(e) => setAcknowledge(e.target.checked)}
                  />
                  I acknowledge the gaps and will review this synthetic
                  configuration.
                </label>
                <button
                  className="button button-primary"
                  disabled={
                    busy || !acknowledge || !proposalId || !initial.writable
                  }
                  onClick={() => void instantiate()}
                >
                  {busy ? "Creating draft…" : "Create configuration draft"}
                </button>
              </>
            ) : (
              <p>
                No matching current approved blueprint.{" "}
                <Link href={base + "/blueprint"}>
                  Generate and review a blueprint
                </Link>{" "}
                after discovery.
              </p>
            )}
            <p role="alert">{error}</p>
            <p role="status">{busy ? "Saving a tenant-owned draft…" : ""}</p>
          </section>
          <section>
            <h2>Configuration contract</h2>
            <details>
              <summary>Entities & data categories</summary>
              <p>{c.entities.join(" · ")}</p>
              <ul>
                {c.data_categories.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p>
                These are proposed domain concepts held in simulation inputs,
                outputs and evidence; no new live CRM tables are implied.
              </p>
            </details>
            <details>
              <summary>Bounded agent modules</summary>
              <ul>
                {c.agents.map((a) => (
                  <li key={a.name}>
                    {a.name}: {a.capability} (fixture only)
                  </li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Distinct discovery questions</summary>
              <ul>
                {c.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Synthetic run input</summary>
              <p>
                Use the following as the complete run input in Operations. Human
                gates declare their required outputs in the step inspector.
              </p>
              <pre>
                {JSON.stringify(
                  { record: c.sample_record, ...c.sample_fields },
                  null,
                  2,
                )}
              </pre>
            </details>
          </section>
        </aside>
      </div>
      <section className="cfg-results">
        <h2>Workspace simulation outcomes</h2>
        <p>
          Latest {metrics.sampledRuns} runs (maximum 100), across this
          business’s workflows. Counts are rehearsal states, not revenue,
          automation or legal readiness.
        </p>
        <dl>
          {[
            ["Completed", metrics.completed],
            ["Failed / blocked", metrics.blocked],
            ["Waiting for a human", metrics.waiting],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {runs.length ? (
          <ul>
            {runs.slice(0, 10).map((r) => (
              <li key={r.id}>
                <Link href={base + "/operations?run=" + r.id}>{r.name}</Link>
                <span>{r.status.replaceAll("_", " ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            No simulations yet. Publish a reviewed draft, then start in
            Operations.
          </p>
        )}
      </section>
    </div>
  );
}
