import type { Answer, Session, Message, Revision } from "@/lib/discovery/model";
import type { PartnershipState } from "@/lib/partnerships/model";
import type { Turn } from "@/lib/discovery/conversation";
import type {
  PolicyRow,
  ActionRow,
  GovernanceEvent,
} from "@/lib/governance/model";
import type {
  RunRow,
  StepRow,
  ExecutionEvent,
  Invocation,
  RunError,
  ActionRequest,
  Decision,
} from "@/lib/execution/model";
import type { BlueprintRow, Review, Run } from "@/lib/blueprint/model";
import type {
  WorkflowRow,
  WorkflowReview,
  SopSource,
} from "@/lib/workflows/model";
// Hand-maintained P02-P10 schema contract. Regenerate against the configured database
// using the command in docs/SUPABASE.md; do not describe this as generated output.
export type Role = "owner" | "admin" | "operator" | "approver" | "viewer";
type Stamp = { created_at: string; updated_at: string; version: number };
export type Tenant = Stamp & {
  id: string;
  name: string;
  business_type: string;
  status: "active" | "archived";
  owner_user_id: string;
  created_by: string;
  updated_by: string;
};
export type Membership = Stamp & {
  id: string;
  tenant_id: string;
  user_id: string;
  role: Role;
  status: "active" | "revoked";
  created_by: string;
  updated_by: string;
};
export type AuditEvent = {
  id: string;
  tenant_id: string | null;
  actor_id: string | null;
  actor_kind: "user" | "database";
  entity_type:
    | "profiles"
    | "tenants"
    | "memberships"
    | "discovery_sessions"
    | "discovery_answers"
    | "business_blueprints"
    | "workflow_definitions"
    | "sop_sources"
    | "workflow_runs"
    | "governance"
    | "partnerships";
  entity_id: string;
  action: "insert" | "update" | "delete";
  request_id: string;
  run_id: string | null;
  before_summary: string | null;
  after_summary: string | null;
  outcome: "succeeded" | "denied";
  occurred_at: string;
  created_at: string;
};
type Table<Row, Update = never> = {
  Row: Row;
  Insert: never;
  Update: Update;
  Relationships: [];
};
export type Database = {
  public: {
    Tables: {
      profiles: Table<Stamp & { id: string }>;
      tenants: Table<Tenant, { name?: string; status?: "active" | "archived" }>;
      memberships: Table<Membership>;
      audit_events: Table<AuditEvent>;
      discovery_sessions: Table<Session>;
      discovery_answers: Table<Answer>;
      discovery_messages: Table<Message>;
      discovery_answer_revisions: Table<Revision>;
      discovery_turns: Table<Turn & { signature: string | null }>;
      business_blueprints: Table<BlueprintRow>;
      blueprint_reviews: Table<Review>;
      blueprint_runs: Table<Run>;
      workflow_definitions: Table<WorkflowRow>;
      workflow_reviews: Table<WorkflowReview>;
      sop_sources: Table<SopSource>;
      policy_rules: Table<PolicyRow>;
      governed_actions: Table<ActionRow & { target_node: string | null }>;
      governance_events: Table<GovernanceEvent>;
      governance_receipts: Table<{
        id: string;
        tenant_id: string;
        action_id: string;
        run_id: string;
        receipt: Record<string, unknown>;
        created_at: string;
        updated_at: string;
      }>;
      workflow_runs: Table<RunRow>;
      step_runs: Table<StepRow>;
      execution_events: Table<ExecutionEvent>;
      tool_invocations: Table<Invocation>;
      run_errors: Table<RunError>;
      action_requests: Table<ActionRequest>;
      approval_decisions: Table<Decision>;
    };
    Views: { [_ in never]: never };
    Functions: {
      partnership_state: {
        Args: { p_tenant: string };
        Returns: PartnershipState;
      };
      partnership_commit: {
        Args: {
          p_actor: string;
          p_tenant: string;
          p_command: Record<string, unknown>;
        };
        Returns: { id?: string };
      };
      governance_commit: {
        Args: {
          p_actor: string;
          p_tenant: string;
          p_command: Record<string, unknown>;
        };
        Returns: { ok: boolean; reason?: string; id?: string };
      };
      governance_denial: {
        Args: {
          p_actor: string | null;
          p_tenant: string | null;
          p_operation: string;
          p_reason: string;
        };
        Returns: { ok: boolean; reason: string };
      };
      start_workflow_run: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_workflow: string;
          p_input: Record<string, string | number | boolean>;
          p_owner_confirmed: boolean;
          p_fault: string;
          p_budget: number;
          p_cost: number;
        };
        Returns: string;
      };
      command_workflow_run: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_revision: number;
          p_operation: string;
          p_note: string;
          p_output: Record<string, string | number | boolean>;
        };
        Returns: string | null;
      };
      save_workflow: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_revision: number;
          p_content: unknown;
          p_blueprint: string | null;
          p_proposal: string | null;
          p_source: string | null;
          p_notes: string;
        };
        Returns: string;
      };
      review_workflow: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_revision: number;
          p_node: string;
          p_note: string;
        };
        Returns: undefined;
      };
      publish_workflow: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_revision: number;
          p_acknowledge: boolean;
        };
        Returns: undefined;
      };
      revise_workflow: {
        Args: { p_tenant: string; p_id: string; p_request: string };
        Returns: string;
      };
      create_sop_source: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_filename: string;
          p_media: string;
          p_text: string;
          p_hash: string;
          p_original: boolean;
        };
        Returns: boolean;
      };
      request_sop_deletion: {
        Args: { p_tenant: string; p_id: string };
        Returns: undefined;
      };
      finish_sop_deletion: {
        Args: { p_id: string; p_success: boolean };
        Returns: undefined;
      };
      claim_sop_cleanup: { Args: Record<string, never>; Returns: SopSource[] };
      set_sop_retention: { Args: { p_days: number }; Returns: undefined };
      begin_blueprint: {
        Args: { p_tenant: string; p_session: string; p_request: string };
        Returns: { claimed: boolean; run: Run };
      };
      finish_blueprint: {
        Args: {
          p_tenant: string;
          p_run: string;
          p_content: unknown;
          p_model: string;
          p_notes: string;
          p_error: string | null;
        };
        Returns: string | null;
      };
      review_blueprint: {
        Args: {
          p_tenant: string;
          p_blueprint: string;
          p_revision: number;
          p_category: string;
          p_decision: string;
          p_note: string;
          p_category_content: unknown;
        };
        Returns: undefined;
      };
      approve_blueprint: {
        Args: {
          p_tenant: string;
          p_blueprint: string;
          p_revision: number;
          p_acknowledge: boolean;
        };
        Returns: undefined;
      };
      claim_discovery_turn: {
        Args: {
          p_tenant: string;
          p_session: string;
          p_request: string;
          p_message: string;
          p_model: string;
          p_instructions: string;
          p_max_turns: number;
        };
        Returns: { id: string; claimed: boolean; lease?: string };
      };
      finish_discovery_turn: {
        Args: {
          p_tenant: string;
          p_id: string;
          p_lease: string;
          p_output: unknown;
          p_error: string | null;
          p_input: number | null;
          p_output_tokens: number | null;
          p_cost: number | null;
          p_signature: string;
        };
        Returns: undefined;
      };
      create_discovery_session: {
        Args: { p_tenant_id: string };
        Returns: string;
      };
      write_discovery_answer: {
        Args: {
          p_tenant_id: string;
          p_session_id: string;
          p_question_id: string;
          p_raw: string;
          p_value: string;
          p_unknown: boolean;
          p_source_type: string;
          p_references: string[];
          p_correction: string;
          p_expected_version: number;
        };
        Returns: string;
      };
      transition_discovery_session: {
        Args: {
          p_tenant_id: string;
          p_session_id: string;
          p_status: string;
          p_expected_version: number;
          p_review_note: string;
        };
        Returns: undefined;
      };
      create_tenant: { Args: { p_name: string }; Returns: string };
      create_workspace: {
        Args: {
          p_name: string;
          p_business_type: string;
          p_owner_confirmed: boolean;
        };
        Returns: string;
      };
    };
    Enums: {
      membership_role: Role;
      membership_status: "active" | "revoked";
      tenant_status: "active" | "archived";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
