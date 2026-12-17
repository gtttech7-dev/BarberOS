-- Consulta de diagnóstico, sem alterações nem dados pessoais. Executar com autorização no SQL Editor.
begin read only;
with reconciled as (
 select c.id,c.result->>'total_cents' as checkout_total,c.result->>'received_cents' as checkout_received,
 a.price_cents as service_cents,s.total_cents as product_cents,
 (select coalesce(sum(r.amount_cents),0) from public.tenant_receipts r where r.unit_id=c.unit_id and r.appointment_id=c.appointment_id and r.reversed_at is null) service_received,
 (select coalesce(sum(r.amount_cents),0) from public.tenant_receipts r where r.unit_id=c.unit_id and r.sale_id=c.sale_id and r.reversed_at is null) product_received,
 (select coalesce(sum(sm.delta),0) from public.tenant_stock_moves sm where sm.unit_id=c.unit_id and sm.reason='Venda '||c.sale_id::text) stock_delta
 from public.tenant_checkouts c left join public.appointments a on a.id=c.appointment_id and a.unit_id=c.unit_id left join public.tenant_sales s on s.id=c.sale_id and s.unit_id=c.unit_id
) select count(*) as checkouts, count(*) filter(where checkout_total='8000' and checkout_received='8000' and service_cents=2000 and product_cents=6000 and service_received=2000 and product_received=6000) verified_mixed, count(*) filter(where checkout_total='8000' and checkout_received='8000' and service_received=2000 and product_received=6000 and stock_delta=-2) verified_mixed_stock from reconciled;
-- Valores atuais podem diferir da foto do checkout original devido a pagamentos posteriores e estornos.
select case when appointment_id is not null then 'servico' when sale_id is not null then 'venda_ou_mensalidade' else 'outro' end as origem,count(*) as registros,sum(amount_cents) filter(where reversed_at is null) as total_ativo_centavos from public.tenant_receipts group by 1;
rollback;
