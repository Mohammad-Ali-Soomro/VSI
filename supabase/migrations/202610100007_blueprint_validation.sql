-- Fix JSON containment precedence found by the real database suite.
create or replace function private.validate_blueprint(p jsonb,snapshot jsonb) returns void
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
 if not ((p->'unresolved_inputs') @> (snapshot->'missing_required')) or not ((p->'unresolved_inputs') @> (snapshot->'contradictions')) then raise exception 'Gaps cannot disappear' using errcode='22023'; end if;
end $$;
