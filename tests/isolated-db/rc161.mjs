import { createFixture } from './runtime.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const { pg, transaction, claimsFor, call, relogin } = await createFixture({ accept: true });
const row = async (sql, ...args) => (await pg.query(sql, args)).rows[0];
const id = (prefix, n = 1) => prefix.padEnd(8, '0') + '-0000-0000-0000-' + String(n).padStart(12, '0');
const live = async (c) =>
  transaction(
    'authenticated',
    c,
    async (db) => (await db.query('select private.live_session() ok')).rows[0].ok,
  );
const actor = claimsFor(3).sub;
try {
  const bind = async (offset) => {
    const c = { ...claimsFor(3), session_id: randomUUID() };
    await pg.query(
      "insert into auth.sessions(id,user_id,created_at) values($1,$2,'2030-01-01 00:00Z'::timestamptz+$3::int*interval '1 microsecond')",
      [c.session_id, actor, offset],
    );
    return c;
  };
  for (let i = 0; i < 100; i++) {
    const previous = [];
    for (const offset of [-1, 0, 1]) {
      const c = await bind(offset);
      assert.equal(await live(c), true);
      previous.push(c);
    }
    await pg.query('update auth.users set email=$1 where id=$2', [
      'updated' + i + '@example.invalid',
      actor,
    ]);
    for (const c of previous) assert.equal(await live(c), false);
    // Freeze the audit timestamp exactly at the central session, including
    // a repeated write at the same instant. No sleeps or scheduler assumptions.
    await pg.query("update public.profiles set sessions_valid_after='2030-01-01 00:00Z' where id=$1", [
      actor,
    ]);
    const equal = await bind(0);
    assert.equal(await live(equal), true);
    await pg.query('update public.profiles set sessions_valid_after=sessions_valid_after where id=$1', [
      actor,
    ]);
    for (const c of [...previous, equal]) assert.equal(await live(c), false);
    for (const offset of [-1, 0, 1]) assert.equal(await live(await bind(offset)), true);
  }
  console.log('PASS 100/100 email, repeated equal cutoff, prior and new sessions -1/0/+1 us');
  for (const [label, sql] of [
    ['password', "update auth.users set encrypted_password='hash-fixture' where id='" + actor + "'"],
    [
      'ban',
      "update auth.users set banned_until=now()+interval '1 hour' where id='" +
        actor +
        "';update auth.users set banned_until=null where id='" +
        actor +
        "'",
    ],
    ...['suspended', 'archived'].map((s) => [
      s,
      "update public.memberships set status='" +
        s +
        "' where user_id='" +
        actor +
        "'; update public.memberships set status='active' where user_id='" +
        actor +
        "'",
    ]),
    [
      'unit',
      "update public.unit_memberships set status='suspended' where membership_id='" +
        id('5', 3) +
        "';update public.unit_memberships set status='active' where membership_id='" +
        id('5', 3) +
        "'",
    ],
    [
      'permission',
      "update public.permission_overrides set allowed=not allowed where membership_id='" +
        id('5', 3) +
        "'",
    ],
    [
      'organization',
      "update public.organizations set status='suspended' where id='" +
        id('3') +
        "';update public.organizations set status='active' where id='" +
        id('3') +
        "'",
    ],
  ]) {
    await relogin(3);
    const old = claimsFor(3);
    assert.equal(await live(old), true);
    await pg.exec(sql);
    assert.equal(await live(old), false);
    assert.equal(await live(claimsFor(6)), true);
    await relogin(3);
    assert.equal(await live(claimsFor(3)), true);
    console.log('PASS revocation and new login:', label);
  }
  await relogin(1);
  const professional_id = id('5', 3),
    product_id = id('72'),
    unit_id = id('4');
  await pg.query('update public.tenant_products set price_cents=1000 where id=$1', [product_id]);
  await pg.query(
    'insert into public.staff_commission_settings(membership_id,percentage,product_percentage) values($1,40,10) on conflict(membership_id) do update set percentage=40,product_percentage=10',
    [professional_id],
  );
  const create = (p, n = 1) => call(n, 'barberos_checkout', { action: 'create', p });
  const request_id = randomUUID();
  const sale = {
    unit_id,
    professional_id,
    request_id,
    items: [{ product_id, quantity: 1 }],
    customer_id: id('71'),
    service_ids: [id('6', 2)],
    payment_mode: 'full',
    payments: [{ method: 'pix', amount_cents: 3300 }],
    discount_cents: 200,
  };
  const snapshot = () =>
    row(
      `select quantity::int stock,
   (select count(*)::int from public.tenant_sales) sales,
   (select count(*)::int from public.tenant_checkouts) checkouts,
   (select count(*)::int from public.tenant_stock_moves) moves,
   (select count(*)::int from public.tenant_receipts) receipts,
   (select count(*)::int from public.appointments) appointments,
   (select count(*)::int from public.tenant_commission_events) commissions
    from public.tenant_products where id=$1`,
      product_id,
    );
  const before = await snapshot();
  const policy =
    await row(`select count(*)::int tables,count(*) filter(where relrowsecurity)::int protected
     from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p')`);
  assert.equal(policy.tables, policy.protected);
  console.log(
    'PASS RLS',
    policy,
    await row(
      "select count(*)::int rpc from pg_proc where pronamespace='public'::regnamespace and proname like 'barberos_%'",
    ),
  );
  const customer = async () =>
    row(
      'select count(*)::int n, max(first_name) as name from public.customers where unit_id=$1',
      unit_id,
    );
  const original = await customer();
  for (const n of [5, 6]) {
    for (const action of ['customer_save', 'appointment_status']) {
      await assert.rejects(
        call(n, 'barberos_oper', {
          action,
          p: {
            unit_id,
            id: action === 'customer_save' ? id('71') : id('81', 8),
            first_name: 'Proibido',
            status: 'cancelled',
          },
        }),
        /forbidden/,
      );
    }
    await assert.rejects(
      call(n, 'barberos_oper', {
        action: 'customer_save',
        p: { unit_id, first_name: 'Proibido', phone: '62990000004' },
      }),
      /forbidden/,
    );
    await assert.rejects(
      transaction('authenticated', claimsFor(n), (db) =>
        db.query('delete from public.customers where unit_id=$1', [unit_id]),
      ),
      (e) => e.code === '42501',
    );
    assert.deepEqual(await customer(), original);
  }
  console.log('PASS unrelated owner and platform admin cannot write tenant A');

  await assert.rejects(create(sale, 6), /forbidden/);
  for (const service_ids of [[], sale.service_ids]) {
    for (const discount_cents of [-1, 1200, 1001, 0.25, 'inválido', null, false, '200', {}, 1e15]) {
      for (let i = 0; i < 2; i++)
        await assert.rejects(create({ ...sale, service_ids, discount_cents }), /invalid_amount/);
      assert.deepEqual(await snapshot(), before);
    }
  }
  for (const discount_cents of [-1, 1200, null, 0.5, '10']) {
    await assert.rejects(
      call(1, 'barberos_pos', { action: 'create', p: { ...sale, discount_cents } }),
      /invalid_amount/,
    );
    assert.deepEqual(await snapshot(), before);
  }
  console.log(
    'PASS 45 invalid discount attempts with unchanged stock, sales, commissions, appointments, receipts and checkouts',
  );
  const result = await create(sale);
  assert.deepEqual(await create(sale), result);
  assert.equal(result.received_cents, 3300);
  assert.equal(result.pending_cents, 0);
  const after = await snapshot();
  assert.equal(after.moves, before.moves + 1);
  assert.equal(after.stock, before.stock - 1);
  assert.equal(after.sales, before.sales + 1);
  assert.equal(after.checkouts, before.checkouts + 1);
  const earned = await row(
    `select sum(amount_cents) filter(where e.appointment_id=c.appointment_id)::int service,
   sum(amount_cents) filter(where e.sale_id=c.sale_id)::int product,sum(amount_cents)::int total
   from public.tenant_commission_events e join public.tenant_checkouts c
   on (e.appointment_id=c.appointment_id or e.sale_id=c.sale_id)
   where c.request_id=$1 and e.professional_id=$2`,
    request_id,
    professional_id,
  );
  assert.deepEqual(earned, { service: 1000, product: 80, total: 1080 });
  console.log('PASS checkout 3300 cents, commissions', earned, 'stock', before.stock, after.stock);
  const free = await create({
    ...sale,
    request_id: randomUUID(),
    discount_cents: 1000,
    payments: [{ method: 'pix', amount_cents: 2500 }],
  });
  assert.equal(free.received_cents, 2500);
  assert.equal(free.pending_cents, 0);
  console.log('PASS full product discount');
  await pg.query('delete from public.unit_memberships where membership_id=$1 and unit_id=$2', [
    id('5', 3),
    unit_id,
  ]);
  assert.equal(await live(claimsFor(3)), false);
  assert.equal(await live(claimsFor(6)), true);
  console.log('PASS unit unlink');
  const former = claimsFor(9);
  await pg.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,'remove@example.invalid',now())",
    [former.sub],
  );
  await pg.query("insert into public.profiles(id,display_name) values($1,'Remoção')", [former.sub]);
  await pg.query(
    "insert into public.memberships(id,user_id,organization_id,role) values($1,$2,$3,'barber')",
    [id('5', 9), former.sub, id('3', 2)],
  );
  await pg.query('insert into auth.sessions(id,user_id) values($1,$2)', [
    former.session_id,
    former.sub,
  ]);
  assert.equal(await live(former), true);
  await pg.query('delete from public.memberships where id=$1', [id('5', 9)]);
  assert.equal(await live(former), false);
  console.log('PASS membership removal');
  const admin = claimsFor(5);
  await pg.query('select private.rc161_revoke($1)', [admin.sub]);
  assert.equal(await live(admin), false);
  await assert.rejects(
    transaction('authenticated', claimsFor(1), (db) =>
      db.query('select private.rc161_revoke($1)', [admin.sub]),
    ),
    (e) => e.code === '42501',
  );
  console.log('PASS administrator revocation and restricted grants');
  const other = id('5', 2);
  await pg.query(
    'insert into public.staff_commission_settings(membership_id,percentage,product_percentage) values($1,20,5) on conflict(membership_id) do update set percentage=20,product_percentage=5',
    [other],
  );
  const alternate = await create({ ...sale, professional_id: other, request_id: randomUUID() });
  const split = await row(
    'select sum(amount_cents)::int total from public.tenant_commission_events where sale_id=$1 and professional_id=$2',
    alternate.sale_id,
    other,
  );
  assert.equal(split.total, 40);
  console.log('PASS distinct professional product rule');
} catch (e) {
  console.error('FAIL', e.message, e.where, e.stack.split('\n').slice(1, 5));
  process.exitCode = 1;
} finally {
  await pg.close();
}
