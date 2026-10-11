-- Additive hardening after initial disposable-database verification.
alter table public.step_runs alter column started_at set default clock_timestamp();
create function private.execution_transition_guard() returns trigger language plpgsql set search_path='' as $$ begin
 if new.revision<>old.revision+1 or not (
 (old.status='queued' and new.status in ('running','failed','cancelled')) or
 (old.status='running' and new.status in ('running','waiting_for_human','waiting_for_approval','retry_scheduled','completed','failed','cancelled')) or
 (old.status in ('waiting_for_human','waiting_for_approval') and new.status in ('running','failed','cancelled')) or
 (old.status='retry_scheduled' and new.status in ('running','retry_scheduled','failed','cancelled')) or
 (old.status='failed' and new.status='running' and new.manual_retries=old.manual_retries+1)
 ) then raise exception 'Invalid execution state transition' using errcode='22023';end if;
 return new;
end $$;
revoke all on function private.execution_transition_guard() from public,anon,authenticated;
create trigger run_transition_guard before update on public.workflow_runs for each row execute function private.execution_transition_guard();
create or replace function public.command_workflow_run(p_tenant uuid,p_id uuid,p_revision integer,p_operation text,p_note text default '',p_output jsonb default '{}') returns uuid language plpgsql security definer set search_path='' as $$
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
 update public.step_runs set status='cancelled',updated_at=clock_timestamp() where run_id=r.id and status not in ('completed','failed');
 update public.action_requests set status='cancelled',updated_at=clock_timestamp() where run_id=r.id and status='pending';
 elsif p_operation='retry' then
 if r.status<>'failed' or r.manual_retries>=2 or s.attempts>=6 or not exists(select 1 from public.run_errors where run_id=r.id and node_id=node_key and retryable) or exists(select 1 from public.run_errors where run_id=r.id and node_id=node_key and not retryable) then raise exception 'This failure is not retryable; create a reviewed new run' using errcode='22023';end if;
 r.manual_retries:=r.manual_retries+1;r.status:='running';r.next_attempt_at:=null;action:='manual_retry';
 update public.step_runs set status='running',updated_at=clock_timestamp() where id=s.id;
 else
 if r.status='failed' then raise exception 'Failed run requires safe retry' using errcode='22023';end if;
 if p_operation='advance' and r.status in ('waiting_for_human','waiting_for_approval') then return r.id;end if;
 if p_operation='advance' and r.next_attempt_at>clock_timestamp() then return r.id;end if;
 if p_operation='human' and r.status<>'waiting_for_human' or p_operation in ('approve','reject') and r.status<>'waiting_for_approval' then raise exception 'Invalid state transition' using errcode='22023';end if;
 if s.id is null then
 insert into public.step_runs(tenant_id,run_id,node_id,status,input,idempotency_key) values(p_tenant,r.id,node_key,'running',r.context,r.id::text||':'||node_key) returning * into s;
 end if;
 if r.deadline<=clock_timestamp() then err:='TIMEOUT';
 elsif not exists(select 1 from public.memberships where tenant_id=p_tenant and user_id=r.owner_id and role='owner' and status='active') then err:='OWNER_UNAVAILABLE';
 elsif r.steps_used>=r.step_budget or r.cost_usd>r.cost_cap_usd then err:='BUDGET_EXCEEDED';
 elsif n->>'idempotency'<>'workflow_run_step' or n->>'capability' not in ('none','summarize','classify','draft','check_evidence','simulate_connector') then err:='POLICY_BLOCKED';
 elsif not private.execution_fields(n->'input_schema',r.context) then err:='INPUT_INVALID';
 elsif n->>'kind'<>'wait' and s.started_at+make_interval(secs=>(n->>'timeout_seconds')::integer)<=clock_timestamp() then err:='TIMEOUT';
 end if;
 if err is null and p_operation='advance' and (n->>'kind' in ('human_task','approval') or n->>'actor'='human') then
 r.status:=case when n->>'kind'='approval' then 'waiting_for_approval' else 'waiting_for_human' end;action:=r.status;
 update public.step_runs set status=r.status,updated_at=clock_timestamp() where id=s.id;
 if n->>'kind'='approval' then
 ev:=jsonb_build_object('mode','SIMULATED','run_id',r.id,'workflow_hash',r.workflow_hash,'node_id',node_key,'context',r.context,'policy_version',r.policy_version);
 insert into public.action_requests(tenant_id,run_id,node_id,payload,payload_hash,status) values(p_tenant,r.id,node_key,ev,encode(extensions.digest(ev::text,'sha256'),'hex'),'pending');
 end if;
 elsif err is null and p_operation='advance' and n->>'kind'='wait' and s.started_at+make_interval(secs=>(n->>'timeout_seconds')::integer)>clock_timestamp() then
 r.status:='retry_scheduled';r.next_attempt_at:=s.started_at+make_interval(secs=>(n->>'timeout_seconds')::integer);action:='timer_wait';
 update public.step_runs set status='retry_scheduled',updated_at=clock_timestamp() where id=s.id;
 else
 s.attempts:=s.attempts+1;r.steps_used:=r.steps_used+1;
 if err is null and r.fault<>'none' and n->>'capability'<>'none' and (r.fault='always' or s.attempts=1) then err:='TRANSIENT_FIXTURE';retriable:=true;end if;
 if err is null then
 if p_operation in ('approve','reject') then
 select * into req from public.action_requests where run_id=r.id and node_id=node_key and status='pending' for update;
 if not found or req.payload->'context'<>r.context or req.payload_hash<>encode(extensions.digest(req.payload::text,'sha256'),'hex') then raise exception 'Approval payload changed' using errcode='40001';end if;
 insert into public.approval_decisions(tenant_id,run_id,request_id,actor_id,payload_hash,decision,note) values(p_tenant,r.id,req.id,auth.uid(),req.payload_hash,case when p_operation='approve' then 'approved' else 'rejected' end,p_note);
 update public.action_requests set status=case when p_operation='approve' then 'approved' else 'rejected' end,updated_at=clock_timestamp() where id=req.id;
 if p_operation='reject' then outcome:='failure';end if;
 end if;
 if p_operation='human' then out_data:=p_output; if exists(select 1 from jsonb_object_keys(p_output) k where not exists(select 1 from jsonb_array_elements(n->'output_schema') f where f->>'name'=k)) then err:='OUTPUT_INVALID';end if;
 else
 for f in select value from jsonb_array_elements(n->'output_schema') loop
 if n->>'kind' in ('approval','decision','wait','success','failure') and r.context ? (f->>'name') and jsonb_typeof(r.context->(f->>'name'))=f->>'type' then out_data:=out_data||jsonb_build_object(f->>'name',r.context->(f->>'name'));
 elsif f->>'type'='string' then out_data:=out_data||jsonb_build_object(f->>'name','SIMULATED: '||(n->>'label')||'. Target: '||left(coalesce(r.context->>'record','unspecified fictional record'),1000)||'. Proposed next action: review fit, evidence and human ownership before a fictional introductory brief. Fixture only; no verified research or external effect.');
 elsif (f->>'required')::boolean then err:='OUTPUT_INVALID';end if;
 end loop;
 end if;
 if length((r.context||out_data)::text)>32000 or not private.execution_fields(n->'output_schema',out_data) then err:='OUTPUT_INVALID';end if;
 if err is null and n->>'kind' not in ('success','failure') then
 for e in select value from jsonb_array_elements(r.graph->'edges') where value->>'source'=node_key and value->>'outcome'=outcome loop
 if e->'condition'='null'::jsonb or (r.context ? (e->'condition'->>'field') and jsonb_typeof(r.context->(e->'condition'->>'field'))=jsonb_typeof(e->'condition'->'value') and case when e->'condition'->>'op'='equals' then r.context->(e->'condition'->>'field')=e->'condition'->'value' else r.context->(e->'condition'->>'field')<>e->'condition'->'value' end) then dest:=e->>'target';matches:=matches+1;end if;
 end loop;
 if matches<>1 then err:='TRANSITION_INVALID';end if;
 end if;
 end if;
 if err is not null then
 insert into public.run_errors(tenant_id,run_id,node_id,code,retryable,attempt) values(p_tenant,r.id,node_key,err,retriable,s.attempts);
 r.status:=case when retriable and s.attempts<3 then 'retry_scheduled' else 'failed' end;r.next_attempt_at:=case when r.status='retry_scheduled' then clock_timestamp()+make_interval(secs=>power(2,s.attempts)::integer) else null end;action:=err;
 update public.step_runs set status=r.status,attempts=s.attempts,updated_at=clock_timestamp() where id=s.id;
 else
 ev:=jsonb_build_object('mode','SIMULATED','sources',n->'evidence','required_evidence',n->'required_evidence','model','deterministic-fixture','prompt_version','execution.v1','cost_usd',0,'limitations','Synthetic result, not verified public research or a live action.','note',p_note);
 if n->>'kind'='research' then ev:=ev||jsonb_build_object('source_fixture',jsonb_build_object('url','https://example.com/fictional-target','title','Fictional partner / agency research','claim','Synthetic organization requests an introductory brief.'));end if;
 if n->>'kind'='intake' then out_data:=out_data||jsonb_build_object('canonical_record_id',r.id::text);end if;
 if n->>'capability'<>'none' then
 insert into public.tool_invocations(tenant_id,run_id,node_id,capability,receipt) values(p_tenant,r.id,node_key,n->>'capability',jsonb_build_object('mode','SIMULATED','timestamp',clock_timestamp(),'request_hash',encode(extensions.digest(jsonb_build_object('run',r.id,'node',node_key,'input',s.input)::text,'sha256'),'hex'),'tool_version','fixture.v1','outcome','Simulated result only; no live effect.'));
 end if;
 update public.step_runs set status='completed',attempts=s.attempts,output=out_data,evidence=ev,completed_at=clock_timestamp(),updated_at=clock_timestamp() where id=s.id;
 r.context:=r.context||out_data;r.next_attempt_at:=null;
 r.status:=case n->>'kind' when 'success' then 'completed' when 'failure' then 'failed' else 'running' end;
 if dest is not null then r.current_node:=dest;end if;action:=case when p_operation in ('approve','reject','human') then p_operation else 'step_completed' end;
 end if;
 end if;
 end if;
 r.revision:=r.revision+1;r.updated_at:=clock_timestamp();
 update public.workflow_runs set status=r.status,current_node=r.current_node,revision=r.revision,context=r.context,steps_used=r.steps_used,manual_retries=r.manual_retries,next_attempt_at=r.next_attempt_at,updated_at=r.updated_at where id=r.id;
 -- Event node identifies the step that caused the transition, not its successor.
 r.current_node:=node_key;
 perform private.execution_event(r,old_state,action,'Simulation transition: '||action||case when length(p_note)>0 then '. Review note: '||p_note else '' end);
 return r.id;
end $$;
