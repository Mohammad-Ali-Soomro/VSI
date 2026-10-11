-- P10 canonical venture configuration. All application writes use a scoped server RPC.
create table public.accounts (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),name text not null check(length(name) between 2 and 160),domain text not null check(domain=lower(domain) and length(domain)<=253),domain_verified_by uuid not null references public.profiles(id),created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),unique(tenant_id,domain)
);
create table public.contacts (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,account_id uuid not null,name text not null,email text,source_url text not null,created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),foreign key(tenant_id,account_id) references public.accounts(tenant_id,id),unique(tenant_id,account_id,email)
);
create table public.source_records (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,account_id uuid not null,url text not null check(url ~ '^https?://'),title text not null,status text not null check(status in ('user_attested','fixture','unverified')),created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),foreign key(tenant_id,account_id) references public.accounts(tenant_id,id),unique(tenant_id,account_id,url)
);
create table public.opportunities (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,account_id uuid not null,owner_id uuid not null references public.profiles(id),stage text not null default 'NEW' check(stage in ('NEW','RESEARCH_QUEUED','RESEARCHED','QUALIFICATION_REVIEW','QUALIFIED','BRIEF_DRAFT','APPROVAL_PENDING','APPROVED_FOR_OUTREACH','CONTACTED_SIMULATED','FOLLOW_UP_DUE','CLOSED_WON','CLOSED_LOST','ARCHIVED','RESEARCH_FAILED')),revision integer not null default 1,run_id uuid,latest_brief_id uuid,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),unique(tenant_id,account_id),unique(tenant_id,run_id),foreign key(tenant_id,account_id) references public.accounts(tenant_id,id),foreign key(tenant_id,run_id) references public.workflow_runs(tenant_id,id)
);
create table public.partnership_claims (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,opportunity_id uuid not null,statement text not null,kind text not null check(kind in ('fact','inference')),source_url text not null check(source_url ~ '^https://'),source_title text not null,retrieved_at timestamptz not null,confidence numeric not null check(confidence between 0 and 1),limitations text not null check(length(limitations)>1),mode text not null check(mode='fixture'),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),foreign key(tenant_id,opportunity_id) references public.opportunities(tenant_id,id)
);
create table public.partnership_briefs (
 id uuid primary key,tenant_id uuid not null,opportunity_id uuid not null,version integer not null check(version>0),content jsonb not null check(content->>'schema_version'='partnership-brief.v1'),body text not null check(length(body) between 2 and 8000),destination text not null check(length(destination) between 3 and 254),note text not null,created_by uuid not null references public.profiles(id),action_id uuid,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),unique(tenant_id,opportunity_id,version),foreign key(tenant_id,opportunity_id) references public.opportunities(tenant_id,id),foreign key(tenant_id,action_id) references public.governed_actions(tenant_id,id)
);
alter table public.opportunities add foreign key(tenant_id,latest_brief_id) references public.partnership_briefs(tenant_id,id);
create table public.partnership_tasks (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,opportunity_id uuid not null,owner_id uuid not null references public.profiles(id),kind text not null,reason text not null,due_at timestamptz not null,status text not null default 'open' check(status in ('open','completed')),completed_at timestamptz,completion_note text not null default '',created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),unique(tenant_id,opportunity_id,kind),foreign key(tenant_id,opportunity_id) references public.opportunities(tenant_id,id)
);
create table public.partnership_duplicates (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),target jsonb not null,candidate_id uuid not null,status text not null default 'pending' check(status in ('pending','separate','existing')),resolution_note text not null default '',created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(tenant_id,id),foreign key(tenant_id,candidate_id) references public.accounts(tenant_id,id)
);
create table public.partnership_events (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),opportunity_id uuid,actor_id uuid not null references public.profiles(id),operation text not null,from_stage text,to_stage text,note text not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),foreign key(tenant_id,opportunity_id) references public.opportunities(tenant_id,id)
);
create table public.partnership_commands (
 id uuid not null,tenant_id uuid not null references public.tenants(id),actor_id uuid not null references public.profiles(id),hash text not null,result jsonb not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),primary key(tenant_id,id)
);
do $$declare tab text;begin
 foreach tab in array array['accounts','contacts','source_records','opportunities','partnership_claims','partnership_briefs','partnership_tasks','partnership_duplicates','partnership_events','partnership_commands'] loop
 execute format('alter table public.%I enable row level security',tab);
 execute format('revoke all on public.%I from anon,authenticated',tab);
 execute format('grant select on public.%I to authenticated',tab);
 execute format('create policy member_read on public.%I for select to authenticated using (private.current_role(tenant_id) is not null)',tab);
 execute format('create index %I on public.%I(tenant_id,created_at)',tab||'_tenant_idx',tab);
 end loop;
end $$;
create index contacts_account_idx on public.contacts(tenant_id,account_id);
create index claims_opportunity_idx on public.partnership_claims(tenant_id,opportunity_id);
create index briefs_action_idx on public.partnership_briefs(tenant_id,action_id);
create index tasks_owner_idx on public.partnership_tasks(owner_id);
create index opportunities_owner_idx on public.opportunities(owner_id);
create index events_opportunity_idx on public.partnership_events(tenant_id,opportunity_id);
create index duplicates_candidate_idx on public.partnership_duplicates(tenant_id,candidate_id);
create trigger partnership_events_append_only before update or delete on public.partnership_events for each row execute function private.reject_audit_mutation();
create trigger partnership_claims_append_only before update or delete on public.partnership_claims for each row execute function private.reject_audit_mutation();
create trigger partnership_commands_append_only before update or delete on public.partnership_commands for each row execute function private.reject_audit_mutation();
alter table public.audit_events drop constraint audit_events_entity_type_check;
alter table public.audit_events add constraint audit_events_entity_type_check check(entity_type in ('profiles','tenants','memberships','discovery_sessions','discovery_answers','business_blueprints','workflow_definitions','sop_sources','workflow_runs','governance','partnerships'));

create function private.partnership_event(t uuid,a uuid,o uuid,op text,old_stage text,new_stage text,note text) returns void language plpgsql security definer set search_path='' as $$begin
 insert into public.partnership_events(tenant_id,actor_id,opportunity_id,operation,from_stage,to_stage,note) values(t,a,o,op,old_stage,new_stage,left(note,2000));
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,after_summary,outcome) values(t,a,'user','partnerships',coalesce(o,a),'update',gen_random_uuid(),left(op||': '||coalesce(new_stage,'record'),1000),'succeeded');
end $$;
create function private.partnership_stage(t uuid,a uuid,o uuid,s text,note text) returns void language plpgsql security definer set search_path='' as $$declare prev text;owner_uuid uuid;begin
 select stage,owner_id into prev,owner_uuid from public.opportunities where tenant_id=t and id=o for update;
 update public.opportunities set stage=s,revision=revision+1,updated_at=clock_timestamp() where tenant_id=t and id=o;
 perform private.partnership_event(t,a,o,'stage',prev,s,note);
 if s in ('QUALIFICATION_REVIEW','RESEARCH_FAILED','FOLLOW_UP_DUE') then
 insert into public.partnership_tasks(tenant_id,opportunity_id,owner_id,kind,reason,due_at) values(t,o,owner_uuid,s,'Stage '||s||': '||note,clock_timestamp()+interval '2 days') on conflict(tenant_id,opportunity_id,kind) do nothing;
 end if;
end $$;
create function private.partnership_intake(t uuid,a uuid,x jsonb,force_separate boolean default false) returns uuid language plpgsql security definer set search_path='' as $$declare aid uuid;oid uuid;candidate uuid;begin
 select id into aid from public.accounts where tenant_id=t and domain=x->>'domain';
 if aid is null and not force_separate then
 select id into candidate from public.accounts where tenant_id=t and (regexp_replace(lower(name),'[^a-z0-9]','','g')=regexp_replace(lower(x->>'name'),'[^a-z0-9]','','g') or left(regexp_replace(lower(name),'[^a-z0-9]','','g'),6)=left(regexp_replace(lower(x->>'name'),'[^a-z0-9]','','g'),6)) order by created_at limit 1;
 if candidate is not null then
 if not exists(select 1 from public.partnership_duplicates where tenant_id=t and target->>'domain'=x->>'domain' and status='pending') then insert into public.partnership_duplicates(tenant_id,target,candidate_id) values(t,x,candidate);end if;
 perform private.partnership_event(t,a,null,'dedup_review',null,null,'Similar name requires explicit resolution; nothing merged.');return null;
 end if;end if;
 if aid is null then insert into public.accounts(tenant_id,name,domain,domain_verified_by,created_by) values(t,x->>'name',x->>'domain',a,a) returning id into aid;end if;
 insert into public.source_records(tenant_id,account_id,url,title,status,created_by) values(t,aid,x->>'source_url',x->>'source_title','user_attested',a) on conflict(tenant_id,account_id,url) do nothing;
 if coalesce(x->>'contact_email','')<>'' then insert into public.contacts(tenant_id,account_id,name,email,source_url,created_by) values(t,aid,coalesce(x->>'contact_name',''),x->>'contact_email',x->>'source_url',a) on conflict(tenant_id,account_id,email) do nothing;end if;
 insert into public.opportunities(tenant_id,account_id,owner_id) values(t,aid,a) on conflict(tenant_id,account_id) do nothing;
 select id into oid from public.opportunities where tenant_id=t and account_id=aid;
 perform private.partnership_event(t,a,oid,'intake',null,null,'Target intake or exact-domain duplicate linked; source preserved.');return oid;
end $$;

create function public.partnership_commit(p_actor uuid,p_tenant uuid,p_command jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
 if o.stage<>'BRIEF_DRAFT' or o.run_id is not null or rr.actor_id<>p_actor or rr.status<>'waiting_for_approval' or rr.input_snapshot->>'opportunity_id'<>oid::text then raise exception 'Invalid linked run' using errcode='22023';end if;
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
revoke all on function public.partnership_commit(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.partnership_commit(uuid,uuid,jsonb) to service_role;

-- Bind the shared authority gateway to the latest canonical draft even if someone
-- uses the generic approval UI. New content requires a new brief first.
create function private.partnership_action_guard() returns trigger language plpgsql security definer set search_path='' as $$declare o public.opportunities;b public.partnership_briefs;begin
 select * into o from public.opportunities where tenant_id=new.tenant_id and run_id=new.run_id;
 if o.id is null then return new;end if;
 select * into b from public.partnership_briefs where tenant_id=new.tenant_id and id=o.latest_brief_id;
 if new.payload->>'category'<>'email_outbound' or new.payload->>'body' is distinct from b.body or new.payload->>'destination' is distinct from b.destination then raise exception 'Canonical draft mismatch' using errcode='22023';end if;
 return new;
end $$;
create trigger partnership_action_guard before insert on public.governed_actions for each row execute function private.partnership_action_guard();
create function private.partnership_action_state() returns trigger language plpgsql security definer set search_path='' as $$declare o public.opportunities;actor uuid;begin
 if new.status=old.status then return new;end if;
 select * into o from public.opportunities where tenant_id=new.tenant_id and run_id=new.run_id for update;
 if o.id is null then return new;end if;actor:=coalesce(auth.uid(),new.requested_by);
 if new.status='submitted' then perform private.partnership_stage(new.tenant_id,actor,o.id,'APPROVAL_PENDING','Exact payload submitted to policy review.');
 elsif new.status='approved' then perform private.partnership_stage(new.tenant_id,actor,o.id,'APPROVED_FOR_OUTREACH','Approved for simulation only; no message sent.');
 elsif new.status='executed_simulated' then
 perform private.partnership_stage(new.tenant_id,actor,o.id,'CONTACTED_SIMULATED','Gateway recorded simulated completion; no contact occurred.');
 perform private.partnership_stage(new.tenant_id,actor,o.id,'FOLLOW_UP_DUE','Human follow-up rehearsal required after simulated contact.');
 elsif new.status in ('needs_changes','rejected','expired','cancelled','execution_failed') and o.stage in ('APPROVAL_PENDING','APPROVED_FOR_OUTREACH') then perform private.partnership_stage(new.tenant_id,actor,o.id,'BRIEF_DRAFT','Authority withdrawn: '||new.status);end if;return new;
end $$;
create trigger partnership_action_state after update on public.governed_actions for each row execute function private.partnership_action_state();
revoke all on function private.partnership_event(uuid,uuid,uuid,text,text,text,text),private.partnership_stage(uuid,uuid,uuid,text,text),private.partnership_intake(uuid,uuid,jsonb,boolean),private.partnership_action_guard(),private.partnership_action_state() from public,anon,authenticated;

create function public.partnership_state(p_tenant uuid) returns jsonb language plpgsql security definer set search_path='' as $$declare r text;result jsonb;begin
 r:=private.current_role(p_tenant);
 if r is null then raise exception 'Membership denied' using errcode='42501';end if;
 if (select count(*) from public.opportunities where tenant_id=p_tenant)>1000 then raise exception 'Prototype listing limit' using errcode='54000';end if;
 select jsonb_build_object(
 'tenantId',p_tenant,'role',r,
 'accounts',coalesce((select jsonb_agg(a order by a.created_at desc) from public.accounts a where tenant_id=p_tenant),'[]'::jsonb),
 'opportunities',coalesce((select jsonb_agg(a order by a.created_at desc) from public.opportunities a where tenant_id=p_tenant),'[]'::jsonb),
 'sources',coalesce((select jsonb_agg(a) from public.source_records a where tenant_id=p_tenant),'[]'::jsonb),
 'claims',coalesce((select jsonb_agg(a) from public.partnership_claims a where tenant_id=p_tenant),'[]'::jsonb),
 'briefs',coalesce((select jsonb_agg(a order by version desc) from public.partnership_briefs a where tenant_id=p_tenant),'[]'::jsonb),
 'tasks',coalesce((select jsonb_agg(a order by due_at) from public.partnership_tasks a where tenant_id=p_tenant),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(a order by created_at desc) from (select * from public.partnership_events where tenant_id=p_tenant order by created_at desc limit 500) a),'[]'::jsonb),
 'duplicates',coalesce((select jsonb_agg(a) from public.partnership_duplicates a where tenant_id=p_tenant and status='pending'),'[]'::jsonb),
 'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',user_id,'role',role)) from public.memberships where tenant_id=p_tenant and status='active'),'[]'::jsonb),
 'workflows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'version',version,'name',content->>'name')) from public.workflow_definitions where tenant_id=p_tenant and status='published_for_simulation' and content->>'name'='Partnership outbound approval V1'),'[]'::jsonb),
 'metrics',jsonb_build_object('as_of',now(),'opportunities',(select count(*) from public.opportunities where tenant_id=p_tenant),'qualified',(select count(distinct opportunity_id) from public.partnership_events where tenant_id=p_tenant and to_stage='QUALIFIED'),'open_tasks',(select count(*) from public.partnership_tasks where tenant_id=p_tenant and status='open'),'overdue',(select count(*) from public.partnership_tasks where tenant_id=p_tenant and status='open' and due_at<now()),'completed_followups',(select count(*) from public.partnership_tasks where tenant_id=p_tenant and kind='FOLLOW_UP_DUE' and status='completed'),'exceptions',(select count(*) from public.partnership_duplicates where tenant_id=p_tenant and status='pending')+(select count(*) from public.opportunities where tenant_id=p_tenant and stage='RESEARCH_FAILED'),'stage_changes',(select count(*) from public.partnership_events where tenant_id=p_tenant and operation='stage'),'approval_average_seconds',(select avg(extract(epoch from (g.created_at-a.created_at))) from public.governance_events g join public.governed_actions a on a.id=g.action_id join public.opportunities o on o.run_id=a.run_id and o.tenant_id=a.tenant_id where g.tenant_id=p_tenant and g.operation='approve' and g.reason='COMMITTED_SIMULATION_STATE'),'approval_count',(select count(*) from public.governance_events g join public.governed_actions a on a.id=g.action_id join public.opportunities o on o.run_id=a.run_id and o.tenant_id=a.tenant_id where g.tenant_id=p_tenant and g.operation='approve' and g.reason='COMMITTED_SIMULATION_STATE'))
 ) into result;return result;
end $$;
revoke all on function public.partnership_state(uuid) from public,anon;
grant execute on function public.partnership_state(uuid) to authenticated;
