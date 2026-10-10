-- Count old-turn retries in today's budget; conservative attempt reservations are never refunded.
create or replace function public.claim_discovery_turn(p_tenant uuid,p_session uuid,p_request uuid,p_message text,p_model text,p_instructions text,p_max_turns integer)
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
 or (select coalesce(sum(attempt),0) from public.discovery_turns where tenant_id=p_tenant and updated_at>clock_timestamp()-interval '1 day')>=200 then raise exception 'Rate limit' using errcode='54000'; end if;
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

create index discovery_turns_actor_updated on public.discovery_turns(actor_id,updated_at);
create index discovery_turns_tenant_updated on public.discovery_turns(tenant_id,updated_at);
