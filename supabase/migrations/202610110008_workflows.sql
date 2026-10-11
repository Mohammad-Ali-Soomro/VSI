-- P07: versioned designs only; publication never grants external authority.
create extension if not exists pg_jsonschema with schema extensions;
create table public.sop_sources (
 id uuid primary key, tenant_id uuid not null references public.tenants(id), filename text not null check(length(filename) between 1 and 120),
 media_type text not null check(media_type in ('text/plain','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
 source_text text not null check(length(source_text) between 20 and 50000),sha256 text not null check(sha256~'^[a-f0-9]{64}$'),
 object_path text unique, expires_at timestamptz not null,
 deletion_status text not null check(deletion_status in ('retained','pending','deleted','failed','not_stored')),
 delete_attempts integer not null default 0,next_attempt_at timestamptz,last_error_code text,
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),unique(tenant_id,id)
);
create index sop_sources_tenant_time on public.sop_sources(tenant_id,created_at);
create index sop_sources_creator on public.sop_sources(created_by);
create index sop_sources_expiry on public.sop_sources(expires_at,next_attempt_at) where deletion_status in ('retained','pending','failed');
create table public.workflow_definitions (
 id uuid primary key, tenant_id uuid not null references public.tenants(id), business_id uuid not null references public.tenants(id), workflow_key uuid not null,
 version integer not null check(version>0),revision integer not null default 1,content jsonb not null,content_hash text not null,
 blueprint_id uuid,proposal_id text,sop_source_id uuid, status text not null default 'draft' check(status in ('draft','published_for_simulation')),
 change_notes text not null check(length(change_notes) between 5 and 1000),published_at timestamptz,
 created_by uuid not null references public.profiles(id),updated_by uuid not null references public.profiles(id),created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 check(business_id=tenant_id),check((blueprint_id is not null and proposal_id is not null and sop_source_id is null) or (blueprint_id is null and proposal_id is null and sop_source_id is not null)),
 unique(tenant_id,id),unique(tenant_id,workflow_key,version),foreign key(tenant_id,blueprint_id) references public.business_blueprints(tenant_id,id),foreign key(tenant_id,sop_source_id) references public.sop_sources(tenant_id,id)
);
create index workflows_blueprint on public.workflow_definitions(blueprint_id);
create index workflows_source on public.workflow_definitions(sop_source_id);
create index workflows_creator on public.workflow_definitions(created_by);
create index workflows_updater on public.workflow_definitions(updated_by);
create table public.workflow_reviews (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),workflow_id uuid not null,node_id text not null,revision integer not null,
 note text not null check(length(note) between 5 and 1000),reviewed_by uuid not null references public.profiles(id),created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 foreign key(tenant_id,workflow_id) references public.workflow_definitions(tenant_id,id),unique(workflow_id,revision,node_id,reviewed_by)
);
create index workflow_reviews_tenant on public.workflow_reviews(tenant_id);
create index workflow_reviews_reviewer on public.workflow_reviews(reviewed_by);
do $$ declare t text; begin foreach t in array array['workflow_definitions','workflow_reviews','sop_sources'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy member_read on public.%I for select to authenticated using(private.current_role(tenant_id) is not null)',t);
 end loop;end $$;
create trigger workflow_review_history before update or delete on public.workflow_reviews for each row execute function private.reject_audit_mutation();
create trigger workflow_review_truncate before truncate on public.workflow_reviews for each statement execute function private.reject_audit_mutation();
create function private.protect_workflow() returns trigger language plpgsql set search_path='' as $$ begin
 if tg_op='DELETE' or old.status='published_for_simulation' then raise exception 'Published history is read only' using errcode='42501';end if;return new;end $$;
create trigger workflow_history before update or delete on public.workflow_definitions for each row execute function private.protect_workflow();
create trigger workflow_truncate before truncate on public.workflow_definitions for each statement execute function private.reject_audit_mutation();
alter table public.audit_events drop constraint audit_events_entity_type_check;
alter table public.audit_events add constraint audit_events_entity_type_check check(entity_type in ('profiles','tenants','memberships','discovery_sessions','discovery_answers','business_blueprints','workflow_definitions','sop_sources'));
create function private.workflow_audit(t uuid,i uuid,e text,s text) returns void language sql security definer set search_path='' as $$
 insert into public.audit_events(tenant_id,actor_id,actor_kind,entity_type,entity_id,action,request_id,after_summary,outcome)
 values(t,auth.uid(),case when auth.uid() is null then 'database' else 'user' end,e,i,'update',gen_random_uuid(),s,'succeeded')
$$;
revoke all on function private.workflow_audit(uuid,uuid,text,text) from public,anon,authenticated;

-- The JSON schema function is generated from the checked-in strict Zod contract below.
create function private.workflow_schema() returns json language sql immutable set search_path='' as $fn$ select $schema${"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"schema_version":{"type":"string","const":"workflow.v1"},"name":{"type":"string","minLength":2,"maxLength":120},"business_outcome":{"type":"string","minLength":5,"maxLength":1000},"trigger":{"type":"string","minLength":3,"maxLength":400},"owner":{"type":"string","maxLength":120},"stage":{"type":"string","maxLength":80},"nodes":{"minItems":3,"maxItems":100,"type":"array","items":{"type":"object","properties":{"id":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"kind":{"type":"string","enum":["start","intake","draft","research","decision","human_task","approval","simulated_connector","wait","success","failure"]},"label":{"type":"string","minLength":1,"maxLength":100},"description":{"type":"string","maxLength":1600},"actor":{"type":"string","enum":["agent","human","system"]},"capability":{"type":"string","enum":["none","summarize","classify","draft","check_evidence","simulate_connector"]},"policy_category":{"type":"string","enum":["internal_analysis","human_review","simulation_only"]},"input_schema":{"maxItems":20,"type":"array","items":{"type":"object","properties":{"name":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"type":{"type":"string","enum":["string","number","boolean"]},"required":{"type":"boolean"}},"required":["name","type","required"],"additionalProperties":false}},"output_schema":{"maxItems":20,"type":"array","items":{"type":"object","properties":{"name":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"type":{"type":"string","enum":["string","number","boolean"]},"required":{"type":"boolean"}},"required":["name","type","required"],"additionalProperties":false}},"timeout_seconds":{"type":"integer","minimum":1,"maximum":86400},"idempotency":{"type":"string","enum":["workflow_run_step","business_record_step"]},"required_evidence":{"maxItems":10,"type":"array","items":{"type":"string","minLength":1,"maxLength":300}},"escalation":{"type":"string","maxLength":300},"owner":{"type":"string","maxLength":120},"stage":{"type":"string","maxLength":80},"evidence":{"maxItems":20,"type":"array","items":{"type":"string","minLength":1,"maxLength":100}},"position":{"type":"object","properties":{"x":{"type":"number","minimum":-10000,"maximum":10000},"y":{"type":"number","minimum":-10000,"maximum":10000}},"required":["x","y"],"additionalProperties":false}},"required":["id","kind","label","description","actor","capability","policy_category","input_schema","output_schema","timeout_seconds","idempotency","required_evidence","escalation","owner","stage","evidence","position"],"additionalProperties":false}},"edges":{"minItems":2,"maxItems":250,"type":"array","items":{"type":"object","properties":{"id":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"source":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"target":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"outcome":{"type":"string","enum":["success","failure"]},"condition":{"anyOf":[{"type":"object","properties":{"field":{"type":"string","pattern":"^[a-z][a-z0-9_-]{0,49}$"},"op":{"type":"string","enum":["equals","not_equals"]},"value":{"anyOf":[{"type":"string","maxLength":200},{"type":"number"},{"type":"boolean"}]}},"required":["field","op","value"],"additionalProperties":false},{"type":"null"}]}},"required":["id","source","target","outcome","condition"],"additionalProperties":false}},"unknowns":{"maxItems":100,"type":"array","items":{"type":"string","minLength":1,"maxLength":400}},"external_execution":{"type":"string","const":"disabled"}},"required":["schema_version","name","business_outcome","trigger","owner","stage","nodes","edges","unknowns","external_execution"],"additionalProperties":false}$schema$::json $fn$;
revoke all on function private.workflow_schema() from public,anon,authenticated;

create function private.validate_workflow(g jsonb,publish boolean default false) returns void language plpgsql set search_path='' as $$
declare n jsonb; e jsonb; ok jsonb; bad jsonb; ids text[]; seen text[]; cursor_id text; queue text[]; counts jsonb:='{}'; deg integer; processed integer:=0;
begin
 if g is null or octet_length(g::text)>300000 or not extensions.jsonb_matches_schema(private.workflow_schema(),g) then raise exception 'Invalid workflow contract' using errcode='22023';end if;
 select array_agg(x->>'id') into ids from jsonb_array_elements(g->'nodes') x;
 if cardinality(ids)<>(select count(distinct x) from unnest(ids) x) or (select count(*) from jsonb_array_elements(g->'nodes') x where x->>'kind'='start')<>1
 or not exists(select 1 from jsonb_array_elements(g->'nodes') x where x->>'kind'='success') or not exists(select 1 from jsonb_array_elements(g->'nodes') x where x->>'kind'='failure') then raise exception 'Invalid step IDs or terminals' using errcode='22023';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(g->'edges') x)<>jsonb_array_length(g->'edges')
 or (select count(distinct (x-'id')) from jsonb_array_elements(g->'edges') x)<>jsonb_array_length(g->'edges') then raise exception 'Duplicate transitions' using errcode='22023';end if;
 for e in select * from jsonb_array_elements(g->'edges') loop
 if not (e->>'source'=any(ids)) or not(e->>'target'=any(ids)) or e->'condition'->>'field' in ('constructor','prototype','__proto__') then raise exception 'Invalid edge' using errcode='22023';end if;
 end loop;
 -- Kahn traversal rejects cycles, including disconnected cycles, in bounded O(V*E).
 queue:='{}';for cursor_id in select unnest(ids) loop
 select count(*) into deg from jsonb_array_elements(g->'edges') x where x->>'target'=cursor_id;
 counts:=counts||jsonb_build_object(cursor_id,deg);if deg=0 then queue:=array_append(queue,cursor_id);end if;end loop;
 while cardinality(queue)>0 loop cursor_id:=queue[1];queue:=queue[2:];processed:=processed+1;
 for e in select * from jsonb_array_elements(g->'edges') x where x->>'source'=cursor_id loop deg:=(counts->>(e->>'target'))::integer-1;counts:=counts||jsonb_build_object(e->>'target',deg);if deg=0 then queue:=array_append(queue,e->>'target');end if;end loop;
 end loop;
 if processed<>cardinality(ids) then raise exception 'Cycles are not allowed' using errcode='22023';end if;
 select array[x->>'id'] into queue from jsonb_array_elements(g->'nodes') x where x->>'kind'='start';seen:='{}';
 while cardinality(queue)>0 loop cursor_id:=queue[1];queue:=queue[2:];if cursor_id=any(seen) then continue;end if;seen:=array_append(seen,cursor_id);
 for e in select * from jsonb_array_elements(g->'edges') x where x->>'source'=cursor_id loop queue:=array_append(queue,e->>'target');end loop;end loop;
 if cardinality(seen)<>cardinality(ids) then raise exception 'Unreachable steps' using errcode='22023';end if;
 for n in select * from jsonb_array_elements(g->'nodes') loop
 select coalesce(jsonb_agg(x),'[]') into ok from jsonb_array_elements(g->'edges') x where x->>'source'=n->>'id' and x->>'outcome'='success';
 select coalesce(jsonb_agg(x),'[]') into bad from jsonb_array_elements(g->'edges') x where x->>'source'=n->>'id' and x->>'outcome'='failure';
 if n->>'kind' in ('success','failure') then if jsonb_array_length(ok)+jsonb_array_length(bad)>0 then raise exception 'Terminal has transitions' using errcode='22023';end if;
 else
 if n->>'kind'='decision' then
 if jsonb_array_length(ok)<>2 or ok->0->'condition'='null'::jsonb or ok->1->'condition'='null'::jsonb or ok->0->'condition'->>'field' is distinct from ok->1->'condition'->>'field' or ok->0->'condition'->'value' is distinct from ok->1->'condition'->'value' or ok->0->'condition'->>'op'=ok->1->'condition'->>'op'
 or not exists(select 1 from jsonb_array_elements(n->'input_schema') f where f->>'name'=ok->0->'condition'->>'field') then raise exception 'Complementary declared branches required' using errcode='22023';end if;
 elsif jsonb_array_length(ok)<>1 or ok->0->'condition'<>'null'::jsonb then raise exception 'Success transition required' using errcode='22023';end if;
 if n->>'kind'='start' then if jsonb_array_length(bad)>0 or exists(select 1 from jsonb_array_elements(g->'edges') x where x->>'target'=n->>'id') then raise exception 'Invalid start' using errcode='22023';end if;
 elsif jsonb_array_length(bad)<>1 or bad->0->'condition'<>'null'::jsonb then raise exception 'Failure transition required' using errcode='22023';end if;
 end if;
 if n->>'kind' in ('human_task','approval') and n->>'actor'<>'human' then raise exception 'Human required' using errcode='22023';end if;
 if (n->>'kind'='simulated_connector' and (n->>'capability'<>'simulate_connector' or n->>'policy_category'<>'simulation_only')) or (n->>'kind'<>'simulated_connector' and n->>'capability'='simulate_connector') then raise exception 'Simulation only' using errcode='22023';end if;
 if n->>'actor'<>'agent' and n->>'capability' in ('draft','classify','summarize','check_evidence') then raise exception 'Invalid capability actor' using errcode='22023';end if;
 if (select count(distinct f->>'name') from jsonb_array_elements(n->'input_schema') f)<>jsonb_array_length(n->'input_schema') or (select count(distinct f->>'name') from jsonb_array_elements(n->'output_schema') f)<>jsonb_array_length(n->'output_schema') then raise exception 'Duplicate schema fields' using errcode='22023';end if;
 if publish and (length(btrim(n->>'owner'))=0 or length(btrim(n->>'stage'))=0 or length(btrim(n->>'escalation'))=0 or jsonb_array_length(n->'required_evidence')=0) then raise exception 'Step ownership and evidence required' using errcode='22023';end if;
 end loop;
 if publish and length(btrim(g->>'owner'))=0 then raise exception 'Owner required' using errcode='22023';end if;
end $$;
revoke all on function private.validate_workflow(jsonb,boolean) from public,anon,authenticated;

create function private.workflow_source(t uuid,bid uuid,pid text,sid uuid,g jsonb) returns void language plpgsql security definer set search_path='' as $$
declare b public.business_blueprints;s public.sop_sources;e text;n jsonb;allowed jsonb;begin
 if bid is not null and sid is null then
 select * into b from public.business_blueprints where tenant_id=t and id=bid;
 if not found or b.status<>'approved_for_design' then raise exception 'Approved blueprint required' using errcode='22023';end if;
 if not exists(select 1 from public.discovery_sessions d where d.id=b.source_session_id and d.status in ('review','completed') and b.input_snapshot_hash=encode(sha256(convert_to(private.blueprint_snapshot(d.id)::text,'UTF8')),'hex')) then raise exception 'Stale blueprint' using errcode='40001';end if;
 select i->'evidence' into allowed from jsonb_array_elements(b.content->'categories') c cross join lateral jsonb_array_elements(c->'items') i where c->>'id'='workflows' and i->>'id'=pid;
 if allowed is null then raise exception 'Unknown workflow proposal' using errcode='22023';end if;
 elsif sid is not null and bid is null then
 select * into s from public.sop_sources where id=sid and tenant_id=t;if not found then raise exception 'Source unavailable' using errcode='42501';end if;
 else raise exception 'One source required' using errcode='22023';end if;
 for n in select * from jsonb_array_elements(g->'nodes') loop
 if jsonb_array_length(n->'evidence')=0 then raise exception 'Source citation required' using errcode='22023';end if;
 for e in select jsonb_array_elements_text(n->'evidence') loop
 if bid is not null then if not allowed ? e then raise exception 'Unsupported citation' using errcode='22023';end if;
 elsif e !~ '^L[1-9][0-9]{0,4}$' or substring(e from 2)::integer>cardinality(string_to_array(s.source_text,E'\n')) then raise exception 'Unsupported source line' using errcode='22023';end if;
 end loop;end loop;
end $$;
revoke all on function private.workflow_source(uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;

create function public.save_workflow(p_tenant uuid,p_id uuid,p_revision integer,p_content jsonb,p_blueprint uuid,p_proposal text,p_source uuid,p_notes text) returns uuid language plpgsql security definer set search_path='' as $$
declare w public.workflow_definitions;begin
 perform private.require_discovery_writer(p_tenant);
 if p_notes is null or length(btrim(p_notes)) not between 5 and 1000 then raise exception 'Change explanation required' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,7101));
 select * into w from public.workflow_definitions where id=p_id for update;
 if found then
 if w.tenant_id<>p_tenant then raise exception 'Not permitted' using errcode='42501';end if;
 if p_revision=0 and w.created_by=auth.uid() then return w.id;end if;
 if w.revision is distinct from p_revision or w.status<>'draft' then raise exception 'Reload current draft' using errcode='40001';end if;
 if w.blueprint_id is distinct from p_blueprint or w.proposal_id is distinct from p_proposal or w.sop_source_id is distinct from p_source then raise exception 'Source cannot be changed' using errcode='22023';end if;
 elsif p_revision<>0 then raise exception 'Not permitted' using errcode='42501';end if;
 perform private.validate_workflow(p_content,false);perform private.workflow_source(p_tenant,p_blueprint,p_proposal,p_source,p_content);
 if w.id is null then
 if (select count(*) from public.workflow_definitions where tenant_id=p_tenant)>=100 then raise exception 'Workspace design limit' using errcode='54000';end if;
 insert into public.workflow_definitions(id,tenant_id,business_id,workflow_key,version,content,content_hash,blueprint_id,proposal_id,sop_source_id,change_notes,created_by,updated_by)
 values(p_id,p_tenant,p_tenant,p_id,1,p_content,encode(sha256(convert_to(p_content::text,'UTF8')),'hex'),p_blueprint,p_proposal,p_source,p_notes,auth.uid(),auth.uid());
 else update public.workflow_definitions set content=p_content,content_hash=encode(sha256(convert_to(p_content::text,'UTF8')),'hex'),revision=revision+1,change_notes=p_notes,updated_by=auth.uid(),updated_at=clock_timestamp() where id=p_id;end if;
 perform private.workflow_audit(p_tenant,p_id,'workflow_definitions','draft saved; content hash='||encode(sha256(convert_to(p_content::text,'UTF8')),'hex'));return p_id;end $$;

create function public.review_workflow(p_tenant uuid,p_id uuid,p_revision integer,p_node text,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare w public.workflow_definitions;begin
 perform private.require_discovery_writer(p_tenant);if private.current_role(p_tenant) not in ('owner','operator') then raise exception 'Reviewer required' using errcode='42501';end if;
 select * into w from public.workflow_definitions where id=p_id and tenant_id=p_tenant for update;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 if w.revision is distinct from p_revision or w.status<>'draft' then raise exception 'Reload draft' using errcode='40001';end if;
 if p_note is null or length(btrim(p_note)) not between 5 and 1000 or not exists(select 1 from jsonb_array_elements(w.content->'nodes') n where n->>'id'=p_node) then raise exception 'Invalid review' using errcode='22023';end if;
 insert into public.workflow_reviews(tenant_id,workflow_id,revision,node_id,note,reviewed_by) values(p_tenant,p_id,p_revision,p_node,p_note,auth.uid()) on conflict do nothing;
 perform private.workflow_audit(p_tenant,p_id,'workflow_definitions','step reviewed; revision='||p_revision||'; node='||p_node);end $$;

create function public.publish_workflow(p_tenant uuid,p_id uuid,p_revision integer,p_acknowledge boolean) returns void language plpgsql security definer set search_path='' as $$
declare w public.workflow_definitions;begin
 perform private.require_discovery_writer(p_tenant);if private.current_role(p_tenant) not in ('owner','operator') then raise exception 'Publisher required' using errcode='42501';end if;
 select * into w from public.workflow_definitions where id=p_id and tenant_id=p_tenant for update;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 if w.revision is distinct from p_revision or w.status<>'draft' then raise exception 'Reload draft' using errcode='40001';end if;
 perform private.validate_workflow(w.content,true);perform private.workflow_source(p_tenant,w.blueprint_id,w.proposal_id,w.sop_source_id,w.content);
 if p_acknowledge is distinct from true or (select count(*) from public.workflow_reviews where workflow_id=p_id and revision=p_revision and reviewed_by=auth.uid())<>jsonb_array_length(w.content->'nodes') then raise exception 'Review every step and acknowledge unknowns' using errcode='22023';end if;
 update public.workflow_definitions set status='published_for_simulation',published_at=clock_timestamp(),updated_at=clock_timestamp(),updated_by=auth.uid() where id=p_id;
 perform private.workflow_audit(p_tenant,p_id,'workflow_definitions','published for simulation; unknowns acknowledged; external execution disabled; hash='||w.content_hash);end $$;

create function public.revise_workflow(p_tenant uuid,p_id uuid,p_request uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare w public.workflow_definitions;v integer;begin
 perform private.require_discovery_writer(p_tenant);perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,7101));
 select * into w from public.workflow_definitions where id=p_id and tenant_id=p_tenant;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 if exists(select 1 from public.workflow_definitions where id=p_request and tenant_id=p_tenant and workflow_key=w.workflow_key) then return p_request;end if;
 select max(version)+1 into v from public.workflow_definitions where workflow_key=w.workflow_key and tenant_id=p_tenant;
 if v>30 or (select count(*) from public.workflow_definitions where tenant_id=p_tenant)>=100 then raise exception 'Version limit' using errcode='54000';end if;
 insert into public.workflow_definitions(id,tenant_id,business_id,workflow_key,version,content,content_hash,blueprint_id,proposal_id,sop_source_id,change_notes,created_by,updated_by)
 values(p_request,p_tenant,p_tenant,w.workflow_key,v,w.content,w.content_hash,w.blueprint_id,w.proposal_id,w.sop_source_id,'New draft revision; review required',auth.uid(),auth.uid());
 perform private.workflow_audit(p_tenant,p_request,'workflow_definitions','new draft version='||v);return p_request;end $$;
revoke all on function public.save_workflow(uuid,uuid,integer,jsonb,uuid,text,uuid,text),public.review_workflow(uuid,uuid,integer,text,text),public.publish_workflow(uuid,uuid,integer,boolean),public.revise_workflow(uuid,uuid,uuid) from public,anon;
grant execute on function public.save_workflow(uuid,uuid,integer,jsonb,uuid,text,uuid,text),public.review_workflow(uuid,uuid,integer,text,text),public.publish_workflow(uuid,uuid,integer,boolean),public.revise_workflow(uuid,uuid,uuid) to authenticated;
