// Hand-maintained P02 schema contract. Regenerate against the configured database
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
  entity_type: "profiles" | "tenants" | "memberships";
  entity_id: string;
  action: "insert" | "update" | "delete";
  request_id: string;
  run_id: string | null;
  before_summary: string | null;
  after_summary: string | null;
  outcome: "succeeded";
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
    };
    Views: { [_ in never]: never };
    Functions: {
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
