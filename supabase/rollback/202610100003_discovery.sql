-- Optional rollback ONLY before any discovery records/audit exist. Never erase history.
-- Run in a transaction as migration owner. Prefer a forward fix after real use.
do $$ begin if exists(select 1 from public.discovery_sessions) or exists(select 1 from public.audit_events where entity_type like 'discovery_%') then raise exception 'Rollback refused: preserve discovery and audit records'; end if; end $$;
drop function public.write_discovery_answer(uuid,uuid,text,text,text,boolean,text,text[],text,integer);
drop function public.transition_discovery_session(uuid,uuid,text,integer,text);
drop function public.create_discovery_session(uuid);
drop function private.discovery_refresh(uuid);
drop function private.require_discovery_writer(uuid);
drop table public.discovery_answer_revisions;
drop table public.discovery_answers;
drop table public.discovery_messages;
drop table public.discovery_sessions;
drop table private.discovery_questions;
-- Audit accepts discovery entity names and redacted revision summaries harmlessly;
-- keep those additive changes so historical compatibility is not removed.
-- Reconcile the migration ledger with the official CLI after an approved rollback.
