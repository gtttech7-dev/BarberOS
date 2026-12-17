begin;
-- Public-facing receipt numbers are allocated once on first issuance. Original UUIDs and ledgers are unchanged.
create table if not exists private.rc123_receipt_numbers(
 unit_id uuid not null references public.barbershops(id),kind text not null check(kind in ('checkout','sale','payment','team')),record_id uuid not null,number bigint generated always as identity unique,primary key(unit_id,kind,record_id));
alter table private.rc123_receipt_numbers enable row level security;
revoke all on private.rc123_receipt_numbers from public,anon,authenticated;
create or replace function private.rc123_receipt_details(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; ident uuid:=(p->>'id')::uuid;k text:=p->>'kind';o uuid;b public.barbershops;c public.tenant_checkouts;s public.tenant_sales;a public.appointments;r public.tenant_receipts;t public.tenant_team_payments;sid uuid;aid uuid;cid uuid;nr bigint;created timestamptz;customer text;logo text;items jsonb:='[]';methods jsonb:='[]';total bigint:=0;received bigint:=0;discount bigint:=0;credit bigint:=0;gross bigint:=0;cancelled boolean:=false;reversed boolean:=false;current_paid bigint:=0;current_due bigint:=0;manual public.tenant_manual_sales;result jsonb;
begin
 if auth.uid() is null or not private.ready_actor() or private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into b from public.barbershops where id=u and status='active';o:=b.organization_id;
 if o is null or not private.has_unit(o,u) or ident is null then raise exception 'forbidden' using errcode='42501';end if;
 if k in ('checkout','sale') then
  if not private.has_permission(o,u,'sales.view') then raise exception 'forbidden' using errcode='42501';end if;
  if k='sale' then select * into c from public.tenant_checkouts where unit_id=u and sale_id=ident;else select * into c from public.tenant_checkouts where unit_id=u and id=ident;end if;
  if c.id is not null then k:='checkout';ident:=c.id;sid:=c.sale_id;aid:=c.appointment_id;created:=c.created_at;total:=coalesce((c.result->>'total_cents')::bigint,0);received:=coalesce((c.result->>'received_cents')::bigint,0);methods:=coalesce(c.request_payload->'payments','[]'::jsonb);
  elsif k='sale' then sid:=ident;else raise exception 'not_found' using errcode='PT404';end if;
  if sid is not null then
   select * into s from public.tenant_sales where id=sid and unit_id=u and origin='pos';if s.id is null then raise exception 'not_found' using errcode='PT404';end if;
   cid:=s.customer_id;discount:=s.discount_cents;
   select coalesce(jsonb_agg(jsonb_build_object('name',i.name,'quantity',i.quantity,'price_cents',i.price_cents,'total_cents',i.total_cents,'type','Produto') order by i.name,i.id),'[]') into items from public.tenant_sale_items i where i.sale_id=sid;
   select * into manual from public.tenant_manual_sales where unit_id=u and sale_id=sid;
   if manual.sale_id is not null then items:=items||jsonb_build_array(jsonb_build_object('name',manual.description,'quantity',1,'price_cents',manual.original_cents,'total_cents',manual.original_cents,'type','Venda avulsa'));cancelled:=manual.cancelled_at is not null;end if;
   if k='sale' then created:=s.created_at;total:=s.total_cents;end if;
  end if;
  if aid is not null then
   select * into a from public.appointments where id=aid and unit_id=u;if a.id is null then raise exception 'not_found' using errcode='PT404';end if;
   cid:=coalesce(cid,a.customer_id);
   items:=items||coalesce((select jsonb_agg(jsonb_build_object('name',i.name,'quantity',1,'price_cents',i.price_cents,'total_cents',i.price_cents,'type','Serviço') order by i.name,i.service_id) from public.appointment_services i where i.appointment_id=aid),'[]');
   if not exists(select 1 from public.appointment_services where appointment_id=aid) and a.price_cents>0 then items:=items||jsonb_build_array(jsonb_build_object('name','Atendimento','quantity',1,'price_cents',a.price_cents,'total_cents',a.price_cents,'type','Serviço'));end if;
  end if;
  if cid is not null then select trim(concat_ws(' ',cu.first_name,cu.last_name)) into customer from public.customers cu where cu.id=cid and cu.unit_id=u;end if;
  if coalesce(customer,'')='' and a.contact_id is not null then select trim(concat_ws(' ',bc.first_name,bc.last_name)) into customer from public.booking_contacts bc where bc.id=a.contact_id and bc.unit_id=u;end if;
  customer:=coalesce(nullif(customer,''),nullif(a.walkin_name,''),nullif(manual.debtor_name,''));
  select coalesce(sum(tr.amount_cents),0) into current_paid from public.tenant_receipts tr where tr.unit_id=u and tr.reversed_at is null and ((sid is not null and tr.sale_id=sid) or (aid is not null and tr.appointment_id=aid));
  current_due:=greatest(0,coalesce(s.total_cents,0)+coalesce(a.price_cents,0)-coalesce(a.covered_cents,0)-current_paid);
  if k='sale' then received:=current_paid;select coalesce(jsonb_agg(to_jsonb(x) order by x.method),'[]') into methods from (select tr.method,sum(tr.amount_cents) amount_cents from public.tenant_receipts tr where tr.unit_id=u and tr.sale_id=sid and tr.reversed_at is null group by tr.method)x;end if;
  select coalesce(sum((value->>'total_cents')::bigint),0) into gross from jsonb_array_elements(items);
  credit:=case when cancelled then 0 else greatest(0,gross-discount-total) end;
  reversed:=current_paid=0 and exists(select 1 from public.tenant_receipts tr where tr.unit_id=u and tr.reversed_at is not null and ((sid is not null and tr.sale_id=sid) or (aid is not null and tr.appointment_id=aid)));
 elsif k='payment' then
  if not private.has_permission(o,u,'finance.view') then raise exception 'forbidden' using errcode='42501';end if;
  select * into r from public.tenant_receipts where id=ident and unit_id=u;if r.id is null then raise exception 'not_found' using errcode='PT404';end if;
  created:=r.received_at;total:=r.amount_cents;received:=case when r.reversed_at is null then total else 0 end;current_paid:=received;current_due:=0;reversed:=r.reversed_at is not null;
  methods:=jsonb_build_array(jsonb_build_object('method',r.method,'amount_cents',r.amount_cents));
  if r.sale_id is not null then select customer_id into cid from public.tenant_sales where id=r.sale_id and unit_id=u;else select customer_id into cid from public.appointments where id=r.appointment_id and unit_id=u;end if;
  select trim(concat_ws(' ',cu.first_name,cu.last_name)) into customer from public.customers cu where cu.id=cid and cu.unit_id=u;
  items:=jsonb_build_array(jsonb_build_object('name',case when r.appointment_id is not null then 'Recebimento de serviço' else 'Recebimento de venda / mensalidade' end,'quantity',1,'price_cents',total,'total_cents',total));
 elsif k='team' then
  if not private.owner_of(o) or not private.has_permission(o,u,'finance.cost') or not private.has_permission(o,u,'commission.other') then raise exception 'forbidden' using errcode='42501';end if;
  select * into t from public.tenant_team_payments where request_id=ident and unit_id=u;if t.request_id is null then raise exception 'not_found' using errcode='PT404';end if;
  select pr.display_name into customer from public.memberships m join public.profiles pr on pr.id=m.user_id where m.id=t.professional_id and m.organization_id=o;
  created:=t.created_at;total:=t.salary_cents+t.commission_cents;received:=total;current_paid:=total;
  if t.salary_cents>0 then items:=items||jsonb_build_array(jsonb_build_object('name','Salário','quantity',1,'price_cents',t.salary_cents,'total_cents',t.salary_cents));end if;
  if t.commission_cents>0 then items:=items||jsonb_build_array(jsonb_build_object('name','Comissão','quantity',1,'price_cents',t.commission_cents,'total_cents',t.commission_cents));end if;
  methods:=jsonb_build_array(jsonb_build_object('method',t.method,'amount_cents',total));
 else raise exception 'invalid_action' using errcode='22023';end if;
 select coalesce(nullif(pp.published->>'logo_url',''),nullif(pp.draft->>'logo_url','')) into logo from public.public_pages pp where pp.unit_id=u;
 select n.number into nr from private.rc123_receipt_numbers n where n.unit_id=u and n.kind=k and n.record_id=ident;
 if nr is null then
  insert into private.rc123_receipt_numbers(unit_id,kind,record_id) values(u,k,ident) on conflict(unit_id,kind,record_id) do nothing;
  select n.number into nr from private.rc123_receipt_numbers n where n.unit_id=u and n.kind=k and n.record_id=ident;
 end if;
 result:=jsonb_build_object('number','B-'||lpad(nr::text,greatest(6,length(nr::text)),'0'),'kind',k,'shop',b.name,'logo',logo,'customer',customer,'created_at',created,'timezone',b.timezone,'items',items,'discount_cents',discount,'prior_credit_cents',credit,'total_cents',total,'received_cents',received,'current_paid_cents',current_paid,'current_due_cents',current_due,'methods',methods,'status',case when cancelled then 'Cancelado' when reversed then 'Estornado' when k in ('payment','team') or current_due=0 then 'Quitado' when current_paid>0 then 'Parcial' else 'Pendente' end);
 if k='team' then result:=result||jsonb_build_object('paid_on',t.paid_on);end if;
 return result;
end $$;
create or replace function public.barberos_receipt_details(p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.rc123_receipt_details(p)$$;
revoke all on function private.rc123_receipt_details(jsonb),public.barberos_receipt_details(jsonb) from public,anon,authenticated;
grant execute on function private.rc123_receipt_details(jsonb),public.barberos_receipt_details(jsonb) to authenticated;
-- Include the internal request key only in the authenticated owner history response, never in rendered documents.
do $$ declare ddl text; old_text text:='select t.paid_on,t.salary_cents,t.commission_cents,t.method,t.notes,pr.display_name name';new_text text:='select t.request_id,t.paid_on,t.salary_cents,t.commission_cents,t.method,t.notes,pr.display_name name';begin
 ddl:=pg_get_functiondef('private.team_payment(text,jsonb)'::regprocedure);
 if strpos(ddl,new_text)=0 then if strpos(ddl,old_text)=0 then raise exception 'unexpected_team_history';end if;execute replace(ddl,old_text,new_text);end if;
end $$;
commit;
