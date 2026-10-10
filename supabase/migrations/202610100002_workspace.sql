-- P03: optional general category; no discovery configuration or execution authority.
alter table public.tenants add column business_type text not null default 'unspecified'
 check (business_type in ('unspecified','agency','professional_services','real_estate','local_services','other'));
create function public.create_workspace(p_name text, p_business_type text, p_owner_confirmed boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tenant uuid;
begin
 if p_owner_confirmed is distinct from true or p_business_type is null or p_business_type not in ('agency','professional_services','real_estate','local_services','other') then
  raise exception 'Confirm ownership and choose a business type' using errcode='22023';
 end if;
 tenant := public.create_tenant(p_name);
 update public.tenants set business_type=p_business_type where id=tenant;
 return tenant;
end $$;
revoke all on function public.create_workspace(text,text,boolean) from public, anon;
grant execute on function public.create_workspace(text,text,boolean) to authenticated;
-- No direct column update grant: the category is set only during onboarding.
