-- P08. Synchronous, deterministic simulation only. Each RPC is one atomic job.
-- No service role, network calls, dynamic SQL, provider calls or background delivery.
create table public.workflow_runs (
 id uuid primary key, tenant_id uuid not null references public.tenants(id),
 workflow_id uuid not null, workflow_version integer not null, workflow_hash text not null,
 graph jsonb not null, actor_id uuid not null references public.profiles(id), owner_id uuid not null references public.profiles(id),
 policy_version text not null check(policy_version='simulation.v1'), input_snapshot jsonb not null, input_hash text not null,
 context jsonb not null, status text not null check(status in ('queued','running','waiting_for_human','waiting_for_approval','retry_scheduled','completed','failed','cancelled')),
 current_node text not null, revision integer not null default 1, idempotency_key uuid not null,
 fault text not null check(fault in ('none','once','always')), step_budget integer not null check(step_budget between 1 and 200), steps_used integer not null default 0,
 cost_cap_usd numeric not null default 0 check(cost_cap_usd=0), cost_usd numeric not null default 0 check(cost_usd=0),
 manual_retries integer not null default 0 check(manual_retries between 0 and 2), next_attempt_at timestamptz,
 deadline timestamptz not null default now()+interval '24 hours', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(tenant_id,id), unique(tenant_id,idempotency_key), foreign key(tenant_id,workflow_id) references public.workflow_definitions(tenant_id,id)
);
create index workflow_runs_workflow_idx on public.workflow_runs(tenant_id,workflow_id);
create index workflow_runs_actor_idx on public.workflow_runs(actor_id,created_at);
create index workflow_runs_owner_idx on public.workflow_runs(owner_id);
create table public.step_runs (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, run_id uuid not null, node_id text not null,
 status text not null check(status in ('running','waiting_for_human','waiting_for_approval','retry_scheduled','completed','failed','cancelled')),
 attempts integer not null default 0 check(attempts between 0 and 6), input jsonb not null, output jsonb not null default '{}', evidence jsonb not null default '{}',
 idempotency_key text not null, started_at timestamptz not null default now(), completed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(run_id,node_id), unique(tenant_id,id), unique(tenant_id,idempotency_key), foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
create table public.execution_events (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, run_id uuid not null, sequence integer not null,
 node_id text not null, actor_id uuid not null references public.profiles(id), action text not null, from_state text not null, to_state text not null, summary text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(run_id,sequence), foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
create index execution_events_actor_idx on public.execution_events(actor_id);
create table public.tool_invocations (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, run_id uuid not null, node_id text not null,
 capability text not null check(capability in ('summarize','classify','draft','check_evidence','simulate_connector')),
 receipt jsonb not null check(receipt->>'mode'='SIMULATED'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(run_id,node_id), foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
create table public.run_errors (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, run_id uuid not null, node_id text not null,
 code text not null check(code in ('POLICY_BLOCKED','INPUT_INVALID','OUTPUT_INVALID','TRANSIENT_FIXTURE','TIMEOUT','BUDGET_EXCEEDED','OWNER_UNAVAILABLE','TRANSITION_INVALID')),
 retryable boolean not null, attempt integer not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
-- Minimal simulation-only approval queue; P09's broader policy engine is deferred.
create table public.action_requests (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, run_id uuid not null, node_id text not null,
 payload jsonb not null, payload_hash text not null, status text not null check(status in ('pending','approved','rejected','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(run_id,node_id), unique(tenant_id,id), foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
create table public.approval_decisions (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, run_id uuid not null, request_id uuid not null,
 actor_id uuid not null references public.profiles(id), payload_hash text not null, decision text not null check(decision in ('approved','rejected')), note text not null check(length(note) between 5 and 1000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(request_id), foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id), foreign key(tenant_id,request_id) references public.action_requests(tenant_id,id)
);
create index approval_decisions_actor_idx on public.approval_decisions(actor_id);
do $$ declare t text; begin
 foreach t in array array['workflow_runs','step_runs','execution_events','tool_invocations','run_errors','action_requests','approval_decisions'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy member_read on public.%I for select to authenticated using(private.current_role(tenant_id) is not null)',t);
 execute format('create index %I on public.%I(tenant_id,created_at)',t||'_tenant_idx',t);
 if t<>'workflow_runs' then execute format('create index %I on public.%I(tenant_id,run_id)',t||'_run_idx',t); end if;
 if t in ('execution_events','tool_invocations','run_errors','approval_decisions') then
 execute format('create trigger history_guard before update or delete on public.%I for each row execute function private.reject_audit_mutation()',t);
 end if;
 execute format('create trigger truncate_guard before truncate on public.%I for each statement execute function private.reject_audit_mutation()',t);
 end loop;
end $$;
alter table public.audit_events drop constraint audit_events_entity_type_check;
alter table public.audit_events add constraint audit_events_entity_type_check check(entity_type in ('profiles','tenants','memberships','discovery_sessions','discovery_answers','business_blueprints','workflow_definitions','sop_sources','workflow_runs'));

create function private.execution_values(v jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(v)='object' and length(v::text)<=16000 and
 (select count(*)<=20 and coalesce(bool_and(key ~ '^[a-z][a-z0-9_-]{0,49}$' and key not in ('constructor','prototype','__proto__') and jsonb_typeof(value) in ('string','number','boolean') and length(value::text)<=4002),true) from jsonb_each(v))
$$;
create function private.execution_fields(fields jsonb,v jsonb) returns boolean language sql immutable set search_path='' as $$
 select not exists(select 1 from jsonb_array_elements(fields) f where
 ((f->>'required')::boolean and not v ? (f->>'name')) or
 (v ? (f->>'name') and jsonb_typeof(v->(f->>'name'))<>f->>'type'))
$$;
create function private.execution_event(r public.workflow_runs, old_state text, a text, s text) returns void language plpgsql security definer set search_path='' as $$ begin
 insert into public.execution_events(tenant_id,run_id,sequence,node_id,actor_id,action,from_state,to_state,summary)
 values(r.tenant_id,r.id,r.revision,r.current_node,auth.uid(),a,old_state,r.status,s);
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,run_id,before_summary,after_summary,outcome)
 values(r.tenant_id,auth.uid(),'user','workflow_runs',r.id,'update',gen_random_uuid(),r.id,old_state,a||': '||r.status,'succeeded');
end $$;
create function private.execution_immutable() returns trigger language plpgsql set search_path='' as $$ begin
 if tg_op='DELETE' or (to_jsonb(new)-array['status','current_node','revision','context','steps_used','manual_retries','next_attempt_at','updated_at']) is distinct from (to_jsonb(old)-array['status','current_node','revision','context','steps_used','manual_retries','next_attempt_at','updated_at']) then raise exception 'Run snapshot is immutable' using errcode='42501';end if;
 return new;
end $$;
create trigger run_snapshot_guard before update or delete on public.workflow_runs for each row execute function private.execution_immutable();

create function public.start_workflow_run(p_tenant uuid,p_id uuid,p_workflow uuid,p_input jsonb,p_owner_confirmed boolean,p_fault text default 'none',p_budget integer default 120,p_cost numeric default 0) returns uuid language plpgsql security definer set search_path='' as $$
declare w public.workflow_definitions; r public.workflow_runs; own uuid; first_id text;
begin
 if coalesce(private.current_role(p_tenant)::text,'') not in ('owner','operator') or not exists(select 1 from public.tenants where id=p_tenant and status='active') then raise exception 'Forbidden' using errcode='42501';end if;
 if p_id is null or p_input is null or not private.execution_values(p_input) or p_owner_confirmed is distinct from true or p_fault is null or p_fault not in ('none','once','always') or p_budget is null or p_budget not between 1 and 200 or p_cost is distinct from 0::numeric then raise exception 'Invalid bounded simulation input' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,8101));
 select * into r from public.workflow_runs where tenant_id=p_tenant and idempotency_key=p_id;
 if found then
 if r.workflow_id<>p_workflow or r.input_snapshot<>p_input or r.fault<>p_fault or r.step_budget<>p_budget then raise exception 'Idempotency conflict' using errcode='40001';end if;
 return r.id;end if;
 if (select count(*) from public.workflow_runs where tenant_id=p_tenant and created_at>now()-interval '1 minute')>=10 or (select count(*) from public.workflow_runs where actor_id=auth.uid() and created_at>now()-interval '1 day')>=100 then raise exception 'Run rate limit' using errcode='54000';end if;
 select * into w from public.workflow_definitions where tenant_id=p_tenant and id=p_workflow and status='published_for_simulation';
 if not found then raise exception 'Published workflow required' using errcode='22023';end if;
 perform private.validate_workflow(w.content,true);
 perform private.workflow_source(p_tenant,w.blueprint_id,w.proposal_id,w.sop_source_id,w.content);
 select m.user_id into own from public.memberships m join public.tenants t on t.id=m.tenant_id and t.owner_user_id=m.user_id where m.tenant_id=p_tenant and m.role='owner' and m.status='active';
 if own is null then raise exception 'Active accountable owner required' using errcode='22023';end if;
 select n->>'id' into first_id from jsonb_array_elements(w.content->'nodes') n where n->>'kind'='start';
 insert into public.workflow_runs(id,tenant_id,workflow_id,workflow_version,workflow_hash,graph,actor_id,owner_id,policy_version,input_snapshot,input_hash,context,status,current_node,idempotency_key,fault,step_budget)
 values(p_id,p_tenant,w.id,w.version,w.content_hash,w.content,auth.uid(),own,'simulation.v1',p_input,encode(extensions.digest(p_input::text,'sha256'),'hex'),p_input,'queued',first_id,p_id,p_fault,p_budget) returning * into r;
 perform private.execution_event(r,'queued','queued','Exact published version frozen; accountable business owner confirmed for simulation.');
 return r.id;
end $$;

create function public.command_workflow_run(p_tenant uuid,p_id uuid,p_revision integer,p_operation text,p_note text default '',p_output jsonb default '{}') returns uuid language plpgsql security definer set search_path='' as $$
declare r public.workflow_runs; s public.step_runs; req public.action_requests; n jsonb; f jsonb; e jsonb; out_data jsonb:='{}'; ev jsonb; dest text; matches integer:=0; old_state text; action text:=p_operation; err text; retriable boolean:=false; outcome text:='success'; role_name text; due timestamptz; node_key text;
begin
 role_name:=coalesce(private.current_role(p_tenant)::text,'');
 if role_name not in ('owner','operator','approver') or not exists(select 1 from public.tenants where id=p_tenant and status='active') then raise exception 'Forbidden' using errcode='42501';end if;
 if p_operation is null or p_operation not in ('advance','human','approve','reject','cancel','retry') or p_note is null or length(p_note)>1000 or p_output is null or not private.execution_values(p_output) then raise exception 'Invalid command' using errcode='22023';end if;
 if (p_operation in ('approve','reject') and role_name not in ('owner','approver')) or (p_operation not in ('approve','reject') and role_name not in ('owner','operator')) then raise exception 'Role cannot perform this command' using errcode='42501';end if;
 select * into r from public.workflow_runs where tenant_id=p_tenant and id=p_id for update;
 if not found then raise exception 'Unavailable' using errcode='42501';end if;
 if r.revision is distinct from p_revision then return r.id;end if; -- duplicate/stale job: no second effect
 if r.status in ('completed','cancelled') then raise exception 'Terminal run' using errcode='22023';end if;
 if p_operation in ('human','approve','reject','retry','cancel') and length(btrim(p_note))<5 then raise exception 'Explanation required' using errcode='22023';end if;
 old_state:=r.status; node_key:=r.current_node;
 select value into n from jsonb_array_elements(r.graph->'nodes') where value->>'id'=node_key;
 select * into s from public.step_runs where run_id=r.id and node_id=node_key;
 if p_operation='cancel' then
 if r.status='failed' then raise exception 'Already stopped' using errcode='22023';end if;
 r.status:='cancelled'; action:='cancelled';
 update public.step_runs set status='cancelled',updated_at=now() where run_id=r.id and status not in ('completed','failed');
 update public.action_requests set status='cancelled',updated_at=now() where run_id=r.id and status='pending';
 elsif p_operation='retry' then
 if r.status<>'failed' or r.manual_retries>=2 or s.attempts>=6 or not exists(select 1 from public.run_errors where run_id=r.id and node_id=node_key and retryable) or exists(select 1 from public.run_errors where run_id=r.id and node_id=node_key and not retryable) then raise exception 'This failure is not retryable; create a reviewed new run' using errcode='22023';end if;
 r.manual_retries:=r.manual_retries+1;r.status:='running';r.next_attempt_at:=null;action:='manual_retry';
 update public.step_runs set status='running',updated_at=now() where id=s.id;
 else
 if r.status='failed' then raise exception 'Failed run requires safe retry' using errcode='22023';end if;
 if p_operation='advance' and r.status in ('waiting_for_human','waiting_for_approval') then return r.id;end if;
 if p_operation='advance' and r.next_attempt_at>now() then return r.id;end if;
 if p_operation='human' and r.status<>'waiting_for_human' or p_operation in ('approve','reject') and r.status<>'waiting_for_approval' then raise exception 'Invalid state transition' using errcode='22023';end if;
 if s.id is null then
 insert into public.step_runs(tenant_id,run_id,node_id,status,input,idempotency_key) values(p_tenant,r.id,node_key,'running',r.context,r.id::text||':'||node_key) returning * into s;
 end if;
 if r.deadline<=now() then err:='TIMEOUT';
 elsif not exists(select 1 from public.memberships where tenant_id=p_tenant and user_id=r.owner_id and role='owner' and status='active') then err:='OWNER_UNAVAILABLE';
 elsif r.steps_used>=r.step_budget or r.cost_usd>r.cost_cap_usd then err:='BUDGET_EXCEEDED';
 elsif n->>'idempotency'<>'workflow_run_step' or n->>'capability' not in ('none','summarize','classify','draft','check_evidence','simulate_connector') then err:='POLICY_BLOCKED';
 elsif not private.execution_fields(n->'input_schema',r.context) then err:='INPUT_INVALID';
 elsif n->>'kind'<>'wait' and s.started_at+make_interval(secs=>(n->>'timeout_seconds')::integer)<=now() then err:='TIMEOUT';
 end if;
 if err is null and p_operation='advance' and n->>'kind' in ('human_task','approval') then
 r.status:=case when n->>'kind'='human_task' then 'waiting_for_human' else 'waiting_for_approval' end;action:=r.status;
 update public.step_runs set status=r.status,updated_at=now() where id=s.id;
 if n->>'kind'='approval' then
 ev:=jsonb_build_object('mode','SIMULATED','run_id',r.id,'workflow_hash',r.workflow_hash,'node_id',node_key,'context',r.context,'policy_version',r.policy_version);
 insert into public.action_requests(tenant_id,run_id,node_id,payload,payload_hash,status) values(p_tenant,r.id,node_key,ev,encode(extensions.digest(ev::text,'sha256'),'hex'),'pending');
 end if;
 elsif err is null and p_operation='advance' and n->>'kind'='wait' and s.started_at+make_interval(secs=>(n->>'timeout_seconds')::integer)>now() then
 r.status:='retry_scheduled';r.next_attempt_at:=s.started_at+make_interval(secs=>(n->>'timeout_seconds')::integer);action:='timer_wait';
 update public.step_runs set status='retry_scheduled',updated_at=now() where id=s.id;
 else
 s.attempts:=s.attempts+1;r.steps_used:=r.steps_used+1;
 if err is null and r.fault<>'none' and n->>'capability'<>'none' and (r.fault='always' or s.attempts=1) then err:='TRANSIENT_FIXTURE';retriable:=true;end if;
 if err is null then
 if p_operation in ('approve','reject') then
 select * into req from public.action_requests where run_id=r.id and node_id=node_key and status='pending' for update;
 if not found or req.payload->'context'<>r.context or req.payload_hash<>encode(extensions.digest(req.payload::text,'sha256'),'hex') then raise exception 'Approval payload changed' using errcode='40001';end if;
 insert into public.approval_decisions(tenant_id,run_id,request_id,actor_id,payload_hash,decision,note) values(p_tenant,r.id,req.id,auth.uid(),req.payload_hash,case when p_operation='approve' then 'approved' else 'rejected' end,p_note);
 update public.action_requests set status=case when p_operation='approve' then 'approved' else 'rejected' end,updated_at=now() where id=req.id;
 if p_operation='reject' then outcome:='failure';end if;
 end if;
 if p_operation='human' then out_data:=p_output;
 else
 for f in select value from jsonb_array_elements(n->'output_schema') loop
 if r.context ? (f->>'name') and jsonb_typeof(r.context->(f->>'name'))=f->>'type' then out_data:=out_data||jsonb_build_object(f->>'name',r.context->(f->>'name'));
 elsif f->>'type'='string' then out_data:=out_data||jsonb_build_object(f->>'name','SIMULATED: '||(n->>'label')||'. Fixture only; no external action or verified research.');
 elsif (f->>'required')::boolean then err:='OUTPUT_INVALID';end if;
 end loop;
 end if;
 if not private.execution_fields(n->'output_schema',out_data) then err:='OUTPUT_INVALID';end if;
 if err is null and n->>'kind' not in ('success','failure') then
 for e in select value from jsonb_array_elements(r.graph->'edges') where value->>'source'=node_key and value->>'outcome'=outcome loop
 if e->'condition'='null'::jsonb or (r.context ? (e->'condition'->>'field') and jsonb_typeof(r.context->(e->'condition'->>'field'))=jsonb_typeof(e->'condition'->'value') and case when e->'condition'->>'op'='equals' then r.context->(e->'condition'->>'field')=e->'condition'->'value' else r.context->(e->'condition'->>'field')<>e->'condition'->'value' end) then dest:=e->>'target';matches:=matches+1;end if;
 end loop;
 if matches<>1 then err:='TRANSITION_INVALID';end if;
 end if;
 end if;
 if err is not null then
 insert into public.run_errors(tenant_id,run_id,node_id,code,retryable,attempt) values(p_tenant,r.id,node_key,err,retriable,s.attempts);
 r.status:=case when retriable and s.attempts<3 then 'retry_scheduled' else 'failed' end;r.next_attempt_at:=case when r.status='retry_scheduled' then now()+make_interval(secs=>power(2,s.attempts)::integer) else null end;action:=err;
 update public.step_runs set status=r.status,attempts=s.attempts,updated_at=now() where id=s.id;
 else
 ev:=jsonb_build_object('mode','SIMULATED','sources',n->'evidence','required_evidence',n->'required_evidence','model','deterministic-fixture','prompt_version','execution.v1','cost_usd',0,'limitations','Synthetic result, not verified public research or a live action.','note',p_note);
 if n->>'kind'='research' then ev:=ev||jsonb_build_object('source_fixture',jsonb_build_object('url','https://example.com/fictional-target','title','Fictional partner / agency research','claim','Synthetic organization requests an introductory brief.'));end if;
 if n->>'kind'='intake' then out_data:=out_data||jsonb_build_object('canonical_record_id',r.id::text);end if;
 if n->>'capability'<>'none' then
 insert into public.tool_invocations(tenant_id,run_id,node_id,capability,receipt) values(p_tenant,r.id,node_key,n->>'capability',jsonb_build_object('mode','SIMULATED','timestamp',now(),'request_hash',encode(extensions.digest(jsonb_build_object('run',r.id,'node',node_key,'input',s.input)::text,'sha256'),'hex'),'tool_version','fixture.v1','outcome','Simulated result only; no live effect.'));
 end if;
 update public.step_runs set status='completed',attempts=s.attempts,output=out_data,evidence=ev,completed_at=now(),updated_at=now() where id=s.id;
 r.context:=r.context||out_data;r.next_attempt_at:=null;
 r.status:=case n->>'kind' when 'success' then 'completed' when 'failure' then 'failed' else 'running' end;
 if dest is not null then r.current_node:=dest;end if;action:=case when p_operation in ('approve','reject','human') then p_operation else 'step_completed' end;
 end if;
 end if;
 end if;
 r.revision:=r.revision+1;r.updated_at:=now();
 update public.workflow_runs set status=r.status,current_node=r.current_node,revision=r.revision,context=r.context,steps_used=r.steps_used,manual_retries=r.manual_retries,next_attempt_at=r.next_attempt_at,updated_at=r.updated_at where id=r.id;
 -- Event node identifies the step that caused the transition, not its successor.
 r.current_node:=node_key;
 perform private.execution_event(r,old_state,action,case when length(p_note)>0 then 'Human explanation retained in step evidence or decision; ' else '' end||'Simulation transition: '||action);
 return r.id;
end $$;
revoke all on function private.execution_values(jsonb),private.execution_fields(jsonb,jsonb),private.execution_event(public.workflow_runs,text,text,text),private.execution_immutable() from public,anon,authenticated;
revoke all on function public.start_workflow_run(uuid,uuid,uuid,jsonb,boolean,text,integer,numeric),public.command_workflow_run(uuid,uuid,integer,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.start_workflow_run(uuid,uuid,uuid,jsonb,boolean,text,integer,numeric),public.command_workflow_run(uuid,uuid,integer,text,text,jsonb) to authenticated;
