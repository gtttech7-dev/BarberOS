import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareExpense,cashResult,stockMovementLabel,stockMovementDetail,demandRate} from '../../shared/rc15-finance.ts';
import {businessDay} from '../../shared/dates.ts';

test('RC15 paid expense defaults to unit day and explicitly records a reference date',()=>{
 const p=prepareExpense({payment_state:'paid',amount_cents:12500},'2026-12-11');
 assert.equal(p.paid_on,'2026-12-11');assert.equal(p.due_on,'2026-12-11');assert.equal(p.due_is_reference,true);
});
test('RC15 paid expense preserves historical payment and an optional different due date',()=>{
 const p=prepareExpense({payment_state:'paid',due_on:'2026-12-20',paid_on:'2026-12-09',payment_method:'pix'},'2026-12-11');
 assert.equal(p.paid_on,'2026-12-09');assert.equal(p.due_on,'2026-12-20');assert.equal(p.due_is_reference,false);assert.equal(p.payment_method,'pix');
});
test('RC15 pending expense requires due date and never submits a stale hidden payment field',()=>{
 assert.throws(()=>prepareExpense({payment_state:'pending'},'2026-12-11'),/vencimento/);
 const p=prepareExpense({payment_state:'pending',due_on:'2026-12-15',paid_on:'2026-12-11',payment_method:'dinheiro'},'2026-12-11');
 assert.equal(p.paid_on,null);assert.equal(p.payment_method,null);assert.equal(p.due_is_reference,false);
});
test('RC15 invalid and future payment dates rejected; leap day valid',()=>{
 for(const date of ['2026-12-12','2026-02-30','11/12/2026'])assert.throws(()=>prepareExpense({payment_state:'paid',paid_on:date},'2026-12-11'));
 assert.equal(prepareExpense({payment_state:'paid',paid_on:'2024-02-29'},'2026-12-11').paid_on,'2024-02-29');
 assert.throws(()=>prepareExpense({payment_state:'other'},'2026-12-11'));
});
test('RC15 default expense day follows unit timezone at UTC midnight',()=>{
 const now=new Date('2026-12-12T01:00:00Z');const local=businessDay('America/Sao_Paulo',now);
 assert.equal(local,'2026-12-11');assert.equal(prepareExpense({payment_state:'paid'},local).paid_on,'2026-12-11');
});
test('RC15 cash result excludes generated revenue and avoids double-counting commission expense',()=>{
 assert.equal(cashResult({can_profit:true,received:10000,expenses:2500,commissions_paid:2000,revenue_cents:19000}),5500);
 assert.equal(cashResult({can_profit:true,received:1000,expenses:3000,commissions_paid:0}),-2000);
 assert.equal(cashResult({can_profit:false,received:10000,expenses:null,commissions_paid:null}),null);
 assert.equal(cashResult({can_profit:true,received:10000,expenses:0,commissions_paid:null}),null);
});
test('RC15 stock labels hide internal identifiers while preserving plain manual details',()=>{
 const id='fbbcce2f-e1f8-4d0f-a000-123456789012';
 assert.equal(stockMovementLabel('Venda '+id,-1),'Venda de produto');
 assert.equal(stockMovementLabel('Transferência '+id),'Transferência entre unidades');
 assert.equal(stockMovementLabel('Estoque inicial',1),'Estoque inicial');
 assert.equal(stockMovementLabel('Consumo interno — teste'),'Consumo interno');
 assert.equal(stockMovementLabel('Perda — frasco quebrado'),'Perda ou avaria');
 assert.equal(stockMovementDetail('Perda — frasco quebrado'),'frasco quebrado');
 assert.equal(stockMovementDetail('Venda '+id),'');
 assert.equal(stockMovementLabel(id,-1),'Saída de estoque');
});
test('RC15 demand rate has no fabricated percentage without denominator',()=>{
 assert.equal(demandRate(0,0),'—');assert.equal(demandRate(1,4),'25%');
});
