-- P02: run as the Supabase migration owner. No application service key is used.
-- Later domain tables are explicitly deferred in docs/DATA_MODEL.md.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
revoke create on schema public from public, anon, authenticated;

create type public.membership_role as enum ('owner', 'admin', 'operator', 'approver', 'viewer');
create type public.membership_status as enum ('active', 'revoked');
create type public.tenant_status as enum ('active', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0)
);

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120 and name = btrim(name) and name !~ '[[:cntrl:]]'),
  status public.tenant_status not null default 'active',
  owner_user_id uuid not null references public.profiles(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0)
);
create index tenants_owner_idx on public.tenants(owner_user_id);
create index tenants_created_by_idx on public.tenants(created_by);
create index tenants_updated_by_idx on public.tenants(updated_by);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  role public.membership_role not null,
  status public.membership_status not null default 'active',
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (tenant_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id, status, tenant_id);
create index memberships_created_by_idx on public.memberships(created_by);
create index memberships_updated_by_idx on public.memberships(updated_by);
create unique index memberships_one_owner_idx on public.memberships(tenant_id)
  where role = 'owner' and status = 'active';

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  -- NULL only for an auth-linked profile event, which has no business context.
  tenant_id uuid references public.tenants(id) on delete restrict,
  -- Historical identity snapshot, deliberately not a cascading FK.
  actor_id uuid,
  actor_kind text not null check (actor_kind in ('user', 'database')),
  entity_type text not null check (entity_type in ('profiles', 'tenants', 'memberships')),
  entity_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  request_id uuid not null,
  run_id uuid,
  before_summary text,
  after_summary text,
  outcome text not null check (outcome = 'succeeded'),
  occurred_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default now(),
  check ((entity_type = 'profiles' and tenant_id is null) or (entity_type <> 'profiles' and tenant_id is not null))
);
create index audit_tenant_time_idx on public.audit_events(tenant_id, occurred_at desc);
create index audit_actor_idx on public.audit_events(actor_id);
create index audit_entity_idx on public.audit_events(entity_type, entity_id);
create index audit_request_idx on public.audit_events(request_id);

-- SECURITY DEFINER helpers are not in the exposed API schema, accept no user ID,
-- have an empty search_path and return only the caller's membership proof.
create function private.current_role(p_tenant_id uuid)
returns public.membership_role language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m
  where m.tenant_id = p_tenant_id and m.user_id = (select auth.uid()) and m.status = 'active'
$$;
revoke all on function private.current_role(uuid) from public, anon;
grant execute on function private.current_role(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.tenants enable row level security;
alter table public.memberships enable row level security;
alter table public.audit_events enable row level security;

-- Explicit grants: PostgREST defaults must not accidentally enable writes.
revoke all on public.profiles, public.tenants, public.memberships, public.audit_events from anon, authenticated;
grant select on public.profiles, public.tenants, public.memberships, public.audit_events to authenticated;
-- Direct tenant updates are subject to the same role checks as server calls.
grant update (name, status) on public.tenants to authenticated;

create policy profiles_read_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy tenants_read_members on public.tenants for select to authenticated
  using (private.current_role(id) is not null);
create policy tenants_update_managers on public.tenants for update to authenticated
  using (private.current_role(id) in ('owner', 'admin'))
  with check (private.current_role(id) in ('owner', 'admin'));
create policy memberships_read_members on public.memberships for select to authenticated
  using (private.current_role(tenant_id) is not null);
create policy audit_read_members on public.audit_events for select to authenticated
  using (private.current_role(tenant_id) is not null or (tenant_id is null and actor_id = (select auth.uid())));

create function private.stamp_tenant_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'archived' then raise exception 'Business is read only' using errcode = '42501'; end if;
  if new.id <> old.id or new.owner_user_id <> old.owner_user_id or new.created_by <> old.created_by
    or new.created_at <> old.created_at then
    raise exception 'Protected fields cannot change' using errcode = '42501';
  end if;
  if auth.uid() is not null and new.status <> old.status
    and private.current_role(old.id) is distinct from 'owner'::public.membership_role then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  new.updated_by := coalesce(auth.uid(), old.updated_by);
  new.updated_at := clock_timestamp();
  new.version := old.version + 1;
  return new;
end $$;
revoke all on function private.stamp_tenant_update() from public, anon, authenticated;
create trigger stamp_tenant before update on public.tenants for each row execute function private.stamp_tenant_update();

create function private.stamp_record_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  new.version := old.version + 1;
  if tg_table_name = 'memberships' then
    new.updated_by := coalesce(auth.uid(), old.updated_by);
  end if;
  return new;
end $$;
revoke all on function private.stamp_record_update() from public, anon, authenticated;
create trigger stamp_membership before update on public.memberships for each row execute function private.stamp_record_update();
create trigger stamp_profile before update on public.profiles for each row execute function private.stamp_record_update();

create function private.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  current_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  row_data jsonb := coalesce(current_row, prior);
  tenant uuid;
  actor uuid := auth.uid();
  correlation uuid;
begin
  tenant := case when tg_table_name = 'tenants' then (row_data->>'id')::uuid
    when tg_table_name = 'memberships' then (row_data->>'tenant_id')::uuid end;
  if tg_table_name = 'profiles' and actor is null then actor := (row_data->>'id')::uuid; end if;
  correlation := nullif(current_setting('vsi.request_id', true), '')::uuid;
  if correlation is null then
    correlation := gen_random_uuid();
    perform set_config('vsi.request_id', correlation::text, true);
  end if;
  insert into public.audit_events(tenant_id, actor_id, actor_kind, entity_type, entity_id,
    action, request_id, before_summary, after_summary, outcome)
  values (tenant, actor, case when auth.uid() is null then 'database' else 'user' end,
    tg_table_name, (row_data->>'id')::uuid, lower(tg_op), correlation,
    case when prior is not null then format('version=%s;status=%s;role=%s', prior->>'version', prior->>'status', prior->>'role') end,
    case when current_row is not null then format('version=%s;status=%s;role=%s', current_row->>'version', current_row->>'status', current_row->>'role') end,
    'succeeded');
  return coalesce(new, old);
end $$;
revoke all on function private.audit_change() from public, anon, authenticated;
create trigger audit_tenants after insert or update or delete on public.tenants for each row execute function private.audit_change();
create trigger audit_memberships after insert or update or delete on public.memberships for each row execute function private.audit_change();
create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function private.audit_change();

create function private.reject_audit_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'Audit history is append only' using errcode = '42501'; end $$;
revoke all on function private.reject_audit_mutation() from public, anon, authenticated;
create trigger reject_audit_update_delete before update or delete on public.audit_events
  for each row execute function private.reject_audit_mutation();
create trigger reject_audit_truncate before truncate on public.audit_events
  for each statement execute function private.reject_audit_mutation();

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
revoke all on function private.create_profile() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.create_profile();
-- Existing Auth users are supported without copying email or user metadata.
insert into public.profiles(id) select id from auth.users on conflict (id) do nothing;

-- Only this RPC can create a business from the application. Caller cannot choose
-- tenant UUID, owner UUID, role, audit actor, lifecycle, timestamps or version.
create function public.create_tenant(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); tenant uuid;
begin
  if actor is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false)
    or not exists (select 1 from public.profiles where id = actor) then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 120 then
    raise exception 'Invalid business name' using errcode = '22023';
  end if;
  -- One transaction inserts business, owner membership and both audit events.
  insert into public.tenants(name, owner_user_id, created_by, updated_by)
    values (btrim(p_name), actor, actor, actor) returning id into tenant;
  insert into public.memberships(tenant_id, user_id, role, created_by, updated_by)
    values (tenant, actor, 'owner', actor, actor);
  return tenant;
end $$;
revoke all on function public.create_tenant(text) from public, anon;
grant execute on function public.create_tenant(text) to authenticated;

comment on table public.audit_events is
  'Append-only for application identities, protected by grants and mutation triggers. Database owners can disable triggers; not immutable against administrators. Only committed changes are captured; Auth logs and infrastructure logs cover authentication and denied requests.';
comment on table public.tenants is 'A tenant is one isolated business workspace. No role grants external execution authority.';
