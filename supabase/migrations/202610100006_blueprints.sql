-- P06: proposals only. No execution authority or connector credentials exist here.
create function private.blueprint_snapshot(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('business_id',s.tenant_id,'source_session_id',s.id,'schema_version',s.schema_version,
 'session_version',s.version,'review_note',s.review_note,'missing_required',s.missing_required,'contradictions',s.contradictions,
 'answers',coalesce((select jsonb_agg(jsonb_build_object('question_id',a.question_id,'value',a.value,'revision',a.revision,
 'is_unknown',a.is_unknown,'needs_revalidation',a.needs_revalidation,'answered_by',a.answered_by,'updated_at',a.updated_at) order by a.question_id)
 from public.discovery_answers a where a.session_id=s.id),'[]'::jsonb)) from public.discovery_sessions s where s.id=p_session
$$;
revoke all on function private.blueprint_snapshot(uuid) from public,anon,authenticated;

create table public.blueprint_runs (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),source_session_id uuid not null,
 actor_id uuid not null references public.profiles(id),request_id uuid not null,snapshot jsonb not null,input_snapshot_hash text not null,
 status text not null default 'pending' check(status in ('pending','succeeded','failed')),error_code text check(error_code in ('INVALID_OUTPUT','PROVIDER_ERROR','BUDGET_LIMIT')),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,request_id),unique(tenant_id,id),foreign key(tenant_id,source_session_id) references public.discovery_sessions(tenant_id,id)
);
create index blueprint_runs_actor_time on public.blueprint_runs(actor_id,created_at);
create index blueprint_runs_tenant_time on public.blueprint_runs(tenant_id,created_at);
create index blueprint_runs_session on public.blueprint_runs(source_session_id);
create table public.business_blueprints (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),source_session_id uuid not null,
 schema_version text not null default 'blueprint.v1' check(schema_version='blueprint.v1'),input_snapshot_hash text not null check(input_snapshot_hash ~ '^[a-f0-9]{64}$'),snapshot jsonb not null,
 blueprint_version integer not null check(blueprint_version>0),generated_at timestamptz not null default clock_timestamp(),
 model text not null check(length(model) between 1 and 100),prompt_version text not null check(prompt_version='blueprint-agent.v1'),
 status text not null default 'draft' check(status in ('draft','needs_changes','approved_for_design','superseded')),
 change_notes text not null check(length(change_notes) between 5 and 1000),content jsonb not null,
 revision integer not null default 1,edited_categories text[] not null default '{}',run_id uuid not null unique,
 approved_by uuid references public.profiles(id),approved_at timestamptz,
 created_by uuid not null references public.profiles(id),updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,blueprint_version),unique(tenant_id,id),foreign key(tenant_id,source_session_id) references public.discovery_sessions(tenant_id,id),
 foreign key(tenant_id,run_id) references public.blueprint_runs(tenant_id,id)
);
create index blueprints_session on public.business_blueprints(source_session_id);
create index blueprints_creator on public.business_blueprints(created_by);
create index blueprints_updater on public.business_blueprints(updated_by);
create index blueprints_approver on public.business_blueprints(approved_by);
create table public.blueprint_reviews (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),blueprint_id uuid not null,
 category_id text not null,decision text not null check(decision in ('accept','modify','reject')),note text not null check(length(note) between 5 and 1000),
 reviewed_by uuid not null references public.profiles(id),revision integer not null,
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 foreign key(tenant_id,blueprint_id) references public.business_blueprints(tenant_id,id),unique(blueprint_id,revision)
);
create index blueprint_reviews_tenant on public.blueprint_reviews(tenant_id);
create index blueprint_reviews_reviewer on public.blueprint_reviews(reviewed_by);
do $$ declare t text; begin
 foreach t in array array['blueprint_runs','business_blueprints','blueprint_reviews'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy member_read on public.%I for select to authenticated using(private.current_role(tenant_id) is not null)',t);
 end loop;
end $$;
create trigger blueprint_review_history before update or delete on public.blueprint_reviews for each row execute function private.reject_audit_mutation();
create trigger blueprint_review_truncate before truncate on public.blueprint_reviews for each statement execute function private.reject_audit_mutation();
create function private.protect_blueprint() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' or old.status in ('approved_for_design','superseded') then raise exception 'History is read only' using errcode='42501'; end if;
 return new;
end $$;
create trigger blueprint_history before update or delete on public.business_blueprints for each row execute function private.protect_blueprint();
create trigger blueprint_truncate before truncate on public.business_blueprints for each statement execute function private.reject_audit_mutation();

create function private.blueprint_audit(p_tenant uuid,p_id uuid,p_request uuid,p_summary text) returns void
language sql security definer set search_path='' as $$
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,run_id,after_summary,outcome)
 values(p_tenant,auth.uid(),'user','business_blueprints',p_id,'update',p_request,p_request,p_summary,'succeeded')
$$;
revoke all on function private.blueprint_audit(uuid,uuid,uuid,text) from public,anon,authenticated;
alter table public.audit_events drop constraint audit_events_entity_type_check;
alter table public.audit_events add constraint audit_events_entity_type_check check(entity_type in ('profiles','tenants','memberships','discovery_sessions','discovery_answers','business_blueprints'));

create function private.validate_blueprint(p jsonb,snapshot jsonb) returns void
language plpgsql set search_path='' as $$
declare c jsonb;i jsonb;q text; ids text[]:=array['identity','commercial','entities','workflows','roles','agents','connectors','evidence','approvals','recovery','measurement','risks'];
begin
 if p is null or p->>'schema_version' is distinct from 'blueprint.v1' or p->>'external_execution' is distinct from 'disabled' or octet_length(p::text)>60000
 or jsonb_typeof(p->'categories') is distinct from 'array' or jsonb_array_length(p->'categories')<>12
 or jsonb_typeof(p->'unresolved_inputs') is distinct from 'array' then raise exception 'Invalid proposal' using errcode='22023'; end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p->'categories') x)<>12 then raise exception 'Categories required' using errcode='22023'; end if;
 for c in select * from jsonb_array_elements(p->'categories') loop
 if not coalesce(c->>'id'=any(ids),false) or length(coalesce(c->>'summary','')) not between 1 and 1600
 or jsonb_typeof(c->'items') is distinct from 'array' or jsonb_array_length(c->'items') not between 1 and 8 then raise exception 'Invalid category' using errcode='22023'; end if;
 for i in select * from jsonb_array_elements(c->'items') loop
 if i->>'basis' is null or i->>'basis' not in ('proposed','assumption') or length(coalesce(i->>'detail','')) not between 1 and 1200
 or length(coalesce(i->>'label','')) not between 1 and 100 or jsonb_typeof(i->'evidence') is distinct from 'array'
 or (i->>'capability' is not null and i->>'capability' not in ('summarize','classify','draft','check_evidence'))
 or (i->>'availability' is not null and i->>'availability' not in ('missing','manual_only')) then raise exception 'Invalid item' using errcode='22023'; end if;
 if c->>'id' in ('agents','workflows') and jsonb_array_length(i->'evidence')=0 then raise exception 'Evidence required' using errcode='22023'; end if;
 if c->>'id'='agents' and (i->>'capability' is null or length(coalesce(i->>'proof',''))=0) then raise exception 'Agent boundary required' using errcode='22023'; end if;
 if c->>'id'='workflows' and (length(coalesce(i->>'trigger',''))=0 or length(coalesce(i->>'proof',''))=0) then raise exception 'Workflow boundary required' using errcode='22023'; end if;
 if c->>'id'='connectors' and i->>'availability' is null then raise exception 'Connector state required' using errcode='22023'; end if;
 if c->>'id'='measurement' and length(coalesce(i->>'formula',''))=0 then raise exception 'Formula required' using errcode='22023'; end if;
 for q in select jsonb_array_elements_text(i->'evidence') loop
 if not exists(select 1 from jsonb_array_elements(snapshot->'answers') a where a->>'question_id'=q and a->>'is_unknown'='false' and a->>'needs_revalidation'='false') then raise exception 'Unsupported evidence' using errcode='22023'; end if;
 end loop;
 end loop;
 end loop;
 if not (p->'unresolved_inputs' @> snapshot->'missing_required') or not (p->'unresolved_inputs' @> snapshot->'contradictions') then raise exception 'Gaps cannot disappear' using errcode='22023'; end if;
end $$;
revoke all on function private.validate_blueprint(jsonb,jsonb) from public,anon,authenticated;

create function public.begin_blueprint(p_tenant uuid,p_session uuid,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.discovery_sessions;r public.blueprint_runs;snap jsonb;
begin
 perform private.require_discovery_writer(p_tenant);
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,16));
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,17));
 select * into s from public.discovery_sessions where id=p_session and tenant_id=p_tenant for update;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if s.status not in ('review','completed') then raise exception 'Review interview first' using errcode='22023'; end if;
 if not exists(select 1 from public.discovery_answers where session_id=s.id and question_id='identity.business_type' and not is_unknown and not needs_revalidation) then raise exception 'Business foundation required' using errcode='22023'; end if;
 select * into r from public.blueprint_runs where tenant_id=p_tenant and request_id=p_request;
 if found then
 if r.actor_id<>auth.uid() or r.source_session_id<>p_session then raise exception 'Conflict' using errcode='40001'; end if;
 return jsonb_build_object('claimed',false,'run',to_jsonb(r)); end if;
 if (select count(*) from public.blueprint_runs where (tenant_id=p_tenant or actor_id=auth.uid()) and created_at>clock_timestamp()-interval '1 hour')>=3
 or (select count(*) from public.blueprint_runs where tenant_id=p_tenant and created_at>clock_timestamp()-interval '1 day')>=10 then raise exception 'Generation budget' using errcode='54000'; end if;
 snap:=private.blueprint_snapshot(s.id);
 insert into public.blueprint_runs(tenant_id,source_session_id,actor_id,request_id,snapshot,input_snapshot_hash)
 values(p_tenant,s.id,auth.uid(),p_request,snap,encode(sha256(convert_to(snap::text,'UTF8')),'hex')) returning * into r;
 perform private.blueprint_audit(p_tenant,r.id,p_request,'generation reserved; execution disabled');
 return jsonb_build_object('claimed',true,'run',to_jsonb(r));
end $$;

create function public.finish_blueprint(p_tenant uuid,p_run uuid,p_content jsonb,p_model text,p_notes text,p_error text) returns uuid
language plpgsql security definer set search_path='' as $$
declare r public.blueprint_runs;s public.discovery_sessions;n integer;bid uuid;old_edits text[];
begin
 perform private.require_discovery_writer(p_tenant);
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,17));
 select * into r from public.blueprint_runs where id=p_run and tenant_id=p_tenant and actor_id=auth.uid() for update;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if r.status<>'pending' then raise exception 'Already finished' using errcode='40001'; end if;
 if p_error is not null then
 update public.blueprint_runs set status='failed',error_code=p_error,updated_at=clock_timestamp() where id=r.id;
 perform private.blueprint_audit(p_tenant,r.id,r.request_id,'generation failed: '||p_error);return null;end if;
 select * into s from public.discovery_sessions where id=r.source_session_id for update;
 if s.status not in ('review','completed') or r.input_snapshot_hash<>encode(sha256(convert_to(private.blueprint_snapshot(s.id)::text,'UTF8')),'hex') then raise exception 'Source changed' using errcode='40001'; end if;
 perform private.validate_blueprint(p_content,r.snapshot);
 select coalesce(max(blueprint_version),0)+1 into n from public.business_blueprints where tenant_id=p_tenant;
 select edited_categories into old_edits from public.business_blueprints where tenant_id=p_tenant order by blueprint_version desc limit 1;
 insert into public.business_blueprints(tenant_id,source_session_id,input_snapshot_hash,snapshot,blueprint_version,model,prompt_version,change_notes,content,created_by,updated_by,run_id,status)
 values(p_tenant,s.id,r.input_snapshot_hash,r.snapshot,n,p_model,'blueprint-agent.v1',p_notes,p_content,auth.uid(),auth.uid(),r.id,case when cardinality(old_edits)>0 then 'needs_changes' else 'draft' end) returning id into bid;
 -- Explicit merge conflicts: keep old edits in their version, require a decision for every category again.
 update public.blueprint_runs set status='succeeded',updated_at=clock_timestamp() where id=r.id;
 perform private.blueprint_audit(p_tenant,bid,r.request_id,'blueprint v'||n||' created; source='||r.input_snapshot_hash||'; prior edits require comparison');return bid;
end $$;

create function public.review_blueprint(p_tenant uuid,p_blueprint uuid,p_revision integer,p_category text,p_decision text,p_note text,p_category_content jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare b public.business_blueprints;v_content jsonb;
begin
 perform private.require_discovery_writer(p_tenant);
 -- Owner alone reviews/approves in P06. Admin is NOT implicit approval authority.
 if private.current_role(p_tenant)<>'owner' then raise exception 'Owner required' using errcode='42501'; end if;
 select * into b from public.business_blueprints where id=p_blueprint and tenant_id=p_tenant for update;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 if b.revision is distinct from p_revision or b.status not in ('draft','needs_changes') then raise exception 'Conflict' using errcode='40001';end if;
 if p_decision is null or p_decision not in ('accept','modify','reject') or p_note is null or length(btrim(p_note)) not between 5 and 1000
 or not exists(select 1 from jsonb_array_elements(b.content->'categories') c where c->>'id'=p_category) then raise exception 'Invalid review' using errcode='22023';end if;
 v_content:=b.content;
 if p_decision='modify' then
 if p_category_content->>'id' is distinct from p_category then raise exception 'Wrong category' using errcode='22023';end if;
 v_content:=jsonb_set(v_content,'{categories}',(select jsonb_agg(case when c->>'id'=p_category then p_category_content else c end order by ord) from jsonb_array_elements(v_content->'categories') with ordinality as x(c,ord)));
 perform private.validate_blueprint(v_content,b.snapshot);
 elsif p_category_content is not null then raise exception 'Unexpected edit' using errcode='22023';end if;
 update public.business_blueprints set content=v_content,status=case when p_decision='reject' then 'needs_changes' else status end,revision=revision+1,
 edited_categories=case when p_decision='modify' and not p_category=any(edited_categories) then array_append(edited_categories,p_category) else edited_categories end,
 updated_by=auth.uid(),updated_at=clock_timestamp() where id=b.id;
 insert into public.blueprint_reviews(tenant_id,blueprint_id,category_id,decision,note,reviewed_by,revision)
 values(p_tenant,b.id,p_category,p_decision,p_note,auth.uid(),b.revision+1);
 perform private.blueprint_audit(p_tenant,b.id,gen_random_uuid(),'category='||p_category||'; decision='||p_decision||'; revision='||(b.revision+1));
end $$;

create function public.approve_blueprint(p_tenant uuid,p_blueprint uuid,p_revision integer,p_acknowledge boolean) returns void
language plpgsql security definer set search_path='' as $$
declare b public.business_blueprints;s public.discovery_sessions;
begin
 perform private.require_discovery_writer(p_tenant);
 if private.current_role(p_tenant)<>'owner' then raise exception 'Owner required' using errcode='42501';end if;
 select * into b from public.business_blueprints where id=p_blueprint and tenant_id=p_tenant for update;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 if b.revision is distinct from p_revision or b.status not in ('draft','needs_changes') then raise exception 'Conflict' using errcode='40001';end if;
 select * into s from public.discovery_sessions where id=b.source_session_id for update;
 if s.status not in ('review','completed') or b.input_snapshot_hash<>encode(sha256(convert_to(private.blueprint_snapshot(s.id)::text,'UTF8')),'hex') then raise exception 'Stale source' using errcode='40001';end if;
 if p_acknowledge is distinct from true or (select count(*) from (select distinct on(category_id) decision from public.blueprint_reviews where blueprint_id=b.id order by category_id,revision desc) r where decision in ('accept','modify'))<>12 then raise exception 'Review all categories' using errcode='22023';end if;
 perform private.validate_blueprint(b.content,b.snapshot);
 update public.business_blueprints set status='approved_for_design',approved_by=auth.uid(),approved_at=clock_timestamp(),revision=revision+1,updated_by=auth.uid(),updated_at=clock_timestamp() where id=b.id;
 perform private.blueprint_audit(p_tenant,b.id,gen_random_uuid(),'approved for design; version='||b.blueprint_version||'; unresolved='||jsonb_array_length(b.content->'unresolved_inputs')||'; external execution disabled');
end $$;
revoke all on function public.begin_blueprint(uuid,uuid,uuid),public.finish_blueprint(uuid,uuid,jsonb,text,text,text),public.review_blueprint(uuid,uuid,integer,text,text,text,jsonb),public.approve_blueprint(uuid,uuid,integer,boolean) from public,anon;
grant execute on function public.begin_blueprint(uuid,uuid,uuid),public.finish_blueprint(uuid,uuid,jsonb,text,text,text),public.review_blueprint(uuid,uuid,integer,text,text,text,jsonb),public.approve_blueprint(uuid,uuid,integer,boolean) to authenticated;
comment on table public.business_blueprints is 'Untrusted design proposals, never authority. Approved rows and review events are append-only for application identities; database owners can change functions/triggers. Supersession and staleness are derived without mutating approved history.';
