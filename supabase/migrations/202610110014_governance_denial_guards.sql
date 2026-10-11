-- Record unauthenticated/foreign-tenant denials without assigning them to a victim tenant.
alter table public.audit_events drop constraint audit_events_check;
alter table public.audit_events add constraint audit_events_check check((entity_type='profiles' and tenant_id is null) or entity_type='governance' or (entity_type<>'profiles' and tenant_id is not null));
alter table public.audit_events drop constraint audit_events_outcome_check;
alter table public.audit_events add constraint audit_events_outcome_check check(outcome in ('succeeded','denied'));
create or replace function private.governance_event(a uuid,t uuid,i uuid,op text,reason text,note text default '') returns jsonb language plpgsql security definer set search_path='' as $$declare rid uuid;result text;begin
 insert into public.governance_events(tenant_id,action_id,actor_id,operation,reason,note) values(t,i,a,left(op,40),left(reason,1000),left(note,1000));
 select run_id into rid from public.governed_actions where tenant_id=t and id=i;
 result:=case when reason in ('POLICY_VERSION_CREATED','DRAFT_VERSION_CREATED','NEW_PAYLOAD_VERSION','POLICY_REVISED','CANCELLED','HUMAN_DECISION','COMMITTED_SIMULATION_STATE') or op in ('expired','escalated') then 'succeeded' else 'denied' end;
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,run_id,after_summary,outcome) values(t,a,case when a is null then 'database' else 'user' end,'governance',coalesce(i,a,gen_random_uuid()),'update',gen_random_uuid(),rid,left(op||': '||reason,1000),result);
 return jsonb_build_object('ok',false,'reason',reason);
end $$;
-- Recheck authority and time after waiting for locks; membership changes cannot race a decision.
create or replace function public.governance_commit(p_actor uuid,p_tenant uuid,p_command jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_command->>'operation';role_name text;reviewer_role text;a public.governed_actions;old_a public.governed_actions;p public.policy_rules;r public.workflow_runs;n jsonb;ver integer;cid uuid;sid uuid;reason text;canonical_text text;binding text;target text;ts timestamptz:=clock_timestamp();
begin
 select m.role::text into role_name from public.memberships m join public.tenants t on t.id=m.tenant_id and t.status='active' where m.tenant_id=p_tenant and m.user_id=p_actor and m.status='active';
 if role_name is null then return private.governance_event(p_actor,null,null,coalesce(op,'invalid'),'TENANT_ACCESS_DENIED');end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,9101));
 perform 1 from public.tenants where id=p_tenant for share;
 perform 1 from public.memberships where tenant_id=p_tenant and status='active' for share;
 select m.role::text into role_name from public.memberships m join public.tenants t on t.id=m.tenant_id and t.status='active' where m.tenant_id=p_tenant and m.user_id=p_actor and m.status='active';
 if role_name is null then return private.governance_event(p_actor,null,null,coalesce(op,'invalid'),'TENANT_ACCESS_DENIED');end if;
 ts:=clock_timestamp();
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
 ts:=clock_timestamp();
 if reason is null and ((a.expires_at is not null and a.expires_at<=ts) or (p.content->>'expires_at')::timestamptz<=ts) then reason:='APPROVAL_OR_POLICY_EXPIRED';end if;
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
