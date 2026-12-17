// Synthetic PostgreSQL only. No remote Auth, real accounts, mail or payments.
import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';
import { createFixture } from './runtime.mjs';
const { pg, call } = await createFixture({ accept: true });
const id = (prefix, n = 1) => prefix.padEnd(8, '0') + '-0000-0000-0000-' + String(n).padStart(12, '0');
const unit_id = id('4'),
  professional_id = id('5', 3),
  product_id = id('72'),
  customer_id = id('71'),
  service = id('6');
const rpc = (name, action, p = {}, actor = 1) =>
  call(actor, 'barberos_' + name, { action, p: { unit_id, ...p } });
const first = async (sql, ...args) => (await pg.query(sql, args)).rows[0];
const stock = async () =>
  Number((await first('select quantity from public.tenant_products where id=$1', product_id)).quantity);
const pay = (amount_cents, method = 'pix') => ({ amount_cents, method });
const receive = (p) => rpc('finance', 'receive', p);
const today = (await first("select (now() at time zone 'America/Sao_Paulo')::date::text d")).d;
const items = [{ product_id, quantity: 1 }];
let failures = 0;
async function check(label, fn) {
  try {
    await fn();
    console.log('PASS', label);
  } catch (e) {
    failures++;
    console.error('FAIL', label, e.message, e.where?.slice(0, 180) ?? '');
  }
}
await check('tenant authorization on private commands', async () => {
  for (const [domain, action] of [
    ['checkout', 'catalog'],
    ['pos', 'list'],
    ['finance', 'products'],
    ['commission', 'list'],
    ['club', 'list'],
    ['benefits', 'loyalty_manual_list'],
    ['oper', 'customers'],
    ['business', 'inventory'],
    ['pos', 'checkout_history'],
    ['business', 'notifications'],
    ['business', 'module_list'],
    ['oper', 'catalog'],
    ['oper', 'agenda'],
    ['reports', 'summary'],
    ['admin', 'team_list'],
  ]) {
    const params = domain === 'admin' ? { organization_id: id('3') } : { from: today, to: today };
    await rpc(domain, action, params);
    await assert.rejects(rpc(domain, action, params, 6), /forbidden/);
    console.log('DENIED', domain, action);
  }
});
await check(
  'mixed sale, separate commissions, split tender, replay, partial refund and product cancellation',
  async () => {
    await pg.query(
      'insert into public.staff_commission_settings(membership_id,percentage,product_percentage) values($1,40,10) on conflict(membership_id) do update set percentage=40,product_percentage=10',
      [professional_id],
    );
    const before = await stock();
    const appointment_id = id('81', 8);
    for (const status of ['in_service', 'completed'])
      await rpc('oper', 'appointment_status', { id: appointment_id, status, early_confirmed: true });
    const ap = (await rpc('checkout', 'catalog')).appointments.find((x) => x.id === appointment_id);
    assert.equal(ap.professional_id, professional_id);
    const request_id = uuid(),
      p = {
        request_id,
        appointment_id,
        professional_id,
        items,
        service_ids: [],
        discount_cents: 200,
        payment_mode: 'full',
        payments: [pay(ap.pending_cents), pay(2300, 'debito')],
      };
    const result = await rpc('checkout', 'create', p);
    assert.equal(result.received_cents, ap.pending_cents + 2300);
    assert.equal(result.pending_cents, 0);
    assert.deepEqual(await rpc('checkout', 'create', p), result);
    assert.deepEqual((await rpc('checkout', 'status', { request_id })).result, result);
    await assert.rejects(rpc('checkout', 'create', { ...p, discount_cents: 1 }), /idempotency_conflict/);
    const { sale_id } = result;
    const receiptCopy = () =>
      call(1, 'barberos_receipt_details', { p: { unit_id, kind: 'sale', id: sale_id } });
    const number = (await receiptCopy()).number;
    assert.match(number, /^B-[0-9]{6,}$/);
    assert.equal((await receiptCopy()).number, number);
    const earned = async () =>
      first(
        'select sum(amount_cents) filter(where appointment_id=$1)::int a,sum(amount_cents) filter(where sale_id=$2)::int s from public.tenant_commission_events where professional_id=$3',
        appointment_id,
        sale_id,
        professional_id,
      );
    assert.deepEqual(await earned(), { a: Math.round(ap.pending_cents * 0.4), s: 230 });
    assert.equal(await stock(), before - 1);
    const receipt = await first(
      'select id from public.tenant_receipts where appointment_id=$1 and reversed_at is null',
      appointment_id,
    );
    await rpc('finance', 'refund', { id: receipt.id, reason: 'Teste de reversão de serviço' });
    assert.deepEqual(await earned(), { a: 0, s: 230 });
    assert.equal(await stock(), before - 1);
    for (let i = 0; i < 2; i++)
      await rpc('pos', 'sale_cancel', { sale_id, reason: 'Teste de cancelamento' });
    assert.equal(await stock(), before);
    assert.deepEqual(await earned(), { a: 0, s: 0 });
  },
);
await check('partial payment, receivable, collection replay, refund and commission payout', async () => {
  const result = await rpc('checkout', 'create', {
    request_id: uuid(),
    customer_id,
    professional_id,
    items,
    service_ids: [],
    discount_cents: 0,
    payment_mode: 'partial',
    payments: [pay(700)],
  });
  assert.equal(result.pending_cents, 1800);
  const p = { ...pay(1800), request_id: uuid(), sale_id: result.sale_id };
  const a = await receive(p);
  assert.deepEqual(await receive(p), a);
  const paid = await first(
    'select sum(amount_cents)::int n from public.tenant_receipts where sale_id=$1',
    result.sale_id,
  );
  assert.equal(paid.n, 2500);
  await rpc('finance', 'refund', { id: a.id, reason: 'Teste de estorno parcial' });
  const payout = { ...pay(20), request_id: uuid(), professional_id, paid_on: today };
  await rpc('commission', 'pay', payout);
  await rpc('commission', 'pay', payout);
  assert.equal(
    (
      await first(
        'select count(*)::int n from public.tenant_commission_payouts where request_id=$1',
        payout.request_id,
      )
    ).n,
    1,
  );
});
await check('discount greater than product subtotal fails atomically', async () => {
  const before = await stock();
  await assert.rejects(
    rpc('checkout', 'create', {
      request_id: uuid(),
      customer_id,
      professional_id,
      items,
      service_ids: [service],
      discount_cents: 2600,
      payment_mode: 'full',
      payments: [pay(3900)],
    }),
    /invalid_amount/,
  );
  assert.equal(before, await stock());
});
await check('complete cash drawer, service payment, close and reconcile', async () => {
  const finance = (action, p) => rpc('finance', action, p);
  await finance('cash_mode_set', { mode: 'complete' });
  await finance('cash_open', { initial_cents: 1000 });
  const sale = await rpc('checkout', 'create', {
    request_id: uuid(),
    customer_id,
    professional_id,
    items: [],
    service_ids: [service],
    discount_cents: 0,
    payment_mode: 'full',
    payments: [pay(4000, 'dinheiro')],
  });
  assert.equal(sale.received_cents, 4000);
  await finance('cash_close', { counted_cents: 5000 });
  assert.equal(
    (
      await first(
        'select expected_cents::int n from public.tenant_cash_sessions where unit_id=$1 order by opened_at desc limit 1',
        unit_id,
      )
    ).n,
    5000,
  );
});
await check('loyalty replay and repeated redemption', async () => {
  await pg.query(
    "insert into public.tenant_loyalty_programs(unit_id,enabled,target_visits,reward_description) values($1,true,5,'Corte') on conflict(unit_id) do update set enabled=true,target_visits=5",
    [unit_id],
  );
  await rpc('benefits', 'loyalty_manual_visit', { request_id: uuid(), customer_id, delta: 5 });
  const redeem = (request_id) => rpc('benefits', 'loyalty_manual_redeem', { customer_id, request_id });
  const rid = uuid();
  assert.deepEqual(await redeem(rid), await redeem(rid));
  await assert.rejects(redeem(uuid()), /insufficient_visits/);
});
await check('club paid period, limit, idempotency, cancellation, history and expiry', async () => {
  const club = (a, p) => rpc('club', a, p);
  await club('settings', { enabled: true });
  await club('plan_save', {
    name: 'RC16',
    price_cents: 6500,
    period_days: 30,
    max_services: 1,
    max_visits: 2,
    service_ids: [service],
    weekdays: [1, 2, 3, 4, 5],
    starts: '08:00',
    ends: '18:00',
  });
  const plan_id = (await first("select id from public.tenant_club_plans where name='RC16'")).id;
  const subscribe = (starts_on) =>
    club('subscribe', { customer_id, plan_id, request_id: uuid(), starts_on });
  const { id: period_id, sale_id } = await subscribe(today);
  const use = (request_id = uuid(), period = period_id) =>
    rpc('benefits', 'club_manual_use', { period_id: period, request_id });
  await assert.rejects(use(), /unpaid_period/);
  await receive({ ...pay(6500), request_id: uuid(), sale_id });
  const rid = uuid();
  assert.equal((await use(rid)).id, (await use(rid)).id);
  await assert.rejects(use(), /usage_limit/);
  await club('cancel', { id: period_id });
  await assert.rejects(use(), /invalid_use_time/);
  assert.equal(
    (await first('select count(*)::int n from public.tenant_club_usage where period_id=$1', period_id))
      .n,
    1,
  );
  const old = await subscribe((await first('select (current_date-60)::text d')).d);
  await assert.rejects(use(uuid(), old.id), /invalid_use_time/);
});
await check('schedule block and removal in a single unit', async () => {
  const start = (
    await first(
      "select ((now() at time zone 'America/Sao_Paulo')::date+6+time '09:00') at time zone 'America/Sao_Paulo' dt",
    )
  ).dt;
  const p = {
    professional_id,
    kind: 'bloqueio',
    reason: 'RC16',
    starts_at: start.toISOString(),
    ends_at: new Date(+start + 1800000).toISOString(),
  };
  await rpc('oper', 'block_save', p);
  const block = (await rpc('oper', 'schedule_list', { professional_id })).blocks.find(
    (x) => x.reason === 'RC16',
  );
  assert.ok(block);
  await rpc('oper', 'block_delete', { professional_id, id: block.id });
  assert.ok(
    !(await rpc('oper', 'schedule_list', { professional_id })).blocks.some((x) => x.id === block.id),
  );
});
const admin = (action, p = {}) => call(5, 'barberos_admin', { action, p });
await check(
  'Super Admin creation of owner, organization, plan, subscription, trial and unit quota',
  async () => {
    await assert.rejects(call(1, 'barberos_admin', { action: 'admin_list', p: {} }), /forbidden/);
    const user_id = uuid(),
      nonce = uuid();
    await pg.query(
      "insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values($1,'qa-rc16@example.invalid',now(),$2)",
      [
        user_id,
        {
          barberos_provision_actor: id('1', 5),
          barberos_provision_kind: 'owner_create',
          barberos_provision_nonce: nonce,
        },
      ],
    );
    const { id: organization_id } = await admin('owner_create', {
      name: 'Teste local',
      organization_name: 'Teste RC16',
      phone: '62999001111',
      user_id,
      nonce,
    });
    const { published } = await first('select published from public.marketing_site');
    const price_cents = published.pricing.soloCents;
    await admin('plan_save', {
      name: 'RC16 Solo',
      months: 1,
      price_cents,
      staff_limit: 0,
      unit_limit: 1,
    });
    const plan_id = (await first("select id from public.plans where name='RC16 Solo'")).id;
    const { due_on, trial_until } = await first(
      'select ($1::date+30)::text due_on,($1::date+2)::text trial_until',
      today,
    );
    await admin('subscription_save', {
      organization_id,
      plan_id,
      starts_on: today,
      due_on,
      trial_until,
    });
    const sub = await first(
      'select (trial_until-starts_on+1) days,price_cents::int price from public.saas_subscriptions where organization_id=$1',
      organization_id,
    );
    assert.deepEqual(sub, { days: 3, price: price_cents });
    const unit = {
      organization_id,
      timezone: 'America/Sao_Paulo',
      name: 'Teste RC16',
      slug: 'teste-rc16',
    };
    await admin('unit_save', unit);
    await assert.rejects(
      admin('unit_save', { ...unit, slug: 'teste-rc16-extra' }),
      /multiunit_disabled/,
    );
    await pg.query('update public.organizations set multiunit_enabled=true where id=$1', [
      organization_id,
    ]);
    await assert.rejects(admin('unit_save', { ...unit, slug: 'teste-rc16-extra' }), /plan_limit/);
    for (const status of ['suspended', 'active']) {
      await admin('owner_edit', {
        organization_id,
        name: 'Teste local',
        organization_name: 'Teste RC16',
        phone: '62999001111',
        status,
      });
      assert.equal(
        (await first('select status from public.organizations where id=$1', organization_id)).status,
        status,
      );
    }
  },
);
await check('staff quota, expiry and manual suspension policy', async () => {
  const organization_id = id('3');
  await pg.query(
    'update public.saas_subscriptions set staff_limit=2, starts_on=current_date-40,trial_until=current_date-38,due_on=current_date-10 where organization_id=$1',
    [organization_id],
  );
  await rpc('checkout', 'catalog');
  const preflight = () =>
    call(1, 'barberos_admin', { action: 'staff_preflight', p: { organization_id } });
  await assert.rejects(preflight(), /plan_limit/);
  await pg.query('update public.saas_subscriptions set staff_limit=3 where organization_id=$1', [
    organization_id,
  ]);
  await preflight();
});
await pg.close();
if (failures) process.exitCode = 1;
