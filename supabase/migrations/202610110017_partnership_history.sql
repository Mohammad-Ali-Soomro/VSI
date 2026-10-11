-- Preserve brief content and expose explicitly supplied contact provenance.
create function private.partnership_brief_guard() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='DELETE' or (to_jsonb(new)-'action_id'-'updated_at') is distinct from (to_jsonb(old)-'action_id'-'updated_at') then raise exception 'Brief content is append only' using errcode='42501';end if;return new;
end $$;
revoke all on function private.partnership_brief_guard() from public,anon,authenticated;
create trigger partnership_brief_immutable before update or delete on public.partnership_briefs for each row execute function private.partnership_brief_guard();
create index accounts_verified_by_idx on public.accounts(domain_verified_by);
create index accounts_created_by_idx on public.accounts(created_by);
create index contacts_created_by_idx on public.contacts(created_by);
create index sources_created_by_idx on public.source_records(created_by);
create index briefs_created_by_idx on public.partnership_briefs(created_by);
create index opportunities_brief_idx on public.opportunities(tenant_id,latest_brief_id);
create index events_actor_idx on public.partnership_events(actor_id);
create index commands_actor_idx on public.partnership_commands(actor_id);
create or replace function public.partnership_state(p_tenant uuid) returns jsonb language plpgsql security definer set search_path='' as $$declare r text;result jsonb;begin
 r:=private.current_role(p_tenant);
 if r is null then raise exception 'Membership denied' using errcode='42501';end if;
 if (select count(*) from public.opportunities where tenant_id=p_tenant)>1000 then raise exception 'Prototype listing limit' using errcode='54000';end if;
 select jsonb_build_object(
 'tenantId',p_tenant,'role',r,
 'accounts',coalesce((select jsonb_agg(a order by a.created_at desc) from public.accounts a where tenant_id=p_tenant),'[]'::jsonb),
 'opportunities',coalesce((select jsonb_agg(a order by a.created_at desc) from public.opportunities a where tenant_id=p_tenant),'[]'::jsonb),
 'contacts',coalesce((select jsonb_agg(a) from public.contacts a where tenant_id=p_tenant),'[]'::jsonb),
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
