begin;
create table public.dashboard_messages(id uuid primary key default gen_random_uuid(),organization_id uuid references public.organizations(id),role text not null check(role in ('owner','manager','barber','receptionist')),message text not null check(length(trim(message)) between 1 and 500),active boolean not null default true,condition_key text not null default 'always' check(condition_key in ('always','has_waiting','has_appointments')),created_at timestamptz not null default now());
alter table public.dashboard_messages enable row level security;revoke all on public.dashboard_messages from public,anon,authenticated;
create function private.home_dashboard(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=nullif(p->>'unit_id','')::uuid;o uuid;m uuid;role_value text;tz text;d date;start_month date;ident uuid;metrics jsonb;v jsonb;own_only boolean;see_agenda boolean;see_finance boolean;see_comm boolean;see_team boolean;begin
 if auth.uid() is null or not private.ready_actor() then raise exception 'forbidden' using errcode='42501';end if;
 if action in ('message_list','message_save','message_archive') then
  if not private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
  if action='message_list' then return coalesce((select jsonb_agg(to_jsonb(x)) from (select dm.*,org.name organization_name from public.dashboard_messages dm left join public.organizations org on org.id=dm.organization_id order by dm.created_at desc limit 200) x),'[]');end if;
  ident:=nullif(p->>'id','')::uuid;o:=nullif(p->>'organization_id','')::uuid;
  if action='message_archive' then update public.dashboard_messages set active=false where id=ident;if not found then raise exception 'not_found' using errcode='PT404';end if;
  elsif ident is null then insert into public.dashboard_messages(organization_id,role,message,condition_key,active) values(o,p->>'role',p->>'message',coalesce(p->>'condition_key','always'),coalesce((p->>'active')::boolean,true)) returning id into ident;
  else update public.dashboard_messages set organization_id=o,role=p->>'role',message=p->>'message',condition_key=coalesce(p->>'condition_key','always'),active=coalesce((p->>'active')::boolean,true) where id=ident;if not found then raise exception 'not_found' using errcode='PT404';end if;end if;
  perform private.audit(o,null,'dashboard.message');return jsonb_build_object('id',ident);
 end if;
 if action<>'summary' or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id,timezone into o,tz from public.barbershops where id=u and status='active';
 if o is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 m:=private.member_id(o);select role into role_value from public.memberships where id=m;
 d:=(now() at time zone tz)::date;start_month:=date_trunc('month',d)::date;
 own_only:=role_value='barber';see_agenda:=private.has_permission(o,u,'agenda.view');see_finance:=private.has_permission(o,u,'finance.view');see_comm:=private.has_permission(o,u,'commission.own');see_team:=private.has_permission(o,u,'inventory.view');
 metrics:=jsonb_build_object('nome',(select display_name from public.profiles where id=auth.uid()));
 if see_agenda then
  metrics:=metrics||jsonb_build_object('agendamentos_hoje',(select count(*) from public.appointments a where a.unit_id=u and (not own_only or a.professional_id=m) and (a.starts_at at time zone tz)::date=d and a.status not in ('cancelled','no_show')),'cortes_hoje',(select count(*) from public.appointments a where a.unit_id=u and (not own_only or a.professional_id=m) and a.status='completed' and (a.starts_at at time zone tz)::date=d),'cortes_mes',(select count(*) from public.appointments a where a.unit_id=u and (not own_only or a.professional_id=m) and a.status='completed' and (a.starts_at at time zone tz)::date between start_month and d),'clientes_aguardando',(select count(*) from public.waiting_queue q where q.unit_id=u and q.status='waiting'));
 end if;
 if see_finance then
  v:=private.workspace_command('finance_summary',jsonb_build_object('unit_id',u,'from',start_month,'to',d));
  metrics:=metrics||jsonb_build_object('recebimentos_mes',v->'metrics'->'received','contas_a_receber',v->'metrics'->'pending','recebimentos_hoje',coalesce((select x->'received' from jsonb_array_elements(v->'series') x where x->>'dt'=d::text),'0'::jsonb),'despesas_mes',v->'metrics'->'expenses');
  -- Revenue earned is separate from cash collected; covered subscription value excluded from appointment revenue.
  metrics:=metrics||jsonb_build_object('faturamento_mes', (select coalesce(sum(a.price_cents-a.covered_cents),0) from public.appointments a where a.unit_id=u and a.status='completed' and (a.starts_at at time zone tz)::date between start_month and d)+(select coalesce(sum(s.total_cents),0) from public.tenant_sales s where s.unit_id=u and (s.created_at at time zone tz)::date between start_month and d));
 end if;
 if see_comm then metrics:=metrics||jsonb_build_object('comissoes_pendentes',(select coalesce(sum(e.amount_cents),0) from public.tenant_commission_events e where e.unit_id=u and e.professional_id=m)-(select coalesce(sum(cp.amount_cents),0) from public.tenant_commission_payouts cp where cp.unit_id=u and cp.professional_id=m),'comissoes_pagas',(select coalesce(sum(cp.amount_cents),0) from public.tenant_commission_payouts cp where cp.unit_id=u and cp.professional_id=m));end if;
 if see_team then metrics:=metrics||jsonb_build_object('estoque_baixo',(select count(*) from public.tenant_products t where t.unit_id=u and t.active and t.quantity<=t.minimum));end if;
 return jsonb_build_object('metrics',metrics,'series',coalesce(v->'series','[]'),'next',case when see_agenda then coalesce((select jsonb_agg(to_jsonb(x)) from (select a.starts_at,pr.display_name professional_name,a.status from public.appointments a join public.memberships mm on mm.id=a.professional_id join public.profiles pr on pr.id=mm.user_id where a.unit_id=u and (not own_only or a.professional_id=m) and a.status='scheduled' and a.starts_at>=now() order by a.starts_at limit 8) x),'[]') else '[]'::jsonb end,'messages',coalesce((select jsonb_agg(dm.message order by (dm.organization_id is not null) desc,dm.created_at desc) from public.dashboard_messages dm where dm.active and dm.role=role_value and (dm.organization_id is null or dm.organization_id=o) and (dm.condition_key='always' or (dm.condition_key='has_waiting' and coalesce((metrics->>'clientes_aguardando')::int,0)>0) or (dm.condition_key='has_appointments' and coalesce((metrics->>'agendamentos_hoje')::int,0)>0))),'[]'));
end $$;
create function public.barberos_home(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.home_dashboard(action,p)$$;
revoke all on function private.home_dashboard(text,jsonb),public.barberos_home(text,jsonb) from public,anon,authenticated;
grant execute on function private.home_dashboard(text,jsonb),public.barberos_home(text,jsonb) to authenticated;
commit;
