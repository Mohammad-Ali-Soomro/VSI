-- P05 conversation artifacts are untrusted proposals, NEVER canonical facts or authority.
create table public.discovery_turns (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id),
 session_id uuid not null, actor_id uuid not null references public.profiles(id), request_id uuid not null,
 message text not null check(length(message) between 1 and 2000),
 status text not null default 'pending' check(status in ('pending','succeeded','failed')),
 attempt integer not null default 1 check(attempt between 1 and 2), lease_id uuid not null,
 output jsonb check(output is null or (jsonb_typeof(output)='object' and output->>'schema_version'='conversation.v1' and octet_length(output::text)<24000)),
 error_code text check(error_code in ('TIMEOUT','INVALID_OUTPUT','PROVIDER_ERROR','BUDGET_LIMIT','SETUP_REQUIRED')), signature text check(signature is null or signature ~ '^[a-f0-9]{64}$'),
 model text not null check(length(model) between 1 and 100), instructions_version text not null check(length(instructions_version)<80),
 input_tokens integer check(input_tokens>=0), output_tokens integer check(output_tokens>=0), estimated_cost_usd numeric check(estimated_cost_usd>=0),
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 unique(session_id,request_id), foreign key(tenant_id,session_id) references public.discovery_sessions(tenant_id,id)
);
create index discovery_turns_actor on public.discovery_turns(actor_id,created_at);
create index discovery_turns_tenant on public.discovery_turns(tenant_id,created_at);
alter table public.discovery_turns enable row level security;
revoke all on public.discovery_turns from public,anon,authenticated;
grant select on public.discovery_turns to authenticated;
create policy discovery_turns_read on public.discovery_turns for select to authenticated using(private.current_role(tenant_id) is not null);

create function public.claim_discovery_turn(p_tenant uuid,p_session uuid,p_request uuid,p_message text,p_model text,p_instructions text,p_max_turns integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.discovery_turns; s public.discovery_sessions; token uuid:=gen_random_uuid();
begin
 perform private.require_discovery_writer(p_tenant);
 -- Serialize per actor and tenant across sessions, not just within one process.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,5));
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,6));
 select * into s from public.discovery_sessions where id=p_session and tenant_id=p_tenant for update;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if s.status<>'active' then raise exception 'Resume first' using errcode='22023'; end if;
 if p_message is null or length(btrim(p_message)) not between 1 and 2000 or p_request is null or p_max_turns is null or p_max_turns not between 1 and 100 then raise exception 'Invalid input' using errcode='22023'; end if;
 select * into t from public.discovery_turns where session_id=p_session and request_id=p_request for update;
 if found then
  if t.actor_id<>auth.uid() or t.message<>p_message then raise exception 'Idempotency conflict' using errcode='40001'; end if;
  if t.status='succeeded' or (t.status='pending' and t.updated_at>clock_timestamp()-interval '90 seconds') then return jsonb_build_object('id',t.id,'claimed',false); end if;
  if t.attempt>=2 then raise exception 'Retry limit' using errcode='54000'; end if;
 else
  if (select count(*) from public.discovery_turns where session_id=p_session)>=p_max_turns then raise exception 'Turn budget' using errcode='54000'; end if;
 end if;
 if (select coalesce(sum(attempt),0) from public.discovery_turns where actor_id=auth.uid() and updated_at>clock_timestamp()-interval '1 minute')>=10
 or (select coalesce(sum(attempt),0) from public.discovery_turns where tenant_id=p_tenant and updated_at>clock_timestamp()-interval '1 minute')>=30
 or (select coalesce(sum(attempt),0) from public.discovery_turns where tenant_id=p_tenant and created_at>clock_timestamp()-interval '1 day')>=200 then raise exception 'Rate limit' using errcode='54000'; end if;
 if t.id is null then
  insert into public.discovery_turns(tenant_id,session_id,actor_id,request_id,message,lease_id,model,instructions_version)
  values(p_tenant,p_session,auth.uid(),p_request,p_message,token,p_model,p_instructions) returning * into t;
 else
  update public.discovery_turns set status='pending',attempt=attempt+1,lease_id=token,error_code=null,model=p_model,instructions_version=p_instructions,updated_at=clock_timestamp() where id=t.id returning * into t;
 end if;
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,run_id,after_summary,outcome)
 values(p_tenant,auth.uid(),'user','discovery_sessions',p_session,'update',p_request,t.id,'conversation turn reserved; attempt='||t.attempt,'succeeded');
 return jsonb_build_object('id',t.id,'claimed',true,'lease',token);
end $$;
revoke all on function public.claim_discovery_turn(uuid,uuid,uuid,text,text,text,integer) from public,anon;
grant execute on function public.claim_discovery_turn(uuid,uuid,uuid,text,text,text,integer) to authenticated;

create function public.finish_discovery_turn(p_tenant uuid,p_id uuid,p_lease uuid,p_output jsonb,p_error text,p_input integer,p_output_tokens integer,p_cost numeric,p_signature text)
returns void language plpgsql security definer set search_path='' as $$
declare t public.discovery_turns;
begin
 perform private.require_discovery_writer(p_tenant);
 select * into t from public.discovery_turns where id=p_id and tenant_id=p_tenant and actor_id=auth.uid() for update;
 if not found or t.lease_id is distinct from p_lease or t.status<>'pending' then raise exception 'Stale run' using errcode='40001'; end if;
 if (p_output is null)=(p_error is null) then raise exception 'Invalid result' using errcode='22023'; end if;
 update public.discovery_turns set output=p_output,error_code=p_error,status=case when p_error is null then 'succeeded' else 'failed' end,
 input_tokens=p_input,output_tokens=p_output_tokens,estimated_cost_usd=p_cost,signature=p_signature,updated_at=clock_timestamp() where id=t.id;
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,run_id,after_summary,outcome)
 values(t.tenant_id,auth.uid(),'user','discovery_sessions',t.session_id,'update',t.request_id,t.id,case when p_error is null then 'untrusted conversation proposal recorded' else 'conversation failure recorded: '||p_error end,'succeeded');
end $$;
revoke all on function public.finish_discovery_turn(uuid,uuid,uuid,jsonb,text,integer,integer,numeric,text) from public,anon;
grant execute on function public.finish_discovery_turn(uuid,uuid,uuid,jsonb,text,integer,integer,numeric,text) to authenticated;
comment on table public.discovery_turns is 'Untrusted conversation artifacts, not attested model provenance. Writers can submit proposals through the bounded RPC. No automatic fact persistence or authorization follows from output or claimed usage. Server provider limits are independent of reported usage.';
