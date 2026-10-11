-- Private originals. Extraction/history is separate and survives original deletion.
create table private.sop_settings (id boolean primary key default true check(id),retention_days integer not null default 7 check(retention_days between 1 and 90));
insert into private.sop_settings(id) values(true);
revoke all on private.sop_settings from public,anon,authenticated;
create function public.set_sop_retention(p_days integer) returns void language sql security definer set search_path='' as $$ update private.sop_settings set retention_days=p_days where id $$;
revoke all on function public.set_sop_retention(integer) from public,anon,authenticated;
grant execute on function public.set_sop_retention(integer) to service_role;

create function public.create_sop_source(p_tenant uuid,p_id uuid,p_filename text,p_media text,p_text text,p_hash text,p_original boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare days integer;begin
 perform private.require_discovery_writer(p_tenant);perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,7102));
 if exists(select 1 from public.sop_sources where id=p_id) then
 if not exists(select 1 from public.sop_sources where id=p_id and tenant_id=p_tenant and created_by=auth.uid()) then raise exception 'Not permitted' using errcode='42501';end if;return false;end if;
 if (select count(*) from public.sop_sources where tenant_id=p_tenant and created_at>clock_timestamp()-interval '1 hour')>=6 or (select count(*) from public.sop_sources where tenant_id=p_tenant and created_at>clock_timestamp()-interval '1 day')>=25 then raise exception 'Intake limit reached' using errcode='54000';end if;
 if p_filename is null or p_filename !~ '^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,119}$' or p_text is null or p_original is null then raise exception 'Invalid source' using errcode='22023';end if;
 select retention_days into days from private.sop_settings where id;
 insert into public.sop_sources(id,tenant_id,filename,media_type,source_text,sha256,object_path,expires_at,deletion_status,created_by)
 values(p_id,p_tenant,p_filename,p_media,p_text,p_hash,case when p_original then p_tenant::text||'/'||p_id::text||'/original' else null end,clock_timestamp()+make_interval(days=>days),case when p_original then 'retained' else 'not_stored' end,auth.uid());
 perform private.workflow_audit(p_tenant,p_id,'sop_sources','untrusted source retained; original='||p_original||'; retention days='||days);return true;end $$;
revoke all on function public.create_sop_source(uuid,uuid,text,text,text,text,boolean) from public,anon;
grant execute on function public.create_sop_source(uuid,uuid,text,text,text,text,boolean) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('vsi-sop-originals','vsi-sop-originals',false,2097152,array['text/plain','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']) on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=excluded.allowed_mime_types;
-- No authenticated Storage policies: server routes prove membership and expiry before
-- privileged upload/download/removal. No bearer signed URL is exposed.

create function public.request_sop_deletion(p_tenant uuid,p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform private.require_discovery_writer(p_tenant);
 if not exists(select 1 from public.sop_sources where id=p_id and tenant_id=p_tenant) then raise exception 'Not permitted' using errcode='42501';end if;
 update public.sop_sources set deletion_status='pending',next_attempt_at=clock_timestamp(),updated_at=clock_timestamp() where id=p_id and tenant_id=p_tenant and deletion_status in ('retained','failed');
 perform private.workflow_audit(p_tenant,p_id,'sop_sources','original deletion requested');end $$;

create function public.finish_sop_deletion(p_id uuid,p_success boolean) returns void language plpgsql security definer set search_path='' as $$
declare s public.sop_sources;begin
 -- Service role is restricted to cleanup; authenticated users must prove write membership.
 select * into s from public.sop_sources where id=p_id for update;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 if coalesce(auth.role(),'')<>'service_role' then perform private.require_discovery_writer(s.tenant_id);end if;
 if s.deletion_status not in ('pending','failed') or p_success is null then raise exception 'Deletion not requested' using errcode='22023';end if;
 if p_success and exists(select 1 from storage.objects where bucket_id='vsi-sop-originals' and name=s.object_path) then raise exception 'Original still exists' using errcode='22023';end if;
 update public.sop_sources set deletion_status=case when p_success then 'deleted' else 'failed' end,delete_attempts=delete_attempts+1,
 next_attempt_at=case when p_success then null else clock_timestamp()+make_interval(secs=>least(3600,60*(2^least(delete_attempts,6))::integer)) end,
 last_error_code=case when p_success then null else 'STORAGE_DELETE_FAILED' end,updated_at=clock_timestamp() where id=p_id;
 perform private.workflow_audit(s.tenant_id,p_id,'sop_sources',case when p_success then 'original deleted; extracted history preserved' else 'original deletion failed; retry scheduled' end);end $$;

create function public.claim_sop_cleanup() returns setof public.sop_sources language plpgsql security definer set search_path='' as $$
begin
 return query with due as (select id from public.sop_sources where object_path is not null and deletion_status in ('retained','pending','failed') and (expires_at<=clock_timestamp() or deletion_status<>'retained') and (next_attempt_at is null or next_attempt_at<=clock_timestamp()) order by expires_at limit 50 for update skip locked)
 update public.sop_sources s set deletion_status='pending',next_attempt_at=clock_timestamp()+interval '5 minutes',updated_at=clock_timestamp() from due where s.id=due.id returning s.*;
end $$;
revoke all on function public.request_sop_deletion(uuid,uuid),public.finish_sop_deletion(uuid,boolean),public.claim_sop_cleanup() from public,anon,authenticated;
grant execute on function public.request_sop_deletion(uuid,uuid) to authenticated;
grant execute on function public.claim_sop_cleanup(),public.finish_sop_deletion(uuid,boolean) to service_role;
comment on table public.sop_sources is 'Untrusted extracted text persists. Original binaries are private and removed by Storage API, never by SQL deletion. Expiry is access denial until scheduled physical cleanup succeeds; failures retry with bounded backoff. Admin database identities remain trusted.';
