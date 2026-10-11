"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Node,
  type NodeProps,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowUpRight,
  Check,
  FileText,
  GitBranch,
  LayoutList,
  Plus,
  Redo2,
  ShieldCheck,
  Undo2,
  Upload,
} from "lucide-react";
import { Modal } from "./shell";
import { PageHeader, EmptyState } from "./primitives";
import type { Tenant } from "@/lib/supabase/database.types";
import type { WorkflowState } from "@/lib/data/workflows";
import {
  graphSchema,
  graphIssues,
  kinds,
  kindLabels,
  workflowDiff,
  exportSchema,
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowEdge,
} from "@/lib/workflows/model";
import { makeNode, ruleText } from "@/lib/workflows/fixtures";
type FlowNode = Node<{ step: WorkflowNode; reviewed: boolean }, "step">;
function StepNode({ data, selected }: NodeProps<FlowNode>) {
  const n = data.step;
  return (
    <div
      className={`wf-node ${selected ? "is-selected" : ""} actor-${n.actor}`}
    >
      <Handle type="target" position={Position.Left} />
      <span className="wf-node-kind">
        {n.actor === "human" ? (
          <ShieldCheck size={16} />
        ) : (
          <GitBranch size={16} />
        )}{" "}
        {kindLabels[n.kind]}
      </span>
      <strong>{n.label}</strong>
      <span>
        {n.actor} · {data.reviewed ? "Reviewed" : "Needs review"}
      </span>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const nodeTypes = { step: StepNode };
const desktopQuery = "(min-width: 1100px)";
const subscribeViewport = (notify: () => void) => {
  const q = window.matchMedia(desktopQuery);
  q.addEventListener("change", notify);
  return () => q.removeEventListener("change", notify);
};
const desktopSnapshot = () => window.matchMedia(desktopQuery).matches;
type Dialog =
  | "create"
  | "intake"
  | "compare"
  | "publish"
  | "review"
  | "sources"
  | "import"
  | "audit"
  | null;
export function WorkflowStudio({
  tenant,
  initial,
  selectedId,
}: {
  tenant: Tenant;
  initial: WorkflowState;
  selectedId: string | null;
}) {
  const first =
    initial.workflows.find((w) => w.id === selectedId) ?? initial.workflows[0];
  const [state, setState] = useState(initial),
    [selected, setSelected] = useState(first?.id ?? null),
    [graph, setGraph] = useState<WorkflowGraph | null>(first?.content ?? null),
    [nodeId, setNodeId] = useState(first?.content.nodes[0]?.id ?? "");
  const [dialog, setDialog] = useState<Dialog>(null),
    [chosenMode, setMode] = useState<"outline" | "canvas" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [issues, setIssues] = useState<string[]>([]);
  const [undo, setUndo] = useState<WorkflowGraph[]>([]),
    [redo, setRedo] = useState<WorkflowGraph[]>([]),
    [notes, setNotes] = useState(""),
    [ack, setAck] = useState(false),
    [importText, setImportText] = useState("");
  const [blueprintId, setBlueprintId] = useState(
      initial.blueprints.find((b) => !b.stale)?.id ?? "",
    ),
    [proposalId, setProposalId] = useState(""),
    [compareId, setCompareId] = useState("");
  const [fieldError, setFieldError] = useState("");
  const intakeRequest = useRef(crypto.randomUUID());
  const dragSnapshot = useRef<WorkflowGraph | null>(null);
  const isDesktop = useSyncExternalStore(
    subscribeViewport,
    desktopSnapshot,
    () => false,
  );
  const mode = chosenMode ?? (isDesktop ? "canvas" : "outline");
  const api = `/api/businesses/${tenant.id}/workflows`,
    sourceApi = `/api/businesses/${tenant.id}/sops`;
  const current = state.workflows.find((w) => w.id === selected),
    node = graph?.nodes.find((n) => n.id === nodeId);
  const writable =
      ["owner", "admin", "operator"].includes(state.role) &&
      tenant.status === "active",
    reviewer = ["owner", "operator"].includes(state.role) && writable;
  const editable = writable && current?.status === "draft",
    dirty =
      !!graph && JSON.stringify(graph) !== JSON.stringify(current?.content);
  const reviewed = new Set(
    state.reviews
      .filter(
        (r) =>
          r.workflow_id === selected &&
          r.revision === current?.revision &&
          r.reviewed_by === state.userId,
      )
      .map((r) => r.node_id),
  );
  const approved = state.blueprints.filter((b) => !b.stale),
    chosen = approved.find((b) => b.id === blueprintId),
    proposals =
      chosen?.content.categories.find((c) => c.id === "workflows")?.items ?? [];
  const compare =
    state.workflows.find((w) => w.id === compareId) ??
    state.workflows.find(
      (w) => w.workflow_key === current?.workflow_key && w.id !== selected,
    );
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const click = (e: MouseEvent) => {
      if (
        dirty &&
        (e.target as Element).closest("a[href]") &&
        !window.confirm("Leave without saving this workflow?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  function selectWorkflow(id: string, rows = state.workflows) {
    const w = rows.find((w) => w.id === id);
    if (!w) return;
    if (dirty && !window.confirm("Discard unsaved workflow changes?")) return;
    setSelected(id);
    setGraph(w.content);
    setNodeId(w.content.nodes[0].id);
    setUndo([]);
    setRedo([]);
    setIssues([]);
    setNotes("");
    window.history.replaceState(null, "", `?workflow=${id}`);
  }
  function change(next: WorkflowGraph) {
    if (!editable || !graph) return;
    setUndo((h) => [...h.slice(-39), graph]);
    setRedo([]);
    setGraph(next);
    setIssues([]);
    setNotice("");
  }
  function patchNode(p: Partial<WorkflowNode>) {
    if (graph && node)
      change({
        ...graph,
        nodes: graph.nodes.map((n) => (n.id === node.id ? { ...n, ...p } : n)),
      });
  }
  async function mutate(input: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }),
        body = await response.json();
      if (!response.ok)
        throw new Error(
          [body.error?.message, ...(body.error?.details ?? [])]
            .filter(Boolean)
            .join("\n"),
        );
      const fresh = body.data as { state: WorkflowState; selectedId: string };
      setState(fresh.state);
      const w = fresh.state.workflows.find((w) => w.id === fresh.selectedId);
      if (w) {
        setSelected(w.id);
        setGraph(w.content);
        setNodeId((n) =>
          w.content.nodes.some((x) => x.id === n) ? n : w.content.nodes[0].id,
        );
        window.history.replaceState(null, "", `?workflow=${w.id}`);
      }
      setUndo([]);
      setRedo([]);
      setNotes("");
      setDialog(null);
      setNotice("Saved to this business. External execution remains disabled.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function validate(publish = false) {
    if (!graph) return false;
    const parsed = graphSchema.safeParse(graph),
      errors = parsed.success
        ? graphIssues(parsed.data, publish)
        : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    setIssues(errors);
    setNotice(
      errors.length
        ? ""
        : "Definition is valid. Review is still required before publishing.",
    );
    return !errors.length;
  }
  function add(kind: WorkflowNode["kind"]) {
    if (!graph) return;
    const id = "step_" + crypto.randomUUID().slice(0, 8);
    change({
      ...graph,
      nodes: [
        ...graph.nodes,
        makeNode(
          kind,
          id,
          kindLabels[kind],
          graph.nodes.length,
          graph.nodes[0].evidence,
        ),
      ],
    });
    setNodeId(id);
  }
  function connect(c: Connection) {
    if (!graph || !c.source || !c.target) return;
    change({
      ...graph,
      edges: [
        ...graph.edges,
        {
          id: "edge_" + crypto.randomUUID().slice(0, 8),
          source: c.source,
          target: c.target,
          outcome: "success",
          condition: null,
        },
      ],
    });
  }
  function destination(
    outcome: "success" | "failure",
    target: string,
    branch?: "equals" | "not_equals",
  ) {
    if (!graph || !node) return;
    const existing = graph.edges.find(
      (e) =>
        e.source === node.id &&
        e.outcome === outcome &&
        (!branch || e.condition?.op === branch),
    );
    const condition = branch
      ? {
          field: node.input_schema[0]?.name ?? "record",
          op: branch,
          value: "approved",
        }
      : null;
    const edge: WorkflowEdge = {
      id: existing?.id ?? "edge_" + crypto.randomUUID().slice(0, 8),
      source: node.id,
      target,
      outcome,
      condition: existing?.condition ?? condition,
    };
    change({
      ...graph,
      edges: [
        ...graph.edges.filter((e) => e.id !== existing?.id),
        ...(target ? [edge] : []),
      ],
    });
  }
  async function upload(form: FormData) {
    setBusy(true);
    setError("");
    form.set("requestId", intakeRequest.current);
    try {
      const r = await fetch(sourceApi, { method: "POST", body: form }),
        json = await r.json();
      if (!r.ok) throw new Error(json.error?.message ?? "Intake failed.");
      setState(json.data.state);
      const w = json.data.state.workflows.find(
        (w: { id: string }) => w.id === json.data.selectedId,
      );
      setSelected(w.id);
      setGraph(w.content);
      setNodeId(w.content.nodes[0].id);
      setUndo([]);
      setRedo([]);
      setDialog(null);
      setNotice(
        "Untrusted SOP draft saved. Review every step and unknown before simulation.",
      );
      window.history.replaceState(null, "", `?workflow=${w.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  async function removeOriginal(id: string) {
    if (
      !window.confirm(
        "Delete this original file now? Extracted text and review history will remain.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`${sourceApi}/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ operation: "delete_original" }),
        }),
        j = await r.json();
      if (!r.ok) throw new Error(j.error?.message);
      const refreshed = await fetch(api, { cache: "no-store" });
      if (!refreshed.ok) throw new Error("Reload sources to check deletion.");
      setState((await refreshed.json()).data);
      setNotice(
        j.data.deleted
          ? "Original deleted. Extracted text remains."
          : "Deletion failed; queued for automatic retry.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Deletion could not complete.");
    } finally {
      setBusy(false);
    }
  }
  function exportDefinition() {
    if (!graph || !validate()) return;
    const blob = new Blob(
        [
          JSON.stringify(
            { format: "vsi-workflow-export.v1", definition: graph },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "vsi-workflow-design.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Exported design only. Review business details before sharing.");
  }
  return (
    <section className="wf-studio">
      <PageHeader
        eyebrow="DESIGN / GOVERNED WORKFLOWS"
        title="Workflow Studio."
        description="Make the work explicit. Keep the authority human."
        action={
          <span className="wf-safety">
            <ShieldCheck size={18} /> Simulation design only
          </span>
        }
      />
      <div className="wf-library-bar">
        <label>
          Saved definition
          <select
            aria-label="Saved definition"
            value={selected ?? ""}
            onChange={(e) => selectWorkflow(e.target.value)}
          >
            <option value="" disabled>
              Select a workflow
            </option>
            {state.workflows.map((w) => (
              <option key={w.id} value={w.id}>
                {w.content.name} · v{w.version} ·{" "}
                {w.status === "draft" ? "Draft" : "Published for simulation"}
              </option>
            ))}
          </select>
        </label>
        <div className="wf-actions">
          <button
            disabled={!writable || busy || dirty}
            onClick={() => setDialog("create")}
          >
            <Plus size={17} /> From blueprint
          </button>
          <button
            disabled={!writable || busy || dirty}
            onClick={() => {
              intakeRequest.current = crypto.randomUUID();
              setDialog("intake");
            }}
          >
            <Upload size={17} /> Add SOP
          </button>
          <button disabled={busy} onClick={() => setDialog("sources")}>
            Sources ({state.sources.length})
          </button>
        </div>
      </div>
      {error && (
        <p className="wf-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="wf-notice" role="status">
          {notice}
        </p>
      )}
      {issues.length > 0 && (
        <div className="wf-error" role="alert">
          <strong>Resolve these definition issues</strong>
          <ul>
            {issues.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {!graph || !current ? (
        <EmptyState
          title="A plan becomes a process."
          description="Choose a workflow from an approved blueprint, or bring a text-based SOP. Start with an untrusted draft, make each step explicit, and review it before simulation."
        >
          <Link
            href={`/app/businesses/${tenant.id}/blueprint`}
            className="text-link"
          >
            Review your blueprint <ArrowUpRight size={18} />
          </Link>
        </EmptyState>
      ) : (
        <>
          <div className="wf-version-bar">
            <div>
              <strong>{graph.name}</strong>
              <span>
                Version {current.version} · Revision {current.revision} ·{" "}
                {dirty
                  ? "Unsaved changes"
                  : current.status === "draft"
                    ? "Saved draft"
                    : "Published for simulation"}
              </span>
            </div>
            <div className="wf-actions">
              <button
                disabled={!undo.length || busy || !editable}
                aria-label="Undo change"
                onClick={() => {
                  setRedo((r) => [graph, ...r]);
                  setGraph(undo.at(-1)!);
                  setUndo(undo.slice(0, -1));
                }}
              >
                <Undo2 size={18} />
              </button>
              <button
                disabled={!redo.length || busy || !editable}
                aria-label="Redo change"
                onClick={() => {
                  setUndo((u) => [...u, graph]);
                  setGraph(redo[0]);
                  setRedo(redo.slice(1));
                }}
              >
                <Redo2 size={18} />
              </button>
              <button onClick={() => validate(true)}>Validate</button>
              <button
                disabled={
                  busy ||
                  !editable ||
                  !dirty ||
                  !!fieldError ||
                  notes.trim().length < 5
                }
                className="wf-primary"
                onClick={() => {
                  if (validate())
                    void mutate({
                      operation: "save",
                      id: current.id,
                      revision: current.revision,
                      content: graph,
                      notes,
                    });
                }}
              >
                Save draft
              </button>
            </div>
          </div>
          <details className="wf-details">
            <summary>Outcome, trigger & workflow ownership</summary>
            <div className="wf-metadata">
              <label>
                Workflow name
                <input
                  value={graph.name}
                  maxLength={120}
                  disabled={!editable}
                  onChange={(e) => change({ ...graph, name: e.target.value })}
                />
              </label>
              <label>
                Accountable owner
                <input
                  value={graph.owner}
                  maxLength={120}
                  disabled={!editable}
                  onChange={(e) => change({ ...graph, owner: e.target.value })}
                />
              </label>
              <label>
                Business outcome
                <textarea
                  value={graph.business_outcome}
                  maxLength={1000}
                  disabled={!editable}
                  onChange={(e) =>
                    change({ ...graph, business_outcome: e.target.value })
                  }
                />
              </label>
              <label>
                Trigger
                <textarea
                  value={graph.trigger}
                  maxLength={400}
                  disabled={!editable}
                  onChange={(e) =>
                    change({ ...graph, trigger: e.target.value })
                  }
                />
              </label>
              <label>
                Workflow stage
                <input
                  value={graph.stage}
                  maxLength={80}
                  disabled={!editable}
                  onChange={(e) => change({ ...graph, stage: e.target.value })}
                />
              </label>
            </div>
          </details>
          {editable && (
            <label className="wf-change-note">
              Change explanation (required to save)
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={1000}
                placeholder="What changed and why?"
              />
            </label>
          )}
          <div className="wf-view-bar">
            <div role="group" aria-label="Editor view">
              <button
                aria-pressed={mode === "canvas"}
                onClick={() => setMode("canvas")}
              >
                <GitBranch size={17} /> Canvas
              </button>
              <button
                aria-pressed={mode === "outline"}
                onClick={() => setMode("outline")}
              >
                <LayoutList size={17} /> Accessible outline
              </button>
            </div>
            <span>
              {graph.nodes.length} steps · {graph.edges.length} transitions ·{" "}
              {dirty ? 0 : reviewed.size} reviewed by you
            </span>
          </div>
          <div className={`wf-editor view-${mode}`}>
            <aside className="wf-palette" aria-label="Step palette">
              <h2>Add a step</h2>
              <p>Drag onto the canvas, or select to add.</p>
              {kinds.map((k) => (
                <button
                  key={k}
                  disabled={!editable || busy || graph.nodes.length >= 100}
                  draggable={!!editable}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("application/vsi-step", k)
                  }
                  onClick={() => add(k)}
                >
                  <Plus size={14} />
                  {kindLabels[k]}
                </button>
              ))}
            </aside>
            <div
              className="wf-canvas-wrap"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const kind = e.dataTransfer.getData("application/vsi-step");
                if (kinds.includes(kind as WorkflowNode["kind"]))
                  add(kind as WorkflowNode["kind"]);
              }}
            >
              {mode === "canvas" ? (
                <div
                  className="wf-canvas"
                  role="region"
                  aria-label="Workflow graph"
                >
                  <ReactFlow<FlowNode>
                    nodes={graph.nodes.map((n) => ({
                      id: n.id,
                      type: "step",
                      position: n.position,
                      data: { step: n, reviewed: !dirty && reviewed.has(n.id) },
                      selected: n.id === nodeId,
                    }))}
                    edges={graph.edges.map((e) => ({
                      ...e,
                      label:
                        e.outcome +
                        (e.condition ? " · " + ruleText(e.condition) : ""),
                      type: "smoothstep",
                      style: {
                        stroke: e.outcome === "failure" ? "#875035" : "#034f46",
                      },
                    }))}
                    nodeTypes={nodeTypes}
                    onNodeClick={(_, n) => setNodeId(n.id)}
                    onNodeDragStart={() => {
                      dragSnapshot.current = graph;
                    }}
                    onNodesChange={(changes) => {
                      if (!editable) return;
                      const moved = changes.filter(
                        (c) => c.type === "position",
                      );
                      if (moved.length)
                        setGraph((g) =>
                          g
                            ? {
                                ...g,
                                nodes: g.nodes.map((n) => {
                                  const change = moved.find(
                                    (c) => c.id === n.id,
                                  );
                                  return change?.position
                                    ? { ...n, position: change.position }
                                    : n;
                                }),
                              }
                            : g,
                        );
                    }}
                    onNodeDragStop={() => {
                      if (dragSnapshot.current) {
                        const before = dragSnapshot.current;
                        setUndo((h) => [...h.slice(-39), before]);
                        setRedo([]);
                        dragSnapshot.current = null;
                      }
                    }}
                    onConnect={connect}
                    nodesDraggable={!!editable}
                    nodesConnectable={!!editable}
                    deleteKeyCode={null}
                    minZoom={0.3}
                    maxZoom={1.5}
                    defaultViewport={{ x: 24, y: 24, zoom: 1 }}
                  >
                    <Background color="#d5d8d1" gap={24} />
                    <Controls showInteractive={false} />
                  </ReactFlow>
                </div>
              ) : (
                <ol className="wf-outline" aria-label="Workflow steps">
                  {graph.nodes.map((n, i) => (
                    <li key={n.id}>
                      <button
                        aria-pressed={n.id === nodeId}
                        onClick={() => setNodeId(n.id)}
                      >
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        <div>
                          <strong>{n.label}</strong>
                          <small>
                            {kindLabels[n.kind]} · {n.actor} ·{" "}
                            {!dirty && reviewed.has(n.id)
                              ? "Reviewed"
                              : "Needs review"}
                          </small>
                        </div>
                      </button>
                      <p>
                        {graph.edges
                          .filter((e) => e.source === n.id)
                          .map(
                            (e) =>
                              `${e.outcome}: ${graph.nodes.find((n) => n.id === e.target)?.label ?? "Missing step"}${e.condition ? " (" + ruleText(e.condition) + ")" : ""}`,
                          )
                          .join(" / ") || "Terminal — no further steps"}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <aside className="wf-inspector" aria-label="Step inspector">
              {node ? (
                <>
                  <div className="wf-inspector-heading">
                    <span>STEP INSPECTOR</span>
                    <strong>{kindLabels[node.kind]}</strong>
                  </div>
                  <label>
                    Step label
                    <input
                      disabled={!editable}
                      value={node.label}
                      maxLength={100}
                      onChange={(e) => patchNode({ label: e.target.value })}
                    />
                  </label>
                  <label>
                    Job / expected result
                    <textarea
                      disabled={!editable}
                      value={node.description}
                      maxLength={1600}
                      onChange={(e) =>
                        patchNode({ description: e.target.value })
                      }
                    />
                  </label>
                  <div className="wf-field-pair">
                    <label>
                      Actor
                      <select
                        disabled={!editable}
                        value={node.actor}
                        onChange={(e) =>
                          patchNode({
                            actor: e.target.value as WorkflowNode["actor"],
                          })
                        }
                      >
                        {["human", "agent", "system"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Allowed capability
                      <select
                        disabled={!editable}
                        value={node.capability}
                        onChange={(e) =>
                          patchNode({
                            capability: e.target
                              .value as WorkflowNode["capability"],
                          })
                        }
                      >
                        {[
                          "none",
                          "summarize",
                          "classify",
                          "draft",
                          "check_evidence",
                          "simulate_connector",
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>
                    Policy category
                    <select
                      disabled={!editable}
                      value={node.policy_category}
                      onChange={(e) =>
                        patchNode({
                          policy_category: e.target
                            .value as WorkflowNode["policy_category"],
                        })
                      }
                    >
                      {[
                        "internal_analysis",
                        "human_review",
                        "simulation_only",
                      ].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Step owner
                    <input
                      disabled={!editable}
                      value={node.owner}
                      maxLength={120}
                      onChange={(e) => patchNode({ owner: e.target.value })}
                    />
                  </label>
                  <label>
                    Step stage
                    <input
                      disabled={!editable}
                      value={node.stage}
                      maxLength={80}
                      onChange={(e) => patchNode({ stage: e.target.value })}
                    />
                  </label>
                  <label>
                    Required evidence (one per line)
                    <textarea
                      disabled={!editable}
                      value={node.required_evidence.join("\n")}
                      onChange={(e) =>
                        patchNode({
                          required_evidence: e.target.value
                            .split("\n")
                            .filter(Boolean),
                        })
                      }
                    />
                  </label>
                  <label>
                    Escalation route
                    <textarea
                      disabled={!editable}
                      value={node.escalation}
                      maxLength={300}
                      onChange={(e) =>
                        patchNode({ escalation: e.target.value })
                      }
                    />
                  </label>
                  <details>
                    <summary>Inputs, outputs & timing</summary>
                    <p>
                      Field declarations: one per line, name:type. Add ! for
                      required. Types: string, number, boolean.
                    </p>
                    {(["input_schema", "output_schema"] as const).map(
                      (field) => (
                        <label key={`${node.id}-${field}`}>
                          {field === "input_schema"
                            ? "Input fields"
                            : "Output fields"}
                          <textarea
                            key={`${node.id}-${JSON.stringify(node[field])}`}
                            disabled={!editable}
                            defaultValue={node[field]
                              .map(
                                (f) =>
                                  `${f.name}:${f.type}${f.required ? "!" : ""}`,
                              )
                              .join("\n")}
                            onBlur={(e) => {
                              const fields = e.target.value
                                .split("\n")
                                .filter(Boolean)
                                .map((line) => {
                                  const [name, type] = line.split(":");
                                  return {
                                    name,
                                    type: type?.replace("!", ""),
                                    required: !!type?.endsWith("!"),
                                  };
                                });
                              const result =
                                graphSchema.shape.nodes.element.shape[
                                  field
                                ].safeParse(fields);
                              if (result.success) {
                                patchNode({ [field]: result.data });
                                setFieldError("");
                              } else
                                setFieldError(
                                  "Use name:string, name:number or name:boolean. Add ! for required.",
                                );
                            }}
                          />
                        </label>
                      ),
                    )}
                    {fieldError && <p role="alert">{fieldError}</p>}
                    <label>
                      Timeout (seconds)
                      <input
                        type="number"
                        min={1}
                        max={86400}
                        disabled={!editable}
                        value={node.timeout_seconds}
                        onChange={(e) =>
                          patchNode({ timeout_seconds: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label>
                      Idempotency strategy
                      <select
                        disabled={!editable}
                        value={node.idempotency}
                        onChange={(e) =>
                          patchNode({
                            idempotency: e.target
                              .value as WorkflowNode["idempotency"],
                          })
                        }
                      >
                        <option value="workflow_run_step">
                          Workflow / run / step
                        </option>
                        <option value="business_record_step">
                          Business record / step
                        </option>
                      </select>
                    </label>
                  </details>
                  <details open>
                    <summary>Transitions</summary>
                    {!["success", "failure"].includes(node.kind) && (
                      <>
                        {(node.kind === "decision"
                          ? (["equals", "not_equals"] as const)
                          : [null]
                        ).map((branch) => (
                          <label key={branch ?? "always"}>
                            Success destination{branch ? " · " + branch : ""}
                            <select
                              disabled={!editable}
                              value={
                                graph.edges.find(
                                  (e) =>
                                    e.source === node.id &&
                                    e.outcome === "success" &&
                                    (!branch || e.condition?.op === branch),
                                )?.target ?? ""
                              }
                              onChange={(e) =>
                                destination(
                                  "success",
                                  e.target.value,
                                  branch ?? undefined,
                                )
                              }
                            >
                              <option value="">Choose a step</option>
                              {graph.nodes
                                .filter((n) => n.id !== node.id)
                                .map((n) => (
                                  <option key={n.id} value={n.id}>
                                    {n.label}
                                  </option>
                                ))}
                            </select>
                          </label>
                        ))}
                        {node.kind === "decision" && (
                          <>
                            <label>
                              Decision field
                              <input
                                disabled={!editable}
                                value={
                                  graph.edges.find(
                                    (e) => e.source === node.id && e.condition,
                                  )?.condition?.field ?? ""
                                }
                                onChange={(e) =>
                                  change({
                                    ...graph,
                                    edges: graph.edges.map((x) =>
                                      x.source === node.id && x.condition
                                        ? {
                                            ...x,
                                            condition: {
                                              ...x.condition,
                                              field: e.target.value,
                                            },
                                          }
                                        : x,
                                    ),
                                  })
                                }
                              />
                            </label>
                            <label>
                              Match value (text)
                              <input
                                disabled={!editable}
                                value={String(
                                  graph.edges.find(
                                    (e) => e.source === node.id && e.condition,
                                  )?.condition?.value ?? "",
                                )}
                                onChange={(e) =>
                                  change({
                                    ...graph,
                                    edges: graph.edges.map((x) =>
                                      x.source === node.id && x.condition
                                        ? {
                                            ...x,
                                            condition: {
                                              ...x.condition,
                                              value: e.target.value,
                                            },
                                          }
                                        : x,
                                    ),
                                  })
                                }
                              />
                            </label>
                            <p>
                              Missing input always fails closed. No expressions
                              or code are evaluated.
                            </p>
                          </>
                        )}
                        {node.kind !== "start" && (
                          <label>
                            Failure destination
                            <select
                              disabled={!editable}
                              value={
                                graph.edges.find(
                                  (e) =>
                                    e.source === node.id &&
                                    e.outcome === "failure",
                                )?.target ?? ""
                              }
                              onChange={(e) =>
                                destination("failure", e.target.value)
                              }
                            >
                              <option value="">Choose a step</option>
                              {graph.nodes
                                .filter((n) => n.id !== node.id)
                                .map((n) => (
                                  <option key={n.id} value={n.id}>
                                    {n.label}
                                  </option>
                                ))}
                            </select>
                          </label>
                        )}
                      </>
                    )}
                    {graph.edges
                      .filter((e) => e.source === node.id)
                      .map((e) => (
                        <div className="wf-edge-row" key={e.id}>
                          <span>
                            {e.outcome} → {e.target}
                          </span>
                          {editable && (
                            <button
                              aria-label={`Remove transition ${e.id}`}
                              onClick={() =>
                                change({
                                  ...graph,
                                  edges: graph.edges.filter(
                                    (x) => x.id !== e.id,
                                  ),
                                })
                              }
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                  </details>
                  <details>
                    <summary>Source & provenance</summary>
                    <p>
                      {current.sop_source_id
                        ? "Untrusted SOP source"
                        : "Approved blueprint proposal"}{" "}
                      · {node.evidence.join(", ")}
                    </p>
                    <p>
                      Saved {new Date(current.updated_at).toLocaleString()}.
                      Changes require an explanation and invalidate earlier
                      review.
                    </p>
                    <button onClick={() => setDialog("sources")}>
                      Inspect source text
                    </button>
                  </details>
                  <button
                    className="wf-primary"
                    disabled={
                      !reviewer ||
                      busy ||
                      dirty ||
                      current.status !== "draft" ||
                      reviewed.has(node.id)
                    }
                    onClick={() => {
                      setNotes("");
                      setDialog("review");
                    }}
                  >
                    <Check size={17} />
                    {reviewed.has(node.id) && !dirty
                      ? "Step reviewed"
                      : "Review this step"}
                  </button>
                  {editable && (
                    <button
                      className="wf-remove"
                      onClick={() => {
                        change({
                          ...graph,
                          nodes: graph.nodes.filter((n) => n.id !== node.id),
                          edges: graph.edges.filter(
                            (e) => e.source !== node.id && e.target !== node.id,
                          ),
                        });
                        setNodeId(
                          graph.nodes.find((n) => n.id !== node.id)?.id ?? "",
                        );
                      }}
                    >
                      Remove step
                    </button>
                  )}
                </>
              ) : (
                <p>Select a step to inspect it.</p>
              )}
            </aside>
          </div>
          <details className="wf-details" open>
            <summary>
              Unresolved inputs & unsupported claims ({graph.unknowns.length})
            </summary>
            {graph.unknowns.length ? (
              <ul tabIndex={0} aria-label="Unresolved workflow inputs">
                {graph.unknowns.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            ) : (
              <p>
                No explicit unknowns recorded. Human review is still required.
              </p>
            )}
            {editable && (
              <label>
                Manual corrections to unknowns (one per line)
                <textarea
                  value={graph.unknowns.join("\n")}
                  onChange={(e) =>
                    change({
                      ...graph,
                      unknowns: e.target.value.split("\n").filter(Boolean),
                    })
                  }
                />
              </label>
            )}
          </details>
          <div className="wf-bottom-bar">
            <div className="wf-actions">
              <button onClick={exportDefinition}>Export definition</button>
              <button
                disabled={!writable || busy || dirty}
                onClick={() => setDialog("import")}
              >
                Import definition
              </button>
              <button onClick={() => setDialog("compare")}>
                Compare revisions
              </button>
              <button onClick={() => setDialog("audit")}>Audit trail</button>
              <button
                disabled={!writable || busy || dirty}
                onClick={() =>
                  void mutate({
                    operation: "revise",
                    id: current.id,
                    requestId: crypto.randomUUID(),
                  })
                }
              >
                New draft version
              </button>
            </div>
            <button
              className="wf-primary"
              disabled={
                !reviewer ||
                busy ||
                dirty ||
                current.status !== "draft" ||
                reviewed.size !== graph.nodes.length
              }
              onClick={() => {
                if (validate(true)) {
                  setAck(false);
                  setDialog("publish");
                }
              }}
            >
              Publish for simulation
            </button>
          </div>
        </>
      )}
      {dialog && (
        <Modal
          title={
            {
              create: "Start from an approved blueprint",
              intake: "Bring your operating procedure",
              compare: "Compare workflow revisions",
              publish: "Publish a simulation design",
              review: "Review this step",
              sources: "Source library",
              import: "Import a versioned definition",
              audit: "Workflow audit trail",
            }[dialog]
          }
          onClose={() => {
            if (!busy) setDialog(null);
          }}
        >
          <div className="wf-dialog">
            {error && (
              <p role="alert" className="wf-error">
                {error}
              </p>
            )}
            {(dialog === "create" || dialog === "import") && (
              <>
                <p>
                  Choose an approved, current blueprint. Imported source
                  citations must match its workflow proposal.
                </p>
                {approved.length ? (
                  <>
                    <label>
                      Approved blueprint
                      <select
                        value={blueprintId}
                        onChange={(e) => {
                          setBlueprintId(e.target.value);
                          setProposalId("");
                        }}
                      >
                        {approved.map((b) => (
                          <option value={b.id} key={b.id}>
                            Blueprint v{b.blueprint_version}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Workflow proposal
                      <select
                        value={proposalId || proposals[0]?.id || ""}
                        onChange={(e) => setProposalId(e.target.value)}
                      >
                        {proposals.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {dialog === "import" && (
                      <label>
                        Versioned JSON definition
                        <textarea
                          rows={8}
                          value={importText}
                          onChange={(e) => setImportText(e.target.value)}
                          maxLength={300000}
                        />
                      </label>
                    )}
                    <button
                      disabled={busy || !proposals.length}
                      className="wf-primary"
                      onClick={() => {
                        let document: unknown;
                        if (dialog === "import") {
                          try {
                            document = exportSchema.parse(
                              JSON.parse(importText),
                            );
                          } catch {
                            setError(
                              "Use a valid vsi-workflow-export.v1 definition, without extra fields.",
                            );
                            return;
                          }
                        }
                        void mutate({
                          operation: dialog === "import" ? "import" : "create",
                          blueprintId,
                          proposalId: proposalId || proposals[0]?.id,
                          requestId: crypto.randomUUID(),
                          ...(dialog === "import" ? { document } : {}),
                        });
                      }}
                    >
                      {busy
                        ? "Saving draft…"
                        : dialog === "import"
                          ? "Validate and import"
                          : "Construct workflow"}
                    </button>
                  </>
                ) : (
                  <p>
                    No current approved blueprint.{" "}
                    <Link
                      className="text-link"
                      href={`/app/businesses/${tenant.id}/blueprint`}
                    >
                      Review a blueprint first.
                    </Link>
                  </p>
                )}
              </>
            )}
            {dialog === "intake" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void upload(new FormData(e.currentTarget));
                }}
              >
                <p>
                  Paste an SOP or upload a TXT, text-based PDF or DOCX (2 MB
                  maximum, up to 40 PDF pages). No scans, macros, embedded files
                  or external document links.
                </p>
                <label>
                  Paste SOP
                  <textarea
                    name="text"
                    rows={7}
                    maxLength={50000}
                    placeholder="Describe the procedure, handoffs and exception routes. Do not include credentials or sensitive customer data."
                  />
                </label>
                <label>
                  Or upload an SOP
                  <input name="file" type="file" accept=".txt,.pdf,.docx" />
                </label>
                <p>
                  Originals stay private and are automatically deleted after the
                  configured retention period (seven days by default). Extracted
                  text and review history remain. You can delete originals
                  earlier.
                </p>
                <p>
                  With no configured live SOP model, proposals are deterministic
                  mock drafts. Every step starts untrusted.
                </p>
                <button disabled={busy} className="wf-primary" type="submit">
                  {busy
                    ? "Extracting and preparing draft…"
                    : "Propose an untrusted draft"}
                </button>
              </form>
            )}
            {dialog === "review" && node && current && (
              <>
                <p>
                  <strong>{node.label}</strong>
                </p>
                <p>
                  Check the job, owner, fields, evidence, failure route and
                  source. This records your review of revision{" "}
                  {current.revision}; it grants no live authority.
                </p>
                <label>
                  Review explanation
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={1000}
                  />
                </label>
                <button
                  className="wf-primary"
                  disabled={busy || notes.trim().length < 5}
                  onClick={() =>
                    void mutate({
                      operation: "review",
                      id: current.id,
                      revision: current.revision,
                      nodeId: node.id,
                      note: notes,
                    })
                  }
                >
                  Confirm step review
                </button>
              </>
            )}
            {dialog === "publish" && current && graph && (
              <>
                <p>
                  This preserves version {current.version} as a read-only
                  simulation definition. It does not run the workflow or connect
                  tools.
                </p>
                <p>
                  {graph.unknowns.length} unresolved inputs / unsupported claims
                  remain.
                </p>
                <label className="wf-check">
                  <input
                    type="checkbox"
                    checked={ack}
                    onChange={(e) => setAck(e.target.checked)}
                  />
                  I have reviewed every step and the listed unknowns. This is
                  for simulation design only.
                </label>
                <button
                  className="wf-primary"
                  disabled={!ack || busy}
                  onClick={() =>
                    void mutate({
                      operation: "publish",
                      id: current.id,
                      revision: current.revision,
                      acknowledgeUnknowns: true,
                    })
                  }
                >
                  Confirm simulation publication
                </button>
              </>
            )}
            {dialog === "compare" && current && graph && (
              <>
                <label>
                  Compare against
                  <select
                    value={compare?.id ?? ""}
                    onChange={(e) => setCompareId(e.target.value)}
                  >
                    <option value="">Choose a version</option>
                    {state.workflows
                      .filter(
                        (w) =>
                          w.workflow_key === current.workflow_key &&
                          w.id !== current.id,
                      )
                      .map((w) => (
                        <option value={w.id} key={w.id}>
                          Version {w.version} · {w.status}
                        </option>
                      ))}
                  </select>
                </label>
                {compare ? (
                  <>
                    <p>
                      Version {compare.version} → version {current.version}.{" "}
                      {JSON.stringify(compare.content.edges) !==
                      JSON.stringify(graph.edges)
                        ? "Transitions changed."
                        : "Transitions unchanged."}
                    </p>
                    <p>
                      {[
                        "name",
                        "business_outcome",
                        "trigger",
                        "owner",
                        "stage",
                        "unknowns",
                      ]
                        .filter(
                          (k) =>
                            JSON.stringify(
                              compare.content[k as keyof WorkflowGraph],
                            ) !==
                            JSON.stringify(graph[k as keyof WorkflowGraph]),
                        )
                        .join(", ") || "Workflow metadata unchanged."}
                    </p>
                    <ul>
                      {workflowDiff(compare.content, graph).map((d) => (
                        <li key={d.id}>
                          {d.id}: {d.before} → {d.after} (configuration changed)
                        </li>
                      ))}
                    </ul>
                    <details>
                      <summary>Inspect exact definition differences</summary>
                      <h3>Earlier version</h3>
                      <pre tabIndex={0} aria-label="Earlier definition">
                        {JSON.stringify(compare.content, null, 2)}
                      </pre>
                      <h3>Current version</h3>
                      <pre tabIndex={0} aria-label="Current definition">
                        {JSON.stringify(graph, null, 2)}
                      </pre>
                    </details>
                  </>
                ) : (
                  <p>
                    Create a new draft version to compare. Earlier versions
                    remain preserved.
                  </p>
                )}
              </>
            )}
            {dialog === "sources" && (
              <>
                {current?.blueprint_id && (
                  <p>
                    <Link
                      className="text-link"
                      href={`/app/businesses/${tenant.id}/blueprint?version=${state.blueprints.find((b) => b.id === current.blueprint_id)?.blueprint_version ?? ""}`}
                    >
                      Inspect source blueprint and discovery evidence{" "}
                      <ArrowUpRight size={16} />
                    </Link>
                  </p>
                )}
                {state.sources.length ? (
                  state.sources.map((s) => (
                    <article className="wf-source" key={s.id}>
                      <h3>
                        <FileText size={18} /> {s.filename}
                      </h3>
                      <p>
                        Untrusted · {new Date(s.created_at).toLocaleString()} ·
                        Original: {s.deletion_status.replaceAll("_", " ")}
                      </p>
                      <p>
                        Original expires{" "}
                        {new Date(s.expires_at).toLocaleString()}.{" "}
                        {s.delete_attempts > 0
                          ? `${s.delete_attempts} deletion attempts.`
                          : ""}
                      </p>
                      <details>
                        <summary>Extracted source lines</summary>
                        <ol tabIndex={0} aria-label="Extracted source text">
                          {s.source_text.split("\n").map((line, i) => (
                            <li key={i}>
                              <span className="sr-only">L{i + 1}: </span>
                              {line || "—"}
                            </li>
                          ))}
                        </ol>
                      </details>
                      {s.object_path &&
                        s.deletion_status === "retained" &&
                        Date.parse(s.expires_at) >
                          Date.parse(state.loadedAt) && (
                          <a
                            href={`${sourceApi}/${s.id}`}
                            className="text-link"
                          >
                            Download private original
                          </a>
                        )}
                      {writable &&
                        s.object_path &&
                        !["deleted", "not_stored"].includes(
                          s.deletion_status,
                        ) && (
                          <button
                            disabled={busy}
                            onClick={() => void removeOriginal(s.id)}
                          >
                            Delete original now
                          </button>
                        )}
                    </article>
                  ))
                ) : (
                  <p>No SOP sources yet.</p>
                )}
              </>
            )}
            {dialog === "audit" && (
              <>
                {state.audit.length ? (
                  <ol className="wf-audit">
                    {state.audit.map((a) => (
                      <li key={a.id}>
                        <time>{new Date(a.occurred_at).toLocaleString()}</time>
                        <p>{a.after_summary}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No workflow activity yet.</p>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
