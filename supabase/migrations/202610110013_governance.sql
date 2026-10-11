-- P09: trusted TypeScript evaluator + service-only atomic commit boundary.
-- Existing P08 approvals are historical only; no grandfathered authority.
create table public.policy_rules (
 id uuid primary key, tenant_id uuid not null references public.tenants(id), version integer not null check(version>0), category text not null,
 content jsonb not null, canonical_text text not null check(length(canonical_text)<=16000), hash text not null,
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(tenant_id,category,version),unique(tenant_id,id), check(content->>'schema_version'='policy.v1'),check(content->>'category'=category),check(canonical_text::jsonb=content),check(hash=encode(extensions.digest(canonical_text,'sha256'),'hex'))
);
create index policy_rules_creator_idx on public.policy_rules(created_by);
create table public.governed_actions (
 id uuid primary key,tenant_id uuid not null,run_id uuid not null,family_id uuid not null,version integer not null check(version>0),revision integer not null default 1,
 previous_id uuid, payload jsonb not null,canonical_text text not null check(length(canonical_text)<=40000),payload_hash text not null,workflow_hash text not null,context_hash text not null,target_node text,
 requested_by uuid not null references public.profiles(id),reviewer_id uuid not null references public.profiles(id),
 status text not null check(status in ('draft','submitted','needs_changes','approved','rejected','expired','cancelled','executed_simulated','execution_failed')),
 policy_id uuid,policy_hash text,policy_snapshot jsonb,expires_at timestamptz,escalate_at timestamptz,escalated_at timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(tenant_id,id),unique(tenant_id,family_id,version),
 foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id),foreign key(tenant_id,previous_id) references public.governed_actions(tenant_id,id),foreign key(tenant_id,policy_id) references public.policy_rules(tenant_id,id),
 check(payload->>'schema_version'='action.v1'),check(payload->>'capability'='simulate_connector'),check(canonical_text::jsonb=payload),check(payload_hash=encode(extensions.digest(canonical_text,'sha256'),'hex'))
);
create index governed_actions_requester_idx on public.governed_actions(requested_by);
create index governed_actions_reviewer_idx on public.governed_actions(reviewer_id);
create index governed_actions_run_idx on public.governed_actions(tenant_id,run_id);
create index governed_actions_policy_idx on public.governed_actions(tenant_id,policy_id);
create index governed_actions_previous_idx on public.governed_actions(tenant_id,previous_id);
create table public.governance_events (
 id uuid primary key default gen_random_uuid(),tenant_id uuid references public.tenants(id),action_id uuid,actor_id uuid references public.profiles(id),operation text not null,reason text not null,note text not null default '',created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 foreign key(tenant_id,action_id) references public.governed_actions(tenant_id,id)
);
create index governance_events_actor_idx on public.governance_events(actor_id);
create index governance_events_action_idx on public.governance_events(tenant_id,action_id);
create table public.governance_receipts (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,action_id uuid not null unique,run_id uuid not null,receipt jsonb not null check(receipt->>'mode'='SIMULATED'),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 foreign key(tenant_id,action_id) references public.governed_actions(tenant_id,id),foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
create index governance_receipts_run_idx on public.governance_receipts(tenant_id,run_id);
do $$ declare t text;begin foreach t in array array['policy_rules','governed_actions','governance_events','governance_receipts'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy member_read on public.%I for select to authenticated using(private.current_role(tenant_id) is not null)',t);
 execute format('create index %I on public.%I(tenant_id,created_at)',t||'_tenant_idx',t);
 if t<>'governed_actions' then execute format('create trigger append_only before update or delete on public.%I for each row execute function private.reject_audit_mutation()',t);end if;
 execute format('create trigger no_truncate before truncate on public.%I for each statement execute function private.reject_audit_mutation()',t);
end loop;end $$;
create policy own_denials on public.governance_events for select to authenticated using(tenant_id is null and actor_id=auth.uid());
alter table public.audit_events drop constraint audit_events_entity_type_check;
alter table public.audit_events add constraint audit_events_entity_type_check check(entity_type in ('profiles','tenants','memberships','discovery_sessions','discovery_answers','business_blueprints','workflow_definitions','sop_sources','workflow_runs','governance'));
create function private.governance_event(a uuid,t uuid,i uuid,op text,reason text,note text default '') returns jsonb language plpgsql security definer set search_path='' as $$begin
 insert into public.governance_events(tenant_id,action_id,actor_id,operation,reason,note) values(t,i,a,left(op,40),left(reason,1000),left(note,1000));
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,after_summary,outcome) values(t,a,case when a is null then 'database' else 'user' end,'governance',coalesce(i,a,gen_random_uuid()),'update',gen_random_uuid(),left(op||': '||reason,1000),'succeeded');
 return jsonb_build_object('ok',false,'reason',reason);
end $$;
create function public.governance_denial(p_actor uuid,p_tenant uuid,p_operation text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$declare t uuid;begin
 if exists(select 1 from public.memberships where tenant_id=p_tenant and user_id=p_actor and status='active') then t:=p_tenant;end if;
 return private.governance_event(p_actor,t,null,p_operation,p_reason);
end $$;
create function private.protect_governed_action() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='DELETE' then raise exception 'History retained' using errcode='42501';end if;
 if (to_jsonb(new)-array['status','revision','policy_id','policy_hash','policy_snapshot','expires_at','escalate_at','escalated_at','updated_at']) is distinct from (to_jsonb(old)-array['status','revision','policy_id','policy_hash','policy_snapshot','expires_at','escalate_at','escalated_at','updated_at']) or new.revision<>old.revision+1 then raise exception 'Immutable action version' using errcode='42501';end if;
 if old.policy_id is not null and (new.policy_id,new.policy_hash,new.policy_snapshot,new.expires_at,new.escalate_at) is distinct from (old.policy_id,old.policy_hash,old.policy_snapshot,old.expires_at,old.escalate_at) then raise exception 'Immutable policy snapshot' using errcode='42501';end if;
 if not (new.status=old.status or
 old.status='draft' and new.status in ('submitted','cancelled') or
 old.status='submitted' and new.status in ('approved','rejected','needs_changes','expired','cancelled') or
 old.status='needs_changes' and new.status='cancelled' or
 old.status='approved' and new.status in ('executed_simulated','execution_failed','expired','cancelled','needs_changes')) then raise exception 'Invalid approval transition' using errcode='22023';end if;
 return new;
end $$;
create trigger immutable_action before update or delete on public.governed_actions for each row execute function private.protect_governed_action();

-- The former simulation command becomes an internal implementation, never an API.
alter function public.command_workflow_run(uuid,uuid,integer,text,text,jsonb) set schema private;
alter function private.command_workflow_run(uuid,uuid,integer,text,text,jsonb) rename to command_workflow_run_p08;
revoke all on function private.command_workflow_run_p08(uuid,uuid,integer,text,text,jsonb) from public,anon,authenticated,service_role;
create function public.command_workflow_run(p_tenant uuid,p_id uuid,p_revision integer,p_operation text,p_note text default '',p_output jsonb default '{}') returns uuid language plpgsql security definer set search_path='' as $$
declare r public.workflow_runs;n jsonb;t uuid;
begin
 if private.current_role(p_tenant) is not null then t:=p_tenant;select * into r from public.workflow_runs where tenant_id=p_tenant and id=p_id for update;select value into n from jsonb_array_elements(r.graph->'nodes') where value->>'id'=r.current_node;end if;
 if p_operation in ('approve','reject') or (p_operation='advance' and n->>'capability'='simulate_connector') then
 perform private.governance_event(auth.uid(),t,null,'legacy_bypass','GOVERNANCE_GATEWAY_REQUIRED');return null;
 end if;
 return private.command_workflow_run_p08(p_tenant,p_id,p_revision,p_operation,p_note,p_output);
end $$;
revoke all on function public.command_workflow_run(uuid,uuid,integer,text,text,jsonb) from public,anon;
grant execute on function public.command_workflow_run(uuid,uuid,integer,text,text,jsonb) to authenticated;

create function public.governance_commit(p_actor uuid,p_tenant uuid,p_command jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_command->>'operation';role_name text;reviewer_role text;a public.governed_actions;old_a public.governed_actions;p public.policy_rules;r public.workflow_runs;n jsonb;ver integer;cid uuid;sid uuid;reason text;canonical_text text;binding text;target text;ts timestamptz:=clock_timestamp();
begin
 select m.role::text into role_name from public.memberships m join public.tenants t on t.id=m.tenant_id and t.status='active' where m.tenant_id=p_tenant and m.user_id=p_actor and m.status='active';
 if role_name is null then return private.governance_event(p_actor,null,null,coalesce(op,'invalid'),'TENANT_ACCESS_DENIED');end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,9101));
 perform set_config('request.jwt.claim.sub',p_actor::text,true);
 if op='refresh' then
 for a in select * from public.governed_actions where tenant_id=p_tenant and status in ('submitted','approved') for update loop
 if a.expires_at<=ts then update public.governed_actions set status='expired',revision=revision+1,updated_at=ts where id=a.id;perform private.governance_event(p_actor,p_tenant,a.id,'expired','APPROVAL_EXPIRED');
 elsif a.escalate_at<=ts and a.escalated_at is null then update public.governed_actions set escalated_at=ts,revision=revision+1,updated_at=ts where id=a.id;perform private.governance_event(p_actor,p_tenant,a.id,'escalated','DEADLINE_ESCALATION_'||(a.policy_snapshot->>'fallback'));end if;
 end loop;return jsonb_build_object('ok',true);
 end if;
 if op='policy' then
 if role_name not in ('owner','admin') then return private.governance_event(p_actor,p_tenant,null,op,'POLICY_ADMIN_REQUIRED');end if;
 cid:=(p_command->>'requestId')::uuid;canonical_text:=p_command->>'canonical';
 if length(canonical_text)>16000 or canonical_text::jsonb<>p_command->'content' then return private.governance_event(p_actor,p_tenant,null,op,'INVALID_POLICY');end if;
 select * into p from public.policy_rules where tenant_id=p_tenant and id=cid;
 if found then if p.canonical_text=canonical_text then return jsonb_build_object('ok',true,'id',cid);else return private.governance_event(p_actor,p_tenant,null,op,'REPLAY_CHANGED_POLICY');end if;end if;
 select coalesce(max(version),0) into ver from public.policy_rules where tenant_id=p_tenant and category=p_command->'content'->>'category';
 if ver<>(p_command->>'expectedVersion')::integer then return private.governance_event(p_actor,p_tenant,null,op,'STALE_POLICY_VERSION');end if;
 insert into public.policy_rules(id,tenant_id,version,category,content,canonical_text,hash,created_by) values(cid,p_tenant,ver+1,p_command->'content'->>'category',p_command->'content',canonical_text,encode(extensions.digest(canonical_text,'sha256'),'hex'),p_actor);
 for a in select * from public.governed_actions where tenant_id=p_tenant and payload->>'category'=p_command->'content'->>'category' and status in ('submitted','approved') for update loop
 update public.governed_actions set status='needs_changes',revision=revision+1,updated_at=ts where id=a.id;perform private.governance_event(p_actor,p_tenant,a.id,'invalidate','POLICY_REVISED');end loop;
 perform private.governance_event(p_actor,p_tenant,null,op,'POLICY_VERSION_CREATED',p_command->>'note');return jsonb_build_object('ok',true,'id',cid);
 end if;
 if op='create' then
 if role_name not in ('owner','operator') then return private.governance_event(p_actor,p_tenant,null,op,'REQUESTER_ROLE_DENIED');end if;
 cid:=(p_command->>'requestId')::uuid;canonical_text:=p_command->>'canonical';
 select * into a from public.governed_actions where tenant_id=p_tenant and id=cid;
 if found then if a.canonical_text=canonical_text and a.run_id=(p_command->>'runId')::uuid and a.reviewer_id=(p_command->>'reviewerId')::uuid then return jsonb_build_object('ok',true,'id',cid);else return private.governance_event(p_actor,p_tenant,a.id,op,'REPLAY_CHANGED_PAYLOAD');end if;end if;
 select * into r from public.workflow_runs where tenant_id=p_tenant and id=(p_command->>'runId')::uuid for update;
 select value into n from jsonb_array_elements(r.graph->'nodes') where value->>'id'=r.current_node;
 if r.id is null or r.status not in ('waiting_for_approval','running','retry_scheduled') or not(n->>'kind'='approval' or n->>'capability'='simulate_connector') then return private.governance_event(p_actor,p_tenant,null,op,'RUN_NOT_AT_ACTION_GATE');end if;
 if length(canonical_text)>40000 or canonical_text::jsonb<>p_command->'payload' then return private.governance_event(p_actor,p_tenant,null,op,'INVALID_PAYLOAD');end if;
 if not exists(select 1 from public.memberships where tenant_id=p_tenant and user_id=(p_command->>'reviewerId')::uuid and status='active' and role in ('owner','approver')) then return private.governance_event(p_actor,p_tenant,null,op,'REVIEWER_UNAVAILABLE');end if;
 sid:=nullif(p_command->>'previousId','')::uuid;
 if sid is not null then
 select * into old_a from public.governed_actions where tenant_id=p_tenant and id=sid and run_id=r.id for update;
 if not found or exists(select 1 from public.governed_actions where tenant_id=p_tenant and family_id=old_a.family_id and version>old_a.version) then return private.governance_event(p_actor,p_tenant,null,op,'STALE_ACTION_VERSION');end if;
 if old_a.status in ('draft','submitted','approved','needs_changes') then update public.governed_actions set status='cancelled',revision=revision+1,updated_at=ts where id=old_a.id;perform private.governance_event(p_actor,p_tenant,old_a.id,'invalidate','NEW_PAYLOAD_VERSION',p_command->>'note');end if;
 else
 if exists(select 1 from public.governed_actions where tenant_id=p_tenant and run_id=r.id and status in ('draft','submitted','approved','needs_changes')) then return private.governance_event(p_actor,p_tenant,null,op,'REVISE_EXISTING_ACTION');end if;
 end if;
 target:=case when n->>'capability'='simulate_connector' then r.current_node else (select edge->>'target' from jsonb_array_elements(r.graph->'edges') edge join lateral jsonb_array_elements(r.graph->'nodes') nd on nd->>'id'=edge->>'target' where edge->>'source'=r.current_node and edge->>'outcome'='success' and nd->>'capability'='simulate_connector' limit 1) end;
 insert into public.governed_actions(id,tenant_id,run_id,family_id,version,previous_id,payload,canonical_text,payload_hash,workflow_hash,context_hash,target_node,requested_by,reviewer_id,status) values(cid,p_tenant,r.id,coalesce(old_a.family_id,cid),coalesce(old_a.version,0)+1,sid,p_command->'payload',canonical_text,encode(extensions.digest(canonical_text,'sha256'),'hex'),r.workflow_hash,encode(extensions.digest(r.context::text,'sha256'),'hex'),target,p_actor,(p_command->>'reviewerId')::uuid,'draft');
 perform private.governance_event(p_actor,p_tenant,cid,op,'DRAFT_VERSION_CREATED',p_command->>'note');return jsonb_build_object('ok',true,'id',cid);
 end if;
 select * into a from public.governed_actions where tenant_id=p_tenant and id=(p_command->>'id')::uuid for update;
 if not found then return private.governance_event(p_actor,p_tenant,null,coalesce(op,'invalid'),'ACTION_UNAVAILABLE');end if;
 if a.revision is distinct from (p_command->>'revision')::integer then return private.governance_event(p_actor,p_tenant,a.id,op,'STALE_ACTION_REVISION');end if;
 if exists(select 1 from public.governed_actions where tenant_id=p_tenant and family_id=a.family_id and version>a.version) then return private.governance_event(p_actor,p_tenant,a.id,op,'SUPERSEDED_ACTION');end if;
 if op in ('approve','reject','needs_changes') then
 if a.reviewer_id<>p_actor or role_name not in ('owner','approver') then return private.governance_event(p_actor,p_tenant,a.id,op,'INELIGIBLE_REVIEWER');end if;
 elsif op in ('submit','execute','cancel') then
 if role_name not in ('owner','operator') then return private.governance_event(p_actor,p_tenant,a.id,op,'OPERATOR_REQUIRED');end if;
 else return private.governance_event(p_actor,p_tenant,a.id,coalesce(op,'invalid'),'UNKNOWN_OPERATION');end if;
 if op='cancel' and a.status in ('draft','submitted','approved','needs_changes') then update public.governed_actions set status='cancelled',revision=revision+1,updated_at=ts where id=a.id;perform private.governance_event(p_actor,p_tenant,a.id,op,'CANCELLED',p_command->>'note');return jsonb_build_object('ok',true,'id',a.id);end if;
 if a.status in ('submitted','approved') and a.expires_at<=ts then update public.governed_actions set status='expired',revision=revision+1,updated_at=ts where id=a.id;return private.governance_event(p_actor,p_tenant,a.id,op,'APPROVAL_EXPIRED');end if;
 if not(op='submit' and a.status='draft' or op in ('approve','reject','needs_changes') and a.status='submitted' or op='execute' and a.status='approved') then return private.governance_event(p_actor,p_tenant,a.id,op,'INVALID_TRANSITION_OR_REPLAY');end if;
 if op in ('reject','needs_changes') then update public.governed_actions set status=case when op='reject' then 'rejected' else 'needs_changes' end,revision=revision+1,updated_at=ts where id=a.id;perform private.governance_event(p_actor,p_tenant,a.id,op,'HUMAN_DECISION',p_command->>'note');return jsonb_build_object('ok',true,'id',a.id);end if;
 select * into p from public.policy_rules where tenant_id=p_tenant and category=a.payload->>'category' order by version desc limit 1;
 if p.id is null then reason:='MISSING_POLICY';
 elsif p.id is distinct from nullif(p_command->>'policyId','')::uuid or p.hash is distinct from p_command->>'policyHash' then reason:='STALE_POLICY';
 elsif a.policy_id is not null and a.policy_id<>p.id then reason:='STALE_POLICY';
 elsif (p.content->>'expires_at')::timestamptz<=ts then reason:='EXPIRED_POLICY';
 elsif p_command->'reasons' is null or jsonb_typeof(p_command->'reasons')<>'array' then reason:='MISSING_SERVER_EVALUATION';
 elsif jsonb_array_length(p_command->'reasons')>0 then reason:=left((p_command->'reasons')::text,1000);end if;
 select role::text into reviewer_role from public.memberships where tenant_id=p_tenant and user_id=a.reviewer_id and status='active';
 if reason is null and (reviewer_role is distinct from p.content->>'approver_role' or (p.content->>'separation_of_duties')::boolean and a.requested_by=a.reviewer_id) then reason:='REVIEWER_OR_SEPARATION_DENIED';end if;
 if reason is null and (extract(hour from ts at time zone 'UTC')<(p.content->>'utc_start_hour')::integer or extract(hour from ts at time zone 'UTC')>=(p.content->>'utc_end_hour')::integer) then reason:='OUTSIDE_ALLOWED_HOURS';end if;
 select * into r from public.workflow_runs where tenant_id=p_tenant and id=a.run_id for update;
 if reason is null and (r.status in ('completed','failed','cancelled') or r.workflow_hash<>a.workflow_hash or encode(extensions.digest(r.context::text,'sha256'),'hex')<>a.context_hash) then reason:='STALE_WORKFLOW_CONTEXT';end if;
 if reason is null and not exists(select 1 from public.memberships where tenant_id=p_tenant and user_id=r.owner_id and role='owner' and status='active') then reason:='MISSING_OWNER';end if;
 if reason is not null then return private.governance_event(p_actor,p_tenant,a.id,op,reason);end if;
 if op='submit' then
 update public.governed_actions set status='submitted',revision=revision+1,policy_id=p.id,policy_hash=p.hash,policy_snapshot=p.content,expires_at=least(ts+make_interval(mins=>(p.content->>'approval_minutes')::integer),(p.content->>'expires_at')::timestamptz),escalate_at=ts+make_interval(mins=>(p.content->>'escalation_minutes')::integer),updated_at=ts where id=a.id;
 elsif op='approve' then
 update public.governed_actions set status='approved',revision=revision+1,updated_at=ts where id=a.id;
 if r.status='waiting_for_approval' then perform private.command_workflow_run_p08(p_tenant,r.id,r.revision,'approve',p_command->>'note','{}');end if;
 elsif op='execute' then
 select value into n from jsonb_array_elements(r.graph->'nodes') where value->>'id'=r.current_node;
 if r.current_node is distinct from a.target_node or n->>'capability'<>'simulate_connector' or r.status not in ('running','retry_scheduled') or r.next_attempt_at>ts then return private.governance_event(p_actor,p_tenant,a.id,op,'GATE_NOT_READY');end if;
 perform private.command_workflow_run_p08(p_tenant,r.id,r.revision,'advance','Policy gateway: approved simulation only','{}');
 if exists(select 1 from public.tool_invocations where run_id=r.id and node_id=a.target_node) then
 insert into public.governance_receipts(tenant_id,action_id,run_id,receipt) values(p_tenant,a.id,r.id,jsonb_build_object('mode','SIMULATED','timestamp',clock_timestamp(),'request_hash',a.payload_hash,'policy_hash',p.hash,'tool_version','governed-simulation.v1','outcome','No external effect'));
 update public.governed_actions set status='executed_simulated',revision=revision+1,updated_at=ts where id=a.id;
 else update public.governed_actions set status='execution_failed',revision=revision+1,updated_at=ts where id=a.id;end if;
 end if;
 perform private.governance_event(p_actor,p_tenant,a.id,op,'COMMITTED_SIMULATION_STATE',p_command->>'note');return jsonb_build_object('ok',true,'id',a.id);
end $$;
revoke all on function private.governance_event(uuid,uuid,uuid,text,text,text),private.protect_governed_action() from public,anon,authenticated,service_role;
revoke all on function public.governance_commit(uuid,uuid,jsonb),public.governance_denial(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.governance_commit(uuid,uuid,jsonb),public.governance_denial(uuid,uuid,text,text) to service_role;
