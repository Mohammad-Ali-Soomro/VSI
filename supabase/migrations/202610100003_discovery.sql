-- P04: additive discovery persistence. Raw input is data, never policy.
create table private.discovery_questions (
 schema_version text not null, question_id text not null, domain text not null,
 required boolean not null, kind text not null check(kind in ('text','choice','number')),
 choices text[] not null, branch text, dependencies text[] not null,
 min_length integer not null, max_length integer not null,
 primary key(schema_version,question_id)
);
revoke all on private.discovery_questions from public, anon, authenticated;
-- Immutable v1 registry mirrors the checked-in code taxonomy. Future versions append.
insert into private.discovery_questions values
('discovery.v1','identity.business_type','identity',true,'choice',array['agency','real_estate','professional_services','local_services','other']::text[],null,array[]::text[],1,1000),
('discovery.v1','identity.entity','identity',true,'text',array[]::text[],null,array[]::text[],12,1000),
('discovery.v1','identity.purpose','identity',true,'text',array[]::text[],null,array[]::text[],12,1000),
('discovery.v1','identity.agency_scope','identity',true,'text',array[]::text[],'agency',array['identity.business_type']::text[],12,1000),
('discovery.v1','identity.wholesale_model','identity',true,'text',array[]::text[],'real_estate',array['identity.business_type']::text[],12,1000),
('discovery.v1','markets.geography','markets',true,'text',array[]::text[],null,array['identity.business_type']::text[],12,1000),
('discovery.v1','markets.segments','markets',true,'text',array[]::text[],null,array['identity.business_type']::text[],12,1000),
('discovery.v1','markets.seasonality','markets',false,'text',array[]::text[],null,array['identity.business_type']::text[],12,1000),
('discovery.v1','customers.buyer','customers',true,'text',array[]::text[],null,array['markets.geography']::text[],12,1000),
('discovery.v1','customers.journey','customers',true,'text',array[]::text[],null,array['markets.geography']::text[],12,1000),
('discovery.v1','customers.exclusions','customers',true,'text',array[]::text[],null,array['markets.geography']::text[],12,1000),
('discovery.v1','customers.research','customers',false,'text',array[]::text[],null,array['markets.geography']::text[],12,1000),
('discovery.v1','offers.deliverable','offers',true,'text',array[]::text[],null,array['identity.business_type','customers.buyer']::text[],12,1000),
('discovery.v1','offers.pricing','offers',true,'text',array[]::text[],null,array['identity.business_type','customers.buyer']::text[],12,1000),
('discovery.v1','offers.collections','offers',true,'text',array[]::text[],null,array['identity.business_type','customers.buyer']::text[],12,1000),
('discovery.v1','offers.retainer','offers',true,'text',array[]::text[],'agency',array['identity.business_type','customers.buyer']::text[],12,1000),
('discovery.v1','offers.assignment','offers',true,'text',array[]::text[],'real_estate',array['identity.business_type','customers.buyer']::text[],12,1000),
('discovery.v1','acquisition.channels','acquisition',true,'text',array[]::text[],null,array['customers.buyer']::text[],12,1000),
('discovery.v1','acquisition.intake','acquisition',true,'text',array[]::text[],null,array['customers.buyer']::text[],12,1000),
('discovery.v1','acquisition.owner','acquisition',true,'text',array[]::text[],null,array['customers.buyer']::text[],12,1000),
('discovery.v1','acquisition.paid','acquisition',true,'text',array[]::text[],'agency',array['customers.buyer','identity.business_type']::text[],12,1000),
('discovery.v1','acquisition.seller','acquisition',true,'text',array[]::text[],'real_estate',array['customers.buyer','identity.business_type']::text[],12,1000),
('discovery.v1','sales.qualification','sales',true,'text',array[]::text[],null,array['acquisition.intake','offers.deliverable']::text[],12,1000),
('discovery.v1','sales.stages','sales',true,'text',array[]::text[],null,array['acquisition.intake','offers.deliverable']::text[],12,1000),
('discovery.v1','sales.commitments','sales',true,'text',array[]::text[],null,array['acquisition.intake','offers.deliverable']::text[],12,1000),
('discovery.v1','sales.valuation','sales',true,'text',array[]::text[],'real_estate',array['acquisition.intake','offers.deliverable','identity.business_type']::text[],12,1000),
('discovery.v1','onboarding.handoff','onboarding',true,'text',array[]::text[],null,array['sales.stages']::text[],12,1000),
('discovery.v1','onboarding.readiness','onboarding',true,'text',array[]::text[],null,array['sales.stages']::text[],12,1000),
('discovery.v1','onboarding.blocked','onboarding',true,'text',array[]::text[],null,array['sales.stages']::text[],12,1000),
('discovery.v1','fulfillment.steps','fulfillment',true,'text',array[]::text[],null,array['offers.deliverable','onboarding.handoff']::text[],12,1000),
('discovery.v1','fulfillment.quality','fulfillment',true,'text',array[]::text[],null,array['offers.deliverable','onboarding.handoff']::text[],12,1000),
('discovery.v1','fulfillment.sla_hours','fulfillment',true,'number',array[]::text[],null,array['offers.deliverable','onboarding.handoff']::text[],1,1000),
('discovery.v1','fulfillment.rework','fulfillment',true,'text',array[]::text[],null,array['offers.deliverable','onboarding.handoff']::text[],12,1000),
('discovery.v1','fulfillment.creative','fulfillment',true,'text',array[]::text[],'agency',array['offers.deliverable','onboarding.handoff','identity.business_type']::text[],12,1000),
('discovery.v1','fulfillment.closing','fulfillment',true,'text',array[]::text[],'real_estate',array['offers.deliverable','onboarding.handoff','identity.business_type']::text[],12,1000),
('discovery.v1','resources.vendors','resources',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','resources.procurement','resources',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','resources.people','resources',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','resources.substitute','resources',false,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','retention.follow_up','retention',true,'text',array[]::text[],null,array['fulfillment.quality']::text[],12,1000),
('discovery.v1','retention.disputes','retention',true,'text',array[]::text[],null,array['fulfillment.quality']::text[],12,1000),
('discovery.v1','retention.remedies','retention',true,'text',array[]::text[],null,array['fulfillment.quality']::text[],12,1000),
('discovery.v1','sops.routine','sops',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','sops.frequency','sops',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','sops.exceptions','sops',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','sops.example','sops',false,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','systems.inventory','systems',true,'text',array[]::text[],null,array['sops.routine']::text[],12,1000),
('discovery.v1','systems.access','systems',true,'text',array[]::text[],null,array['sops.routine']::text[],12,1000),
('discovery.v1','systems.reconciliation','systems',true,'text',array[]::text[],null,array['sops.routine']::text[],12,1000),
('discovery.v1','systems.manual','systems',false,'text',array[]::text[],null,array['sops.routine']::text[],12,1000),
('discovery.v1','compliance.data','compliance',true,'text',array[]::text[],null,array['markets.geography','systems.inventory']::text[],12,1000),
('discovery.v1','compliance.rules','compliance',true,'text',array[]::text[],null,array['markets.geography','systems.inventory']::text[],12,1000),
('discovery.v1','compliance.retention','compliance',true,'text',array[]::text[],null,array['markets.geography','systems.inventory']::text[],12,1000),
('discovery.v1','compliance.property','compliance',true,'text',array[]::text[],'real_estate',array['markets.geography','systems.inventory','identity.business_type']::text[],12,1000),
('discovery.v1','capacity.roles','capacity',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','capacity.response_hours','capacity',true,'number',array[]::text[],null,array['fulfillment.steps']::text[],1,1000),
('discovery.v1','capacity.limits','capacity',true,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','capacity.coverage','capacity',false,'text',array[]::text[],null,array['fulfillment.steps']::text[],12,1000),
('discovery.v1','authority.owner','authority',true,'text',array[]::text[],null,array['sales.commitments','compliance.rules']::text[],12,1000),
('discovery.v1','authority.matrix','authority',true,'text',array[]::text[],null,array['sales.commitments','compliance.rules']::text[],12,1000),
('discovery.v1','authority.external_sends','authority',true,'choice',array['forbidden','approval_required']::text[],null,array['sales.commitments','compliance.rules']::text[],1,1000),
('discovery.v1','authority.separation','authority',true,'text',array[]::text[],null,array['sales.commitments','compliance.rules']::text[],12,1000),
('discovery.v1','involvement.send','involvement',true,'choice',array['Observe','Assist','Governed Execution']::text[],null,array['authority.matrix','authority.external_sends']::text[],1,1000),
('discovery.v1','involvement.publish','involvement',true,'choice',array['Observe','Assist','Governed Execution']::text[],null,array['authority.matrix','authority.external_sends']::text[],1,1000),
('discovery.v1','involvement.spend','involvement',true,'choice',array['Observe','Assist','Governed Execution']::text[],null,array['authority.matrix','authority.external_sends']::text[],1,1000),
('discovery.v1','involvement.delete','involvement',true,'choice',array['Observe','Assist','Governed Execution']::text[],null,array['authority.matrix','authority.external_sends']::text[],1,1000),
('discovery.v1','recovery.stop','recovery',true,'text',array[]::text[],null,array['sops.exceptions','authority.owner']::text[],12,1000),
('discovery.v1','recovery.escalation','recovery',true,'text',array[]::text[],null,array['sops.exceptions','authority.owner']::text[],12,1000),
('discovery.v1','recovery.recovery','recovery',true,'text',array[]::text[],null,array['sops.exceptions','authority.owner']::text[],12,1000),
('discovery.v1','recovery.exercise','recovery',false,'text',array[]::text[],null,array['sops.exceptions','authority.owner']::text[],12,1000),
('discovery.v1','value.baseline','value',true,'text',array[]::text[],null,array['sops.frequency','capacity.limits']::text[],12,1000),
('discovery.v1','value.metric','value',true,'text',array[]::text[],null,array['sops.frequency','capacity.limits']::text[],12,1000),
('discovery.v1','value.target','value',true,'text',array[]::text[],null,array['sops.frequency','capacity.limits']::text[],12,1000),
('discovery.v1','value.confidence','value',false,'text',array[]::text[],null,array['sops.frequency','capacity.limits']::text[],12,1000),
('discovery.v1','unknowns.assumptions','unknowns',true,'text',array[]::text[],null,array['value.metric','recovery.recovery']::text[],12,1000),
('discovery.v1','unknowns.gaps','unknowns',true,'text',array[]::text[],null,array['value.metric','recovery.recovery']::text[],12,1000),
('discovery.v1','unknowns.review','unknowns',true,'text',array[]::text[],null,array['value.metric','recovery.recovery']::text[],12,1000);

create table public.discovery_sessions (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete restrict,
 schema_version text not null default 'discovery.v1' check(schema_version='discovery.v1'),
 status text not null default 'draft' check(status in ('draft','active','paused','review','completed')),
 owner_id uuid not null references public.profiles(id) on delete restrict,
 created_by uuid not null references public.profiles(id) on delete restrict,
 updated_by uuid not null references public.profiles(id) on delete restrict,
 version integer not null default 1 check(version>0),
 missing_required text[] not null default '{}', contradictions text[] not null default '{}',
 review_note text not null default '' check(length(review_note)<=1000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(tenant_id,id), unique(tenant_id,id,schema_version)
);
create index discovery_sessions_tenant_idx on public.discovery_sessions(tenant_id,created_at desc);
create index discovery_sessions_owner_idx on public.discovery_sessions(owner_id);
create index discovery_sessions_creator_idx on public.discovery_sessions(created_by);
create index discovery_sessions_updater_idx on public.discovery_sessions(updated_by);
create table public.discovery_messages (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, session_id uuid not null,
 schema_version text not null, question_id text not null, revision integer not null check(revision>0),
 content text not null check(length(content) between 1 and 2000),
 answered_by uuid not null references public.profiles(id) on delete restrict,
 source_type text not null check(source_type in ('user','document_reference','mock_fixture')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(tenant_id,session_id,schema_version) references public.discovery_sessions(tenant_id,id,schema_version) on delete restrict,
 foreign key(schema_version,question_id) references private.discovery_questions(schema_version,question_id),
 unique(tenant_id,session_id,id), unique(session_id,question_id,revision)
);
create index discovery_messages_tenant_session_idx on public.discovery_messages(tenant_id,session_id,created_at);
create index discovery_messages_actor_idx on public.discovery_messages(answered_by);
create index discovery_messages_question_idx on public.discovery_messages(schema_version,question_id);
create table public.discovery_answers (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, session_id uuid not null,
 schema_version text not null, question_id text not null,
 value text not null check(length(value)<=1000), is_unknown boolean not null,
 needs_revalidation boolean not null default false, revision integer not null check(revision>0),
 raw_message_id uuid not null, answered_by uuid not null references public.profiles(id) on delete restrict,
 source_type text not null check(source_type in ('user','document_reference','mock_fixture')),
 "references" text[] not null default '{}', correction text not null default '' check(length(correction)<=500),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(tenant_id,session_id,schema_version) references public.discovery_sessions(tenant_id,id,schema_version) on delete restrict,
 foreign key(schema_version,question_id) references private.discovery_questions(schema_version,question_id),
 foreign key(tenant_id,session_id,raw_message_id) references public.discovery_messages(tenant_id,session_id,id),
 unique(session_id,question_id), check(not is_unknown or value='')
);
create index discovery_answers_tenant_session_idx on public.discovery_answers(tenant_id,session_id);
create index discovery_answers_actor_idx on public.discovery_answers(answered_by);
create index discovery_answers_question_idx on public.discovery_answers(schema_version,question_id);
create index discovery_answers_message_idx on public.discovery_answers(tenant_id,session_id,raw_message_id);
create table public.discovery_answer_revisions (like public.discovery_answers including defaults including constraints);
alter table public.discovery_answer_revisions add primary key(id);
alter table public.discovery_answer_revisions add column supersedes_revision integer;
alter table public.discovery_answer_revisions add foreign key(tenant_id,session_id,schema_version) references public.discovery_sessions(tenant_id,id,schema_version);
alter table public.discovery_answer_revisions add foreign key(tenant_id,session_id,raw_message_id) references public.discovery_messages(tenant_id,session_id,id);
alter table public.discovery_answer_revisions add foreign key(answered_by) references public.profiles(id);
alter table public.discovery_answer_revisions add foreign key(schema_version,question_id) references private.discovery_questions(schema_version,question_id);
create unique index discovery_revisions_sequence_idx on public.discovery_answer_revisions(session_id,question_id,revision);
create index discovery_revisions_tenant_idx on public.discovery_answer_revisions(tenant_id,session_id);
create index discovery_revisions_actor_idx on public.discovery_answer_revisions(answered_by);
create index discovery_revisions_question_idx on public.discovery_answer_revisions(schema_version,question_id);
create index discovery_revisions_message_idx on public.discovery_answer_revisions(tenant_id,session_id,raw_message_id);
alter table public.discovery_sessions enable row level security;
revoke all on public.discovery_sessions from public,anon,authenticated;
grant select on public.discovery_sessions to authenticated;
create policy discovery_sessions_read on public.discovery_sessions for select to authenticated using(private.current_role(tenant_id) is not null);
alter table public.discovery_messages enable row level security;
revoke all on public.discovery_messages from public,anon,authenticated;
grant select on public.discovery_messages to authenticated;
create policy discovery_messages_read on public.discovery_messages for select to authenticated using(private.current_role(tenant_id) is not null);
alter table public.discovery_answers enable row level security;
revoke all on public.discovery_answers from public,anon,authenticated;
grant select on public.discovery_answers to authenticated;
create policy discovery_answers_read on public.discovery_answers for select to authenticated using(private.current_role(tenant_id) is not null);
alter table public.discovery_answer_revisions enable row level security;
revoke all on public.discovery_answer_revisions from public,anon,authenticated;
grant select on public.discovery_answer_revisions to authenticated;
create policy discovery_answer_revisions_read on public.discovery_answer_revisions for select to authenticated using(private.current_role(tenant_id) is not null);

-- All mutations go through restricted transactional RPCs. No direct writes, even for owners.
create function private.require_discovery_writer(p_tenant uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Not permitted' using errcode='42501'; end if;
 perform 1 from public.memberships m join public.tenants t on t.id=m.tenant_id
 where m.tenant_id=p_tenant and m.user_id=auth.uid() and m.status='active' and m.role in ('owner','admin','operator') and t.status='active' for share of m,t;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
end $$;
revoke all on function private.require_discovery_writer(uuid) from public,anon,authenticated;

create function private.discovery_refresh(p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
declare sector text; missing text[]; conflicts text[]:='{}'; model text; sla numeric; capacity numeric;
begin
 select schema_version into model from public.discovery_sessions where id=p_session;
 select value into sector from public.discovery_answers where session_id=p_session and question_id='identity.business_type' and not is_unknown;
 select coalesce(array_agg(q.question_id order by q.question_id),'{}') into missing from private.discovery_questions q
 where q.schema_version=model and q.required and (q.branch is null or q.branch=sector)
 and not exists(select 1 from public.discovery_answers a where a.session_id=p_session and a.question_id=q.question_id and not a.is_unknown and not a.needs_revalidation);
 select value::numeric into sla from public.discovery_answers where session_id=p_session and question_id='fulfillment.sla_hours' and not is_unknown and not needs_revalidation;
 select value::numeric into capacity from public.discovery_answers where session_id=p_session and question_id='capacity.response_hours' and not is_unknown and not needs_revalidation;
 if capacity>sla then conflicts:=array_append(conflicts,'capacity_exceeds_promised_response'); end if;
 if exists(select 1 from public.discovery_answers where session_id=p_session and question_id='authority.external_sends' and value='forbidden' and not is_unknown and not needs_revalidation)
 and exists(select 1 from public.discovery_answers where session_id=p_session and question_id='involvement.send' and value='Governed Execution' and not is_unknown and not needs_revalidation)
 then conflicts:=array_append(conflicts,'send_preference_conflicts_with_authority'); end if;
 update public.discovery_sessions set missing_required=missing,contradictions=conflicts,updated_at=clock_timestamp(),updated_by=auth.uid(),version=version+1 where id=p_session;
end $$;
revoke all on function private.discovery_refresh(uuid) from public,anon,authenticated;

create function public.create_discovery_session(p_tenant_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform private.require_discovery_writer(p_tenant_id);
 insert into public.discovery_sessions(tenant_id,owner_id,created_by,updated_by) values(p_tenant_id,auth.uid(),auth.uid(),auth.uid()) returning id into result;
 perform private.discovery_refresh(result);return result;
end $$;
revoke all on function public.create_discovery_session(uuid) from public,anon;
grant execute on function public.create_discovery_session(uuid) to authenticated;

create function public.write_discovery_answer(p_tenant_id uuid,p_session_id uuid,p_question_id text,p_raw text,p_value text,p_unknown boolean,p_source_type text,p_references text[],p_correction text,p_expected_version integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare s public.discovery_sessions; q private.discovery_questions; prior public.discovery_answers; next_revision integer; message uuid; answer_id uuid; sector text; ref text;
begin
 perform private.require_discovery_writer(p_tenant_id);
 select * into s from public.discovery_sessions where id=p_session_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if p_expected_version is distinct from s.version then raise exception 'Revision conflict' using errcode='40001'; end if;
 if s.status<>'active' then raise exception 'Resume interview before editing' using errcode='22023'; end if;
 select * into q from private.discovery_questions where schema_version=s.schema_version and question_id=p_question_id;
 if not found then raise exception 'Unknown question' using errcode='22023'; end if;
 if exists(select 1 from unnest(q.dependencies) d where not exists(select 1 from public.discovery_answers a where a.session_id=s.id and a.question_id=d)) then raise exception 'Answer dependencies first' using errcode='22023'; end if;
 select value into sector from public.discovery_answers where session_id=s.id and question_id='identity.business_type' and not is_unknown;
 if q.branch is not null and q.branch is distinct from sector then raise exception 'Question not applicable' using errcode='22023'; end if;
 if p_raw is null or length(btrim(p_raw)) not between 1 and 2000 or p_value is null or p_unknown is null or p_source_type is null or p_source_type not in ('user','document_reference','mock_fixture') or p_correction is null or length(p_correction)>500 or p_references is null or cardinality(p_references)>3 then raise exception 'Invalid answer' using errcode='22023'; end if;
 foreach ref in array p_references loop
  if ref is null or length(ref)>300 or not (ref ~ '^file:[0-9a-fA-F-]{36}$' or (ref ~ '^https?://[^ /]+' and ref !~ '^https?://[^/]*@')) then raise exception 'Invalid reference' using errcode='22023'; end if;
 end loop;
 p_value:=btrim(p_value);
 if p_unknown then
  if p_value<>'' then raise exception 'Unknown cannot have a value' using errcode='22023'; end if;
 else
  if length(p_value) not between q.min_length and q.max_length then raise exception 'Invalid answer length' using errcode='22023'; end if;
  if q.kind='choice' and not(p_value=any(q.choices)) then raise exception 'Invalid choice' using errcode='22023'; end if;
  if q.kind='number' then
   if p_value !~ '^[0-9]+([.][0-9]+)?$' then raise exception 'Invalid number' using errcode='22023'; end if;
   if p_value::numeric>100000 then raise exception 'Invalid number' using errcode='22023'; end if;
  end if;
 end if;
 select * into prior from public.discovery_answers where session_id=s.id and question_id=q.question_id;
 if found and length(btrim(p_correction))<5 then raise exception 'Correction reason required' using errcode='22023'; end if;
 next_revision:=coalesce(prior.revision,0)+1;
 insert into public.discovery_messages(tenant_id,session_id,schema_version,question_id,revision,content,answered_by,source_type)
 values(s.tenant_id,s.id,s.schema_version,q.question_id,next_revision,p_raw,auth.uid(),p_source_type) returning id into message;
 insert into public.discovery_answers(tenant_id,session_id,schema_version,question_id,value,is_unknown,revision,raw_message_id,answered_by,source_type,"references",correction)
 values(s.tenant_id,s.id,s.schema_version,q.question_id,p_value,p_unknown,next_revision,message,auth.uid(),p_source_type,p_references,p_correction)
 on conflict(session_id,question_id) do update set value=excluded.value,is_unknown=excluded.is_unknown,revision=excluded.revision,raw_message_id=excluded.raw_message_id,answered_by=excluded.answered_by,source_type=excluded.source_type,"references"=excluded."references",correction=excluded.correction,needs_revalidation=false,updated_at=clock_timestamp() returning id into answer_id;
 insert into public.discovery_answer_revisions select gen_random_uuid(),a.tenant_id,a.session_id,a.schema_version,a.question_id,a.value,a.is_unknown,a.needs_revalidation,a.revision,a.raw_message_id,a.answered_by,a.source_type,a."references",a.correction,clock_timestamp(),clock_timestamp(),prior.revision from public.discovery_answers a where a.id=answer_id;
 if prior.id is not null then
  with recursive dependents(id) as (
   select question_id from private.discovery_questions where schema_version=s.schema_version and p_question_id=any(dependencies)
   union select dq.question_id from private.discovery_questions dq join dependents d on d.id=any(dq.dependencies) where dq.schema_version=s.schema_version
  ) update public.discovery_answers set needs_revalidation=true,updated_at=clock_timestamp() where session_id=s.id and question_id in(select id from dependents);
 end if;
 perform private.discovery_refresh(s.id);return answer_id;
end $$;
revoke all on function public.write_discovery_answer(uuid,uuid,text,text,text,boolean,text,text[],text,integer) from public,anon;
grant execute on function public.write_discovery_answer(uuid,uuid,text,text,text,boolean,text,text[],text,integer) to authenticated;

create function public.transition_discovery_session(p_tenant_id uuid,p_session_id uuid,p_status text,p_expected_version integer,p_review_note text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.discovery_sessions;
begin
 perform private.require_discovery_writer(p_tenant_id);
 select * into s from public.discovery_sessions where id=p_session_id and tenant_id=p_tenant_id for update;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if p_expected_version is distinct from s.version then raise exception 'Revision conflict' using errcode='40001'; end if;
 if p_status is null or not ((s.status='draft' and p_status in ('active','review')) or (s.status='active' and p_status in ('paused','review','completed')) or (s.status='paused' and p_status in ('active','review')) or (s.status='review' and p_status in ('active','completed')) or (s.status='completed' and p_status='active')) then raise exception 'Invalid transition' using errcode='22023'; end if;
 if p_review_note is null or length(p_review_note)>1000 or (p_status='review' and length(btrim(p_review_note))<12) then raise exception 'Explicit review note required' using errcode='22023'; end if;
 perform private.discovery_refresh(s.id);
 select * into s from public.discovery_sessions where id=s.id;
 if p_status='completed' and (cardinality(s.missing_required)>0 or cardinality(s.contradictions)>0) then raise exception 'Required answers or contradictions remain' using errcode='22023'; end if;
 update public.discovery_sessions set status=p_status,review_note=case when p_status='review' then p_review_note else review_note end where id=s.id;
end $$;
revoke all on function public.transition_discovery_session(uuid,uuid,text,integer,text) from public,anon;
grant execute on function public.transition_discovery_session(uuid,uuid,text,integer,text) to authenticated;

-- Prevent accidental mutation of transcript/history even by ordinary privileged SQL.
create trigger discovery_message_history before update or delete on public.discovery_messages for each row execute function private.reject_audit_mutation();
create trigger discovery_revision_history before update or delete on public.discovery_answer_revisions for each row execute function private.reject_audit_mutation();
create trigger discovery_message_truncate before truncate on public.discovery_messages for each statement execute function private.reject_audit_mutation();
create trigger discovery_revision_truncate before truncate on public.discovery_answer_revisions for each statement execute function private.reject_audit_mutation();
alter table public.audit_events drop constraint audit_events_entity_type_check;
alter table public.audit_events add constraint audit_events_entity_type_check check(entity_type in ('profiles','tenants','memberships','discovery_sessions','discovery_answers'));
create or replace function private.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  current_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  row_data jsonb := coalesce(current_row, prior);
  tenant uuid;
  actor uuid := auth.uid();
  correlation uuid;
begin
  tenant := case when tg_table_name = 'tenants' then (row_data->>'id')::uuid
    when tg_table_name in ('memberships','discovery_sessions','discovery_answers') then (row_data->>'tenant_id')::uuid end;
  if tg_table_name = 'profiles' and actor is null then actor := (row_data->>'id')::uuid; end if;
  correlation := nullif(current_setting('vsi.request_id', true), '')::uuid;
  if correlation is null then
    correlation := gen_random_uuid();
    perform set_config('vsi.request_id', correlation::text, true);
  end if;
  insert into public.audit_events(tenant_id, actor_id, actor_kind, entity_type, entity_id,
    action, request_id, before_summary, after_summary, outcome)
  values (tenant, actor, case when auth.uid() is null then 'database' else 'user' end,
    tg_table_name, (row_data->>'id')::uuid, lower(tg_op), correlation,
    case when prior is not null then format('version=%s;status=%s;role=%s', coalesce(prior->>'version',prior->>'revision'), prior->>'status', prior->>'role') end,
    case when current_row is not null then format('version=%s;status=%s;role=%s', coalesce(current_row->>'version',current_row->>'revision'), current_row->>'status', current_row->>'role') end,
    'succeeded');
  return coalesce(new, old);
end $$;
create trigger audit_discovery_sessions after insert or update on public.discovery_sessions for each row execute function private.audit_change();
create trigger audit_discovery_answers after insert or update on public.discovery_answers for each row execute function private.audit_change();
comment on table public.discovery_messages is 'Append-only raw untrusted input. No system-role field and no instruction authority.';
comment on table public.discovery_answer_revisions is 'Append-only normalized answer history, protected from application writes. Database owners remain a trust boundary.';
