begin;
alter table public.tenant_club_usage add column reversed_at timestamptz,add column reversed_by uuid references public.profiles(id),add column reversal_reason text;
alter table public.tenant_loyalty_redemptions add column reversed_at timestamptz,add column reversed_by uuid references public.profiles(id),add column reversal_reason text;
alter table public.tenant_club_usage drop constraint tenant_club_usage_appointment_id_key;
alter table public.tenant_loyalty_redemptions drop constraint tenant_loyalty_redemptions_appointment_id_key;
create unique index tenant_active_club_usage_once on public.tenant_club_usage(appointment_id) where reversed_at is null;
create unique index tenant_active_loyalty_redemption_once on public.tenant_loyalty_redemptions(appointment_id) where reversed_at is null;
alter table public.tenant_commission_events add column club_usage_id uuid references public.tenant_club_usage(id);
update public.tenant_commission_events e set club_usage_id=cu.id from public.tenant_club_usage cu where e.kind='club' and e.appointment_id=cu.appointment_id and e.unit_id=cu.unit_id;
alter table public.tenant_commission_events drop constraint tenant_commission_events_kind_check,drop constraint tenant_commission_events_check;
alter table public.tenant_commission_events add constraint tenant_commission_events_kind_check check(kind in ('receive','refund','club','club_reverse')),
 add constraint tenant_commission_events_check check(num_nonnulls(appointment_id,sale_id)=1 and ((kind in ('club','club_reverse') and receipt_id is null and appointment_id is not null and club_usage_id is not null) or (kind in ('receive','refund') and receipt_id is not null and club_usage_id is null)));
drop index public.tenant_club_commission_once;
create unique index tenant_club_commission_per_usage on public.tenant_commission_events(club_usage_id,kind) where club_usage_id is not null;
do $patch$ declare ddl text; old_text text:=$old$cu.period_id=cp.id)$old$;new_text text:=$new$cu.period_id=cp.id and cu.reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_1_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$where unit_id=u and appointment_id=aid) then return jsonb_build_object$old$;new_text text:=$new$where unit_id=u and appointment_id=aid and reversed_at is null) then return jsonb_build_object$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_2_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$where unit_id=u and appointment_id=aid and period_id=ident)$old$;new_text text:=$new$where unit_id=u and appointment_id=aid and period_id=ident and reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_3_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$from public.tenant_club_usage where appointment_id=aid)$old$;new_text text:=$new$from public.tenant_club_usage where appointment_id=aid and reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_4_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$where cu.period_id=period.id;$old$;new_text text:=$new$where cu.period_id=period.id and cu.reversed_at is null;$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_5_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$values(u,period.id,aid,service_count,covered,auth.uid());$old$;new_text text:=$new$values(u,period.id,aid,service_count,covered,auth.uid()) returning id into ident;$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_6_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$insert into public.tenant_commission_events(unit_id,appointment_id,professional_id,kind,amount_cents) values(u,aid,ap.professional_id,'club',amount)$old$;new_text text:=$new$insert into public.tenant_commission_events(unit_id,appointment_id,professional_id,kind,amount_cents,club_usage_id) values(u,aid,ap.professional_id,'club',amount,ident)$new$;begin ddl:=pg_get_functiondef('private.benefits_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_7_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$cu.period_id=(p->>'club_period_id')::uuid)$old$;new_text text:=$new$cu.period_id=(p->>'club_period_id')::uuid and cu.reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.checkout_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_8_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$cu.period_id=cp.id)$old$;new_text text:=$new$cu.period_id=cp.id and cu.reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.club_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_9_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$cu.appointment_id=ap.id)$old$;new_text text:=$new$cu.appointment_id=ap.id and cu.reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.club_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_10_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$where period_id=period.id;if$old$;new_text text:=$new$where period_id=period.id and reversed_at is null;if$new$;begin ddl:=pg_get_functiondef('private.club_command(text,jsonb)'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_11_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
do $patch$ declare ddl text; old_text text:=$old$where cp.sale_id=old.sale_id)$old$;new_text text:=$new$where cp.sale_id=old.sale_id and cu.reversed_at is null)$new$;begin ddl:=pg_get_functiondef('private.club_refund_guard()'::regprocedure);if strpos(ddl,old_text)=0 then raise exception 'rc6_benefit_patch_12_missing';end if;execute replace(ddl,old_text,new_text);end $patch$;
create function private.rc6_reverse_benefit(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid;o uuid;ident uuid:=(p->>'id')::uuid;ap public.appointments;cu public.tenant_club_usage;lr public.tenant_loyalty_redemptions;ev public.tenant_commission_events;reason text:=coalesce(nullif(trim(p->>'reason'),''),'Utilização incorreta');
begin
 if not private.ready_actor() or private.is_admin() or auth.uid() is null then raise exception 'forbidden' using errcode='42501';end if;
 select organization_id into o from public.barbershops where id=u and status='active' for update;
 if o is null or not private.owner_of(o) or not private.has_permission(o,u,'discount.apply') or not private.has_permission(o,u,case when action='club_reverse' then 'club.manage' else 'loyalty.manage' end) then raise exception 'forbidden' using errcode='42501';end if;
 if ident is null or length(reason)>500 then raise exception 'invalid_request' using errcode='22023';end if;
 if action='club_reverse' then
  select * into cu from public.tenant_club_usage where id=ident and unit_id=u for update;
  if not found then raise exception 'not_found' using errcode='PT404';end if;
  if cu.reversed_at is not null then return jsonb_build_object('ok',true);end if;
  select * into ap from public.appointments where id=cu.appointment_id and unit_id=u and status='completed' for update;
  if not found or ap.covered_cents<>cu.covered_cents or exists(select 1 from public.tenant_receipts where appointment_id=ap.id) then raise exception 'benefit_has_payments' using errcode='23514';end if;
  update public.tenant_club_usage set reversed_at=now(),reversed_by=auth.uid(),reversal_reason=reason where id=ident;
  select * into ev from public.tenant_commission_events where club_usage_id=ident and kind='club';
  if found then insert into public.tenant_commission_events(unit_id,appointment_id,professional_id,kind,amount_cents,club_usage_id) values(u,ap.id,ev.professional_id,'club_reverse',-ev.amount_cents,ident);end if;
 elsif action='loyalty_reverse' then
  select * into lr from public.tenant_loyalty_redemptions where id=ident and unit_id=u for update;
  if not found then raise exception 'not_found' using errcode='PT404';end if;
  if lr.reversed_at is not null then return jsonb_build_object('ok',true);end if;
  select * into ap from public.appointments where id=lr.appointment_id and unit_id=u and status='completed' for update;
  if not found or ap.covered_cents<>lr.covered_cents or exists(select 1 from public.tenant_receipts where appointment_id=ap.id) then raise exception 'benefit_has_payments' using errcode='23514';end if;
  update public.tenant_loyalty_redemptions set reversed_at=now(),reversed_by=auth.uid(),reversal_reason=reason where id=ident;
  insert into public.tenant_loyalty_visits(unit_id,customer_id,delta,status,reason,actor_id,confirmed_at,balance_before,balance_after)
   select u,lr.customer_id,lr.visits_used,'confirmed','Reversão de resgate',auth.uid(),lr.created_at,coalesce(sum(delta),0),coalesce(sum(delta),0)+lr.visits_used from public.tenant_loyalty_visits where unit_id=u and customer_id=lr.customer_id and status='confirmed';
 else raise exception 'invalid_action' using errcode='22023';end if;
 update public.appointments set covered_cents=0 where id=ap.id;
 update public.attendances set financial_status='unpaid' where appointment_id=ap.id;
 perform private.audit(o,u,'benefits.'||action);return jsonb_build_object('ok',true);
end $$;
revoke all on function private.rc6_reverse_benefit(text,jsonb) from public,anon,authenticated;
grant execute on function private.rc6_reverse_benefit(text,jsonb) to authenticated;
create or replace function public.barberos_benefits(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select case when action in ('club_reverse','loyalty_reverse') then private.rc6_reverse_benefit(action,p) else private.benefits_command(action,p) end$$;
commit;
