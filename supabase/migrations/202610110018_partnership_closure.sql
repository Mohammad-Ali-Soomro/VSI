-- Closing a canonical dossier withdraws outstanding authority and cancels its run.
create or replace function public.partnership_commit(p_actor uuid,p_tenant uuid,p_command jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text;op text:=p_command->>'operation';cid uuid:=(p_command->>'requestId')::uuid;h text:=encode(extensions.digest(p_command::text,'sha256'),'hex');prior public.partnership_commands;o public.opportunities;d public.partnership_duplicates;b public.partnership_briefs;x jsonb;oid uuid;aid uuid;v integer;result jsonb:='{}';s text;ga public.governed_actions;rr public.workflow_runs;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,9101));
 perform 1 from public.memberships where tenant_id=p_tenant and status='active' for share;
 select m.role::text into role_name from public.memberships m join public.tenants t on t.id=m.tenant_id and t.status='active' where m.tenant_id=p_tenant and m.user_id=p_actor and m.status='active';
 if role_name is null or role_name not in ('owner','operator') then raise exception 'Membership denied' using errcode='42501';end if;
 perform set_config('request.jwt.claim.sub',p_actor::text,true);
 select * into prior from public.partnership_commands where tenant_id=p_tenant and id=cid;
 if found then if prior.hash<>h or prior.actor_id<>p_actor then raise exception 'Changed replay' using errcode='40001';end if;return prior.result;end if;
 if op='import' then
 if jsonb_array_length(p_command->'targets') not between 1 and 50 then raise exception 'Import limit' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(p_command->'targets') loop oid:=private.partnership_intake(p_tenant,p_actor,x);end loop;
 result:=jsonb_build_object('id',oid);
 elsif op='resolve' then
 select * into d from public.partnership_duplicates where tenant_id=p_tenant and id=(p_command->>'id')::uuid for update;
 if d.id is null or d.status<>'pending' then raise exception 'Stale duplicate' using errcode='40001';end if;
 if p_command->>'resolution'='existing' then
 if (p_command->>'accountId')::uuid is distinct from d.candidate_id then raise exception 'Candidate mismatch' using errcode='22023';end if;
 select domain into s from public.accounts where tenant_id=p_tenant and id=d.candidate_id;
 oid:=private.partnership_intake(p_tenant,p_actor,d.target||jsonb_build_object('domain',s),true);
 else oid:=private.partnership_intake(p_tenant,p_actor,d.target,true);end if;
 update public.partnership_duplicates set status=p_command->>'resolution',resolution_note=p_command->>'note',updated_at=clock_timestamp() where id=d.id;
 perform private.partnership_event(p_tenant,p_actor,oid,'dedup_resolved',null,null,p_command->>'note');result:=jsonb_build_object('id',oid);
 elsif op='task' then
 update public.partnership_tasks set status='completed',completed_at=clock_timestamp(),completion_note=p_command->>'note',updated_at=clock_timestamp() where tenant_id=p_tenant and id=(p_command->>'id')::uuid and status='open' returning opportunity_id into oid;
 if oid is null then raise exception 'Task unavailable' using errcode='40001';end if;
 perform private.partnership_event(p_tenant,p_actor,oid,'task_completed',null,null,p_command->>'note');
 else
 select * into o from public.opportunities where tenant_id=p_tenant and id=(p_command->>'id')::uuid for update;
 if o.id is null then raise exception 'Unavailable' using errcode='42501';end if;
 if o.revision is distinct from (p_command->>'revision')::integer then raise exception 'Stale opportunity' using errcode='40001';end if;
 if not exists(select 1 from public.memberships where tenant_id=p_tenant and user_id=o.owner_id and status='active' and role in ('owner','operator')) then raise exception 'Owner unavailable' using errcode='42501';end if;
 oid:=o.id;
 if op='research' then
 if o.stage not in ('NEW','RESEARCH_FAILED') then raise exception 'Research stage' using errcode='22023';end if;
 perform private.partnership_stage(p_tenant,p_actor,oid,'RESEARCH_QUEUED','Deterministic research reservation.');
 if coalesce(p_command->>'failure','')<>'' then perform private.partnership_stage(p_tenant,p_actor,oid,'RESEARCH_FAILED',p_command->>'failure');
 else
 if jsonb_array_length(p_command->'claims') not between 1 and 30 or not exists(select 1 from public.accounts where id=o.account_id and domain='harbor-partners.example') then raise exception 'Unsupported fixture' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(p_command->'claims') loop
 if x->>'source_url'<>'https://harbor-partners.example/about' then raise exception 'Unsupported evidence' using errcode='22023';end if;
 insert into public.partnership_claims(tenant_id,opportunity_id,statement,kind,source_url,source_title,retrieved_at,confidence,limitations,mode) values(p_tenant,oid,x->>'statement',x->>'kind',x->>'source_url',x->>'source_title',(x->>'retrieved_at')::timestamptz,(x->>'confidence')::numeric,x->>'limitations',x->>'mode');end loop;
 perform private.partnership_stage(p_tenant,p_actor,oid,'RESEARCHED','Controlled fixture citations saved; no web research performed.');
 perform private.partnership_stage(p_tenant,p_actor,oid,'QUALIFICATION_REVIEW','Human must decide fit and inspect fixture limitations.');end if;
 elsif op='transition' then
 s:=p_command->>'stage';
 if not (o.stage='QUALIFICATION_REVIEW' and s in ('QUALIFIED','CLOSED_LOST','ARCHIVED') or o.stage in ('NEW','RESEARCH_FAILED','RESEARCHED','QUALIFIED','BRIEF_DRAFT','CLOSED_WON','CLOSED_LOST') and s='ARCHIVED' or o.stage in ('QUALIFIED','BRIEF_DRAFT') and s='CLOSED_LOST' or o.stage='FOLLOW_UP_DUE' and s in ('CLOSED_WON','CLOSED_LOST','ARCHIVED')) then raise exception 'Invalid transition' using errcode='22023';end if;
 if s='QUALIFIED' and not exists(select 1 from public.partnership_claims where tenant_id=p_tenant and opportunity_id=oid) then raise exception 'Evidence missing' using errcode='22023';end if;
 if s in ('ARCHIVED','CLOSED_LOST','CLOSED_WON') then
 for ga in select * from public.governed_actions where tenant_id=p_tenant and run_id=o.run_id and status in ('draft','submitted','approved','needs_changes') for update loop
 update public.governed_actions set status='cancelled',revision=revision+1,updated_at=clock_timestamp() where id=ga.id;
 perform private.governance_event(p_actor,p_tenant,ga.id,'invalidate','PARTNERSHIP_CLOSED');end loop;
 select * into rr from public.workflow_runs where tenant_id=p_tenant and id=o.run_id;
 if rr.id is not null and rr.status not in ('completed','failed','cancelled') then perform public.command_workflow_run(p_tenant,rr.id,rr.revision,'cancel','Canonical opportunity closed','{}');end if;
 end if;
 perform private.partnership_stage(p_tenant,p_actor,oid,s,p_command->>'note');
 elsif op='brief' then
 if o.stage not in ('QUALIFIED','BRIEF_DRAFT','APPROVAL_PENDING','APPROVED_FOR_OUTREACH') then raise exception 'Brief stage' using errcode='22023';end if;
 if jsonb_array_length(p_command->'content'->'evidence_ids')=0 or exists(select 1 from jsonb_array_elements_text(p_command->'content'->'evidence_ids') e where not exists(select 1 from public.partnership_claims where tenant_id=p_tenant and opportunity_id=oid and id=e::uuid)) then raise exception 'Unsupported citation' using errcode='22023';end if;
 for ga in select * from public.governed_actions where tenant_id=p_tenant and run_id=o.run_id and status in ('draft','submitted','approved','needs_changes') for update loop
 update public.governed_actions set status='cancelled',revision=revision+1,updated_at=clock_timestamp() where id=ga.id;
 perform private.governance_event(p_actor,p_tenant,ga.id,'invalidate','PARTNERSHIP_BRIEF_REVISED');end loop;
 select coalesce(max(version),0)+1 into v from public.partnership_briefs where tenant_id=p_tenant and opportunity_id=oid;
 insert into public.partnership_briefs(id,tenant_id,opportunity_id,version,content,body,destination,note,created_by) values(cid,p_tenant,oid,v,p_command->'content',p_command->>'body',p_command->>'destination',p_command->>'note',p_actor);
 update public.opportunities set latest_brief_id=cid where id=oid;
 perform private.partnership_stage(p_tenant,p_actor,oid,'BRIEF_DRAFT',p_command->>'note');
 elsif op='link_run' then
 select * into rr from public.workflow_runs where tenant_id=p_tenant and id=(p_command->>'runId')::uuid for update;
 if o.stage<>'BRIEF_DRAFT' or o.run_id is not null or rr.actor_id<>p_actor or rr.status<>'waiting_for_approval' or rr.input_snapshot->>'opportunity_id' is distinct from oid::text then raise exception 'Invalid linked run' using errcode='22023';end if;
 update public.opportunities set run_id=rr.id,revision=revision+1,updated_at=clock_timestamp() where id=oid;
 perform private.partnership_event(p_tenant,p_actor,oid,'run_linked',null,null,'Published workflow version linked to this exact opportunity.');
 elsif op='link_action' then
 select * into ga from public.governed_actions where tenant_id=p_tenant and id=(p_command->>'actionId')::uuid;
 select * into b from public.partnership_briefs where tenant_id=p_tenant and id=o.latest_brief_id for update;
 if b.id is null or ga.id is null or ga.run_id is distinct from o.run_id or ga.payload->>'body' is distinct from b.body or ga.payload->>'destination' is distinct from b.destination or ga.payload->>'category'<>'email_outbound' then raise exception 'Action binding mismatch' using errcode='22023';end if;
 update public.partnership_briefs set action_id=ga.id,updated_at=clock_timestamp() where id=b.id;
 update public.opportunities set revision=revision+1,updated_at=clock_timestamp() where id=oid;
 perform private.partnership_event(p_tenant,p_actor,oid,'action_linked',null,null,'Exact outbound draft created in existing approval workbench.');
 else raise exception 'Unknown operation' using errcode='22023';end if;
 result:=jsonb_build_object('id',oid);
 end if;
 insert into public.partnership_commands(id,tenant_id,actor_id,hash,result) values(cid,p_tenant,p_actor,h,result);return result;
end $$;

create or replace function private.partnership_action_guard() returns trigger language plpgsql security definer set search_path='' as $$declare o public.opportunities;b public.partnership_briefs;begin
 select * into o from public.opportunities where tenant_id=new.tenant_id and run_id=new.run_id;
 if o.id is null then return new;end if;
 if o.stage not in ('BRIEF_DRAFT','APPROVAL_PENDING','APPROVED_FOR_OUTREACH') then raise exception 'Opportunity closed or not ready' using errcode='22023';end if;
 select * into b from public.partnership_briefs where tenant_id=new.tenant_id and id=o.latest_brief_id;
 if new.payload->>'category'<>'email_outbound' or new.payload->>'body' is distinct from b.body or new.payload->>'destination' is distinct from b.destination then raise exception 'Canonical draft mismatch' using errcode='22023';end if;
 return new;
end $$;
