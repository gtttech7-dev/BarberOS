-- RC15: reuse unit settings, contact preferences and existing operational records.
-- No historical values, prices, appointments or legal documents are rewritten.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
alter table public.barbershops add column manual_whatsapp_templates jsonb not null default '{}'::jsonb
  check (jsonb_typeof(manual_whatsapp_templates) = 'object' and octet_length(manual_whatsapp_templates::text) <= 16000);

create function private.rc15_experience(action text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := nullif(p->>'unit_id','')::uuid;
  b public.barbershops;
  a public.appointments;
  c public.customers;
  contact public.booking_contacts;
  pg public.public_pages;
  professional_count bigint;
  service_count bigint;
  hour_count bigint;
  assigned_count bigint;
  commission_count bigint;
  cid uuid;
  customer_name text;
  phone text;
  preference boolean;
  purpose text := coalesce(p->>'purpose', 'confirmation');
  templates jsonb;
  steps jsonb;
begin
  if not coalesce(private.ready_actor(),false) or private.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  select * into b from public.barbershops where id=u and status='active';
  if not found or not private.has_unit(b.organization_id,u) then raise exception 'forbidden' using errcode='42501'; end if;
  select * into pg from public.public_pages where unit_id=u;

  if action='setup_checklist' then
    if not private.owner_of(b.organization_id) then raise exception 'forbidden' using errcode='42501'; end if;
    select count(*) into professional_count from public.memberships m where m.organization_id=b.organization_id and m.role in ('owner','barber') and private.professional_ok(u,m.id);
    select count(*) into service_count from public.services where unit_id=u and active;
    select count(distinct h.professional_id) into hour_count from public.working_hours h join public.memberships m on m.id=h.professional_id where h.unit_id=u and m.role in ('owner','barber') and private.professional_ok(u,h.professional_id);
    select count(distinct ps.professional_id) into assigned_count from public.professional_services ps join public.services s on s.id=ps.service_id and s.unit_id=u join public.memberships m on m.id=ps.professional_id where ps.unit_id=u and s.active and m.role in ('owner','barber') and private.professional_ok(u,ps.professional_id);
    select count(*) into commission_count from public.staff_commission_settings cs join public.memberships m on m.id=cs.membership_id where m.organization_id=b.organization_id and m.role in ('owner','barber') and private.professional_ok(u,m.id);
    steps:=jsonb_build_array(
      jsonb_build_object('id','unit','done',length(trim(b.name))>0 and length(trim(b.address))>0 and length(trim(b.whatsapp))>0),
      jsonb_build_object('id','logo','done',coalesce(length(trim(pg.draft->>'logo_url'))>0,false)),
      jsonb_build_object('id','team','done',professional_count>0),
      jsonb_build_object('id','hours','done',professional_count>0 and hour_count>=professional_count),
      jsonb_build_object('id','services','done',service_count>0),
      jsonb_build_object('id','assignments','done',professional_count>0 and assigned_count>=professional_count),
      jsonb_build_object('id','commissions','done',professional_count>0 and commission_count>=professional_count),
      jsonb_build_object('id','payments','done',b.cash_mode in ('simple','complete')),
      jsonb_build_object('id','appearance','done',coalesce(length(trim(pg.draft->>'name'))>0 and length(trim(pg.draft->>'description'))>0,false)),
      jsonb_build_object('id','publish','done',pg.published is not null)
    );
    return jsonb_build_object('steps',steps,'completed',(select count(*) from jsonb_array_elements(steps) step where (step->>'done')::boolean),'total',10,'public_path',case when pg.published is not null then '/b/'||b.slug else null end);
  elsif action in ('whatsapp_templates','whatsapp_templates_save') then
    if action='whatsapp_templates_save' then
      if not private.owner_of(b.organization_id) then raise exception 'forbidden' using errcode='42501'; end if;
      templates:=p->'templates';
      if jsonb_typeof(templates) is distinct from 'object' or octet_length(templates::text)>16000 then raise exception 'invalid_templates' using errcode='22023'; end if;
      if exists(select 1 from jsonb_each(templates) item where item.key not in ('confirmation','reminder','reschedule','cancellation','address','booking_link','return') or jsonb_typeof(item.value)<>'string' or length(item.value#>>'{}')>1500) then raise exception 'invalid_templates' using errcode='22023'; end if;
      update public.barbershops set manual_whatsapp_templates=templates where id=u;
      perform private.audit(b.organization_id,u,'whatsapp.templates_save');
      return jsonb_build_object('templates',templates);
    end if;
    if not private.has_permission(b.organization_id,u,'customers.view') and not private.has_permission(b.organization_id,u,'agenda.view') then raise exception 'forbidden' using errcode='42501'; end if;
    return jsonb_build_object('templates',b.manual_whatsapp_templates);
  elsif action='whatsapp_context' then
    if purpose not in ('confirmation','reminder','reschedule','cancellation','address','booking_link','return') then raise exception 'invalid_action' using errcode='22023'; end if;
    if nullif(p->>'appointment_id','') is not null then
      if not private.has_permission(b.organization_id,u,'agenda.view') then raise exception 'forbidden' using errcode='42501'; end if;
      select * into a from public.appointments where id=(p->>'appointment_id')::uuid and unit_id=u;
      if not found then raise exception 'invalid_appointment' using errcode='22023'; end if;
      cid:=a.customer_id;
      if cid is null and a.contact_id is not null then
        select * into contact from public.booking_contacts where id=a.contact_id and unit_id=u;
        cid:=contact.customer_id;
        customer_name:=trim(contact.first_name||' '||contact.last_name);
        phone:=contact.phone;
      end if;
    else
      if not private.has_permission(b.organization_id,u,'customers.view') then raise exception 'forbidden' using errcode='42501'; end if;
      cid:=nullif(p->>'customer_id','')::uuid;
    end if;
    if cid is not null then
      select * into c from public.customers where id=cid and unit_id=u and active;
      if not found then raise exception 'invalid_customer' using errcode='22023'; end if;
      customer_name:=trim(c.first_name||' '||c.last_name);phone:=c.phone;
      select allowed into preference from public.tenant_contact_preferences where unit_id=u and customer_id=cid;
    end if;
    return jsonb_build_object(
      'customer_name',coalesce(customer_name,''),'phone',coalesce(phone,''),'unit_name',b.name,'address',b.address,'timezone',b.timezone,
      'public_path',case when pg.published is not null then '/b/'||b.slug else null end,
      'starts_at',a.starts_at,'appointment_status',a.status,
      'professional_name',(select pr.display_name from public.memberships m join public.profiles pr on pr.id=m.user_id where m.id=a.professional_id),
      'services',(select string_agg(s.name,', ' order by s.name) from public.appointment_services s where s.appointment_id=a.id),
      'transactional_allowed',preference is distinct from false,
      'promotional_allowed',preference is true,
      'templates',b.manual_whatsapp_templates
    );
  end if;
  raise exception 'invalid_action' using errcode='22023';
end $$;
create function public.barberos_rc15_experience(action text,p jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.rc15_experience(action,p) $$;
revoke all on function private.rc15_experience(text,jsonb),public.barberos_rc15_experience(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc15_experience(text,jsonb),public.barberos_rc15_experience(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
