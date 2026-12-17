begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
create index if not exists appointments_org_unit_fk_idx on public.appointments(organization_id,unit_id);
create index if not exists appointments_unit_contact_fk_idx on public.appointments(unit_id,contact_id);
commit;
