begin;
-- Snapshot the professional's rule on the first received payment; subsequent changes do not rewrite history.
create table public.tenant_commission_rules(appointment_id uuid primary key references public.appointments(id),percentage numeric(5,2) not null check(percentage between 0 and 100),fixed_cents bigint not null check(fixed_cents>=0));
create table public.tenant_commission_events(id uuid primary key default gen_random_uuid(),unit_id uuid not null,appointment_id uuid not null,professional_id uuid not null references public.memberships(id),receipt_id uuid not null references public.tenant_receipts(id),kind text not null check(kind in ('receive','refund')),amount_cents bigint not null,created_at timestamptz not null default now(),foreign key(unit_id,appointment_id) references public.appointments(unit_id,id),unique(receipt_id,kind));
create table public.tenant_commission_payouts(id uuid primary key default gen_random_uuid(),unit_id uuid not null references public.barbershops(id),professional_id uuid not null references public.memberships(id),request_id uuid not null unique,amount_cents bigint not null check(amount_cents>0),actor_id uuid not null references public.profiles(id),paid_at timestamptz not null default now());
create index tenant_commission_events_scope on public.tenant_commission_events(unit_id,professional_id,created_at);
create index tenant_commission_payouts_scope on public.tenant_commission_payouts(unit_id,professional_id,paid_at);
do $$ declare t text;begin foreach t in array array['tenant_commission_rules','tenant_commission_events','tenant_commission_payouts'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);end loop;end $$;
create function private.commission_from_receipt() returns trigger language plpgsql set search_path='' as $$
declare a public.appointments; rule public.tenant_commission_rules; total bigint; target bigint; previous bigint; event_kind text; begin
 if new.appointment_id is null then return new;end if;
 if tg_op='INSERT' then event_kind:='receive';elsif old.reversed_at is null and new.reversed_at is not null then event_kind:='refund';else return new;end if;
 select * into a from public.appointments where id=new.appointment_id and unit_id=new.unit_id and status='completed' for update;if not found then raise exception 'appointment_not_completed' using errcode='23514';end if;
 insert into public.tenant_commission_rules(appointment_id,percentage,fixed_cents) select a.id,coalesce(s.percentage,0),coalesce(s.fixed_cents,0) from (select 1) z left join public.staff_commission_settings s on s.membership_id=a.professional_id on conflict(appointment_id) do nothing;
 select * into rule from public.tenant_commission_rules where appointment_id=a.id;
 select coalesce(sum(amount_cents),0) into total from public.tenant_receipts where appointment_id=a.id and reversed_at is null;
 -- Fixed amount is a full-appointment amount, apportioned to collected revenue. Percentage takes precedence if configured.
 target:=case when rule.percentage>0 then round(total*rule.percentage/100)::bigint when a.price_cents>0 then round(total::numeric*rule.fixed_cents/a.price_cents)::bigint else 0 end;
 select coalesce(sum(amount_cents),0) into previous from public.tenant_commission_events where appointment_id=a.id;
 insert into public.tenant_commission_events(unit_id,appointment_id,professional_id,receipt_id,kind,amount_cents) values(a.unit_id,a.id,a.professional_id,new.id,event_kind,target-previous);
 return new;end $$;
create trigger commission_receipt after insert or update of reversed_at on public.tenant_receipts for each row execute function private.commission_from_receipt();
create function private.commission_command(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; o uuid; m uuid; all_allowed boolean; target uuid; due bigint; amount bigint; rid uuid; existing public.tenant_commission_payouts; id_out uuid;begin
 if not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active';m:=private.member_id(o);all_allowed:=private.has_permission(o,u,'commission.other');
 if o is null or m is null or not private.has_unit(o,u) then raise exception 'forbidden' using errcode='42501';end if;
 if action='list' then
 if not all_allowed and not private.has_permission(o,u,'commission.own') then raise exception 'forbidden' using errcode='42501';end if;
 return jsonb_build_object('balances',coalesce((select jsonb_agg(to_jsonb(x)) from (select mem.id,pr.display_name name,coalesce(e.earned,0) earned_cents,coalesce(pay.paid,0) paid_cents,coalesce(e.earned,0)-coalesce(pay.paid,0) pending_cents from public.memberships mem join public.profiles pr on pr.id=mem.user_id left join (select professional_id,sum(amount_cents) earned from public.tenant_commission_events where unit_id=u group by professional_id) e on e.professional_id=mem.id left join (select professional_id,sum(amount_cents) paid from public.tenant_commission_payouts where unit_id=u group by professional_id) pay on pay.professional_id=mem.id where mem.organization_id=o and (all_allowed or mem.id=m) and (e.earned is not null or pay.paid is not null)) x),'[]'),'events',coalesce((select jsonb_agg(to_jsonb(x)) from (select ev.* from public.tenant_commission_events ev where unit_id=u and (all_allowed or professional_id=m) order by created_at desc limit 100) x),'[]'),'payouts',coalesce((select jsonb_agg(to_jsonb(x)) from (select po.* from public.tenant_commission_payouts po where unit_id=u and (all_allowed or professional_id=m) order by paid_at desc limit 100) x),'[]'));
 elsif action='pay' then
 if not all_allowed or not private.has_permission(o,u,'commission.pay') then raise exception 'forbidden' using errcode='42501';end if;
 perform 1 from public.barbershops where id=u for update;
 target:=(p->>'professional_id')::uuid;rid:=(p->>'request_id')::uuid;amount:=(p->>'amount_cents')::bigint;
 if not exists(select 1 from public.memberships where id=target and organization_id=o) then raise exception 'forbidden' using errcode='42501';end if;
 select * into existing from public.tenant_commission_payouts where request_id=rid;if found then if existing.unit_id<>u or existing.professional_id<>target or existing.amount_cents<>amount then raise exception 'idempotency_conflict' using errcode='23505';end if;return jsonb_build_object('id',existing.id);end if;
 select coalesce((select sum(amount_cents) from public.tenant_commission_events where unit_id=u and professional_id=target),0)-coalesce((select sum(amount_cents) from public.tenant_commission_payouts where unit_id=u and professional_id=target),0) into due;
 if amount is null or amount<=0 or amount>due then raise exception 'invalid_amount' using errcode='23514';end if;
 insert into public.tenant_commission_payouts(unit_id,professional_id,request_id,amount_cents,actor_id) values(u,target,rid,amount,auth.uid()) returning id into id_out;perform private.audit(o,u,'commission.pay');return jsonb_build_object('id',id_out);
 else raise exception 'invalid_action' using errcode='22023';end if;end $$;
create function public.barberos_commission(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.commission_command(action,p) $$;
revoke all on function private.commission_from_receipt(),private.commission_command(text,jsonb),public.barberos_commission(text,jsonb) from public,anon,authenticated;
grant execute on function private.commission_command(text,jsonb),public.barberos_commission(text,jsonb) to authenticated;
commit;
