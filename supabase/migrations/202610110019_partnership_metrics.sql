-- A revised brief in the same stage is a revision event, not pipeline movement.
create or replace function private.partnership_stage(t uuid,a uuid,o uuid,s text,note text) returns void language plpgsql security definer set search_path='' as $$declare prev text;owner_uuid uuid;begin
 select stage,owner_id into prev,owner_uuid from public.opportunities where tenant_id=t and id=o for update;
 update public.opportunities set stage=s,revision=revision+1,updated_at=clock_timestamp() where tenant_id=t and id=o;
 perform private.partnership_event(t,a,o,case when prev is distinct from s then 'stage' else 'revision' end,prev,s,note);
 if s in ('QUALIFICATION_REVIEW','RESEARCH_FAILED','FOLLOW_UP_DUE') then
 insert into public.partnership_tasks(tenant_id,opportunity_id,owner_id,kind,reason,due_at) values(t,o,owner_uuid,s,'Stage '||s||': '||note,clock_timestamp()+interval '2 days') on conflict(tenant_id,opportunity_id,kind) do nothing;
 end if;
end $$;
