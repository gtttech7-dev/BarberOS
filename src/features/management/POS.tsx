import { productDiscount } from '../../../shared/rc16';
import { clubCoverage } from '../../../shared/rc151';
import { safeTimezone } from '../../../shared/dates';
import { readPosDraft, writePosDraft, clearPosDraft } from '../../lib/pos-draft';
import { ApiError } from '../../lib/api';
import { inventoryQuantity, fractionalMeasure } from '../../../shared/rc121';
import { ManualSale } from './ManualSale';
import { Modal } from '../../components/ui/Modal';
import {
  ShoppingCart,
  Scissors,
  Package,
  Search,
  Plus,
  Minus,
  Trash2,
  ReceiptText,
  History,
  ArrowRight,
} from 'lucide-react';
import { resolvePayments, type PaymentMode } from '../../../shared/payment-selection';
import { PaymentChoice } from './PaymentChoice';
import { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useUnit, UnitSelector } from './unit';
import { useAuth } from '../auth/session';
import { can } from '../../../shared/permissions';

import { Panel, Button, Empty, Alert } from '../../components/ui';
import {
  Heading,
  Table,
  QueryState,
  Form,
  cmd,
  useQuery,
  str,
  num,
  money,
  rows,
  dateTime,
  type Row,
} from './common';
import { ReceiptPreview } from './ReceiptActions';
const paymentMethods = [
  { value: 'pix', label: 'PIX' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'credito', label: 'Crédito' },
  { value: 'debito', label: 'Débito' },
  { value: 'transferencia', label: 'Transferência' },
];
type Payment = { key: string; method: string; amount: string };
export function POS() {
  const { id } = useUnit();
  const [params] = useSearchParams();
  return id ? (
    <Inner key={id + '|' + (params.get('appointment') ?? '')} />
  ) : (
    <Panel title="Vendas">
      <UnitSelector />
      <Empty>Selecione uma unidade.</Empty>
    </Panel>
  );
}
function Inner() {
  const [params] = useSearchParams();
  const { id, unit } = useUnit();
  const { session } = useAuth();
  const c = session!.context;
  const draftScope = c.user.id + '|' + (c.organization?.id ?? '') + '|' + id;
  const previous = readPosDraft(draftScope);
  const target = params.get('appointment');
  // Nunca substituir uma tentativa financeira de resultado ainda desconhecido.
  const draft = previous?.pending || !target || previous?.appointment === target ? previous : undefined;
  const allowed = (p: string) => !!c.membership && can(c.membership.role, p, c.overrides, id);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(draft?.paymentMode ?? 'full'),
    [paymentMethod, setPaymentMethod] = useState(draft?.paymentMethod ?? ''),
    [partialAmount, setPartialAmount] = useState(draft?.partialAmount ?? '');
  const saving = useRef(false);
  const [confirmation, setConfirmation] = useState(false);
  const [view, setView] = useState<'sale' | 'history'>(allowed('sales.manage') ? 'sale' : 'history');
  const catalog = useQuery<Row>('checkout', 'catalog', { unit_id: id }, allowed('sales.manage'));
  const history = useQuery<Row[]>(
    'pos',
    'list',
    { unit_id: id },
    view === 'history' && allowed('sales.view'),
  );
  const checkouts = useQuery<Row[]>(
    'pos',
    'checkout_history',
    { unit_id: id },
    view === 'history' && allowed('sales.view'),
  );
  const customers = useQuery<Row>('oper', 'customers', { unit_id: id }, allowed('customers.view'));
  const [search, setSearch] = useState(''),
    [cart, setCart] = useState<Record<string, string>>(draft?.cart ?? {}),
    [serviceIds, setServiceIds] = useState<string[]>(draft?.serviceIds ?? []),
    [filter, setFilter] = useState('all'),
    [cashTender, setCashTender] = useState(draft?.cashTender ?? ''),
    [customer, setCustomer] = useState(params.get('customer') ?? draft?.customer ?? ''),
    [appointment, setAppointment] = useState(
      draft?.pending ? draft.appointment : (target ?? draft?.appointment ?? ''),
    ),
    [seller, setProfessional] = useState(
      draft?.appointment ? (c.membership?.id ?? '') : (draft?.professional ?? c.membership?.id ?? ''),
    ),
    [discount, setDiscount] = useState(draft?.discount ?? ''),
    [payments, setPayments] = useState<Payment[]>(draft?.payments ?? []),
    [rid, setRid] = useState(() => draft?.rid ?? crypto.randomUUID()),
    [clubPeriod, setClubPeriod] = useState(draft?.clubPeriod ?? ''),
    [pending, setPending] = useState<Row | null>(draft?.pending ?? null),
    [payRid, setPayRid] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [receive, setReceive] = useState<Row | null>(null),
    [receipt, setReceipt] = useState<Row | null>(null),
    [cancelSale, setCancelSale] = useState<Row | null>(null);
  const products = rows(catalog.data, 'products');
  const services = rows(catalog.data, 'services');
  const assignments = rows(catalog.data, 'assignments');
  const servicesTotal = services
    .filter((s) => serviceIds.includes(str(s, 'id')))
    .reduce((sum, s) => sum + num(s, 'price_cents'), 0);
  const ap = rows(catalog.data, 'appointments').find((r) => r.id === appointment);
  const productTotal = Object.entries(cart).reduce(
    (sum, [k, v]) =>
      sum + Math.round(Number(v || 0) * num(products.find((p) => p.id === k) ?? {}, 'price_cents')),
    0,
  );
  const { value: discountValue, error: discountError } = productDiscount(
    allowed('discount.apply') ? discount : '',
    productTotal,
  );
  const professional = appointment ? str(ap ?? {}, 'professional_id') : seller;
  const quantityError = Object.entries(cart).reduce((error, [key, raw]) => {
    if (error || !raw || raw === '0') return error;
    const product = products.find((p) => p.id === key);
    if (!product) return 'Produto indisponível. Confira o carrinho.';
    try {
      const count = inventoryQuantity(raw, product.measure);
      return count > num(product, 'quantity') ? 'A quantidade excede o estoque disponível.' : '';
    } catch (e) {
      return e instanceof Error ? e.message : 'Quantidade inválida.';
    }
  }, '');
  const cartError =
    quantityError ||
    discountError ||
    (appointment && catalog.data && !ap ? 'Atendimento indisponível. Consulte as pendências.' : '');
  const benefitCustomer = appointment ? str(ap ?? {}, 'customer_id') : customer;
  const benefitItems = appointment
    ? ap?.club_eligible
      ? rows(ap, 'services')
      : []
    : services.filter((s) => serviceIds.includes(str(s, 'id')));
  const club = useQuery<Row[]>(
    'benefits',
    'club_options',
    { unit_id: id, customer_id: benefitCustomer },
    allowed('club.manage') && !!benefitCustomer && benefitItems.length > 0,
  );
  const coverageStart = appointment ? new Date(str(ap ?? {}, 'starts_at')) : new Date();
  const coverageEnd = appointment ? new Date(str(ap ?? {}, 'ends_at')) : coverageStart;
  const eligiblePlans = (club.data ?? [])
    .map((p) => ({
      p,
      coverage: clubCoverage(p, benefitItems, coverageStart, coverageEnd, safeTimezone(unit?.timezone)),
    }))
    .filter((x) => x.coverage > 0);
  const selectedBenefit = eligiblePlans.find((x) => x.p.id === clubPeriod);
  const coverage = selectedBenefit?.coverage ?? 0;
  const total =
    num(ap ?? {}, 'pending_cents') +
    servicesTotal +
    (quantityError ? 0 : productTotal - discountValue) -
    coverage;
  useEffect(() => {
    if (club.data && !selectedBenefit && clubPeriod) setClubPeriod('');
  }, [club.data, selectedBenefit, clubPeriod]);
  useEffect(() => {
    writePosDraft(draftScope, {
      cart,
      serviceIds,
      customer,
      appointment,
      professional,
      discount,
      paymentMode,
      paymentMethod,
      partialAmount,
      payments,
      cashTender,
      clubPeriod,
      rid,
      pending,
    });
  }, [
    draftScope,
    cart,
    serviceIds,
    customer,
    appointment,
    professional,
    discount,
    paymentMode,
    paymentMethod,
    partialAmount,
    payments,
    cashTender,
    clubPeriod,
    rid,
    pending,
  ]);
  const cartProducts = products.filter((p) => Object.hasOwn(cart, str(p, 'id')));
  const cartServices = services.filter((s) => serviceIds.includes(str(s, 'id')));
  const matchingProducts = products.filter((p) =>
    [p.name, p.sku, p.category].some((v) =>
      String(v ?? '')
        .toLocaleLowerCase('pt-BR')
        .includes(search.toLocaleLowerCase('pt-BR')),
    ),
  );
  const matchingServices = services.filter(
    (s) =>
      str(s, 'name').toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')) ||
      serviceIds.includes(str(s, 'id')),
  );
  const reload = () => {
    history.reload();
    checkouts.reload();
    catalog.reload();
  };
  function completed(result: Row) {
    setPending(null);
    clearPosDraft();
    setConfirmation(false);
    setNotice(
      'Operação registrada · recebido ' +
        money(result.received_cents) +
        ' · saldo ' +
        money(result.pending_cents),
    );
    setCart({});
    setServiceIds([]);
    setCashTender('');
    setDiscount('');
    setPayments([]);
    setPaymentMode('full');
    setPaymentMethod('');
    setPartialAmount('');
    setAppointment('');
    setCustomer('');
    setProfessional(c.membership?.id ?? '');
    setClubPeriod('');
    setRid(crypto.randomUUID());
    reload();
  }
  async function save() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (pending) {
        const status = await cmd<Row>('checkout', 'status', {
          unit_id: id,
          request_id: pending.request_id,
        });
        if (status.found) {
          completed(status.result as Row);
          return;
        }
        completed(await cmd<Row>('checkout', 'create', pending));
        return;
      }
      if (cartError) throw Error(cartError);
      if (clubPeriod && (!selectedBenefit || club.loading || club.error))
        throw Error('Confirme novamente o benefício da assinatura.');
      if (appointment && !ap)
        throw Error(
          'Este atendimento não tem saldo disponível para este carrinho. Consulte Pendências no financeiro.',
        );
      const items = Object.entries(cart)
        .filter(([, v]) => v !== '' && Number(v) !== 0)
        .map(([product_id, quantity]) => {
          const product = products.find((p) => p.id === product_id);
          if (!product) throw Error('Produto não encontrado.');
          const n = inventoryQuantity(quantity, product.measure);
          if (n <= 0 || n > num(product, 'quantity'))
            throw Error('Confira a quantidade e o estoque disponível.');
          return { product_id, quantity: n };
        });
      if (!items.length && !appointment && !serviceIds.length)
        throw Error('Adicione serviços ou produtos ao carrinho.');
      if (serviceIds.length && !professional)
        throw Error('Escolha o profissional responsável pelos serviços.');
      if (
        serviceIds.some(
          (s) =>
            assignments.some((a) => a.professional_id === professional) &&
            !assignments.some((a) => a.professional_id === professional && a.service_id === s),
        )
      )
        throw Error(
          'O profissional não está habilitado para todos os serviços. Configure os vínculos ou escolha outro profissional.',
        );
      const resolved = allowed('payments.receive')
        ? resolvePayments(total, paymentMode, paymentMethod, partialAmount, payments)
        : resolvePayments(total, 'pending', '', '', []);
      const paid = resolved.reduce((s, p) => s + p.amount_cents, 0);
      if (paid > total) throw Error('O valor recebido excede o total. Use o cálculo de troco.');
      if (paid < total && !customer && !ap?.customer_id)
        throw Error('Identifique um cliente para registrar saldo devedor.');
      const discount_cents = discountValue;
      const payload = {
        unit_id: id,
        request_id: rid,
        appointment_id: appointment || null,
        professional_id: professional || null,
        customer_id: appointment ? null : customer || null,
        items,
        service_ids: serviceIds,
        club_period_id: clubPeriod || null,
        discount_cents,
        payment_mode: allowed('payments.receive') ? paymentMode : 'pending',
        payments: resolved,
      };
      setPending(payload);
      writePosDraft(draftScope, {
        cart,
        serviceIds,
        customer,
        appointment,
        professional,
        discount,
        paymentMode,
        paymentMethod,
        partialAmount,
        payments,
        cashTender,
        clubPeriod,
        rid,
        pending: payload,
      });
      completed(await cmd<Row>('checkout', 'create', payload));
    } catch (e) {
      if (
        e instanceof ApiError &&
        e.status >= 400 &&
        e.status < 500 &&
        ![401, 403, 409, 428, 429].includes(e.status)
      ) {
        setPending(null);
        setError(e.message);
      } else {
        setError(
          (e instanceof Error ? e.message : 'Falha.') +
            ' Se o envio foi interrompido, verifique o registro antes de repetir.',
        );
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  if (pending)
    return (
      <Panel title="Verificar operação interrompida">
        <p>
          O carrinho foi preservado em memória. Consulte o registro pelo identificador original; se não
          existir, a mesma solicitação poderá ser reenviada com proteção contra duplicidade.
        </p>
        {error && <Alert>{error}</Alert>}
        <Button disabled={busy} onClick={() => void save()}>
          {busy ? 'Verificando…' : 'Verificar e concluir a operação'}
        </Button>
      </Panel>
    );
  return (
    <div className="pos-page">
      <Heading title="Vendas" description="Serviços, produtos e recebimentos em um só lugar.">
        <div className="inline-actions">
          <ManualSale after={reload} />
          <Link to="/app/agenda?tab=attendance" className="btn secondary">
            Novo atendimento <ArrowRight size={15} />
          </Link>
        </div>
      </Heading>
      <div className="pos-view-tabs" role="group" aria-label="Área de vendas">
        {allowed('sales.manage') && (
          <Button
            type="button"
            className={view === 'sale' ? '' : 'secondary'}
            aria-pressed={view === 'sale'}
            onClick={() => setView('sale')}
          >
            <ShoppingCart size={17} /> Nova venda
          </Button>
        )}
        {allowed('sales.view') && (
          <Button
            type="button"
            className={view === 'history' ? '' : 'secondary'}
            aria-pressed={view === 'history'}
            disabled={busy}
            onClick={() => setView('history')}
          >
            <History size={17} /> Histórico
          </Button>
        )}
      </div>
      {view === 'sale' && <QueryState {...catalog} />}{' '}
      {view === 'sale' && allowed('sales.manage') && (
        <form
          className="pos-layout"
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault();
            if (!cartError && !busy && catalog.data && total >= 0) setConfirmation(true);
          }}
        >
          <section className="panel pos-catalog">
            <header className="pos-section-heading">
              <span className="pos-section-icon">
                <ShoppingCart size={20} />
              </span>
              <div>
                <h2>Catálogo</h2>
                <p className="muted">Escolha os itens da venda.</p>
              </div>
            </header>
            {appointment && allowed('payments.receive') && (
              <label>
                Atendimento selecionado
                <select
                  value={appointment}
                  onChange={(e) => {
                    setAppointment(e.target.value);
                    setServiceIds([]);
                  }}
                >
                  <option value="">Venda avulsa (serviços ou produtos)</option>
                  {rows(catalog.data, 'appointments').map((r) => (
                    <option key={str(r, 'id')} value={str(r, 'id')}>
                      {dateTime(r.starts_at, unit?.timezone)} ·{' '}
                      {rows(r, 'services')
                        .map((s) => s.name)
                        .join(' + ')}{' '}
                      · {money(r.pending_cents)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {ap && (
              <div className="subpanel">
                <strong>Serviços do atendimento</strong>
                {rows(ap, 'services').map((r, i) => (
                  <p key={i}>
                    {str(r, 'name')} · {money(r.price_cents)}
                  </p>
                ))}
                <p>
                  Saldo a receber: <b>{money(ap.pending_cents)}</b>
                </p>
              </div>
            )}
            <label className="pos-search">
              Buscar no catálogo
              <span>
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nome ou código"
                />
              </span>
            </label>
            <a
              href="#pos-checkout"
              className="pos-jump btn secondary"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById('pos-checkout')
                  ?.scrollIntoView({ block: 'start', behavior: 'auto' });
              }}
            >
              Ver carrinho · {money(total)} <ArrowRight size={16} />
            </a>
            <div className="pos-filter" role="group" aria-label="Filtrar catálogo">
              {[
                ['all', 'Tudo'],
                ['services', 'Serviços'],
                ['products', 'Produtos'],
              ].map(([v, l]) => (
                <Button
                  key={v}
                  type="button"
                  aria-pressed={filter === v}
                  className={filter === v ? '' : 'secondary'}
                  onClick={() => setFilter(v!)}
                >
                  {l}
                </Button>
              ))}
            </div>
            {filter !== 'products' && !appointment && allowed('payments.receive') && (
              <div className="pos-catalog-group">
                <h3>
                  <Scissors size={17} /> Serviços <small>{matchingServices.length}</small>
                </h3>
                <p className="muted">Serviços já realizados. Para reservar, use a agenda.</p>
                <div className="pos-card-grid">
                  {matchingServices.map((s) => (
                    <button
                      type="button"
                      key={str(s, 'id')}
                      className={'pos-service ' + (serviceIds.includes(str(s, 'id')) ? 'selected' : '')}
                      aria-pressed={serviceIds.includes(str(s, 'id'))}
                      disabled={
                        !!professional &&
                        !serviceIds.includes(str(s, 'id')) &&
                        assignments.some((a) => a.professional_id === professional) &&
                        !assignments.some(
                          (a) => a.professional_id === professional && a.service_id === s.id,
                        )
                      }
                      onClick={() =>
                        setServiceIds((old) =>
                          old.includes(str(s, 'id'))
                            ? old.filter((x) => x !== s.id)
                            : [...old, str(s, 'id')],
                        )
                      }
                    >
                      <span className="pos-item-symbol">
                        <Scissors size={19} />
                      </span>
                      <span className="pos-item-name">{str(s, 'name')}</span>
                      <strong>{money(s.price_cents)}</strong>
                      <span className="pos-item-action">
                        {serviceIds.includes(str(s, 'id')) ? <Minus size={17} /> : <Plus size={17} />}
                      </span>
                    </button>
                  ))}
                  {!matchingServices.length && <Empty>Nenhum serviço encontrado.</Empty>}
                </div>
              </div>
            )}
            {filter !== 'services' && (
              <div className="pos-catalog-group">
                <h3>
                  <Package size={17} /> Produtos <small>{matchingProducts.length}</small>
                </h3>
                <div className="pos-card-grid">
                  {matchingProducts.map((p) => (
                    <button
                      key={str(p, 'id')}
                      type="button"
                      className={'pos-item ' + (Number(cart[str(p, 'id')]) > 0 ? 'selected' : '')}
                      disabled={num(p, 'quantity') <= Number(cart[str(p, 'id')] || 0)}
                      onClick={() =>
                        setCart((old) => ({
                          ...old,
                          [str(p, 'id')]: String(
                            Math.min(num(p, 'quantity'), Number(old[str(p, 'id')] || 0) + 1),
                          ),
                        }))
                      }
                    >
                      <span className="pos-item-symbol">
                        <Package size={19} />
                      </span>
                      <span className="pos-item-name">{str(p, 'name')}</span>
                      <small className="muted">{str(p, 'quantity')} em estoque</small>
                      <strong>{money(p.price_cents)}</strong>
                      <span className="pos-item-action">
                        <Plus size={17} />
                      </span>
                    </button>
                  ))}
                  {!matchingProducts.length && <Empty>Nenhum produto encontrado.</Empty>}
                </div>
              </div>
            )}
          </section>
          <section className="panel pos-checkout" id="pos-checkout">
            <header className="pos-section-heading">
              <span className="pos-section-icon">
                <ReceiptText size={20} />
              </span>
              <div>
                <h2>Seu carrinho</h2>
                <p className="muted">Confira os itens e finalize a operação.</p>
              </div>
            </header>
            <div className="pos-cart-list">
              {!cartProducts.length && !cartServices.length && !ap && (
                <Empty>Adicione um serviço ou produto.</Empty>
              )}
              {ap && (
                <div className="pos-cart-row">
                  <span>
                    <strong>Atendimento selecionado</strong>
                    <small>Saldo a receber</small>
                  </span>
                  <b>{money(ap.pending_cents)}</b>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Retirar atendimento"
                    onClick={() => setAppointment('')}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
              {cartServices.map((s) => (
                <div className="pos-cart-row" key={str(s, 'id')}>
                  <span>
                    <strong>{str(s, 'name')}</strong>
                    <small>Serviço</small>
                  </span>
                  <b>{money(s.price_cents)}</b>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={'Remover ' + str(s, 'name')}
                    onClick={() => setServiceIds((old) => old.filter((x) => x !== s.id))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {cartProducts.map((p) => (
                <div className="pos-cart-row product-row" key={str(p, 'id')}>
                  <span>
                    <strong>{str(p, 'name')}</strong>
                    <small>{money(p.price_cents)} / un.</small>
                  </span>
                  <b>{money(Math.round(Number(cart[str(p, 'id')]) * num(p, 'price_cents')))}</b>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={'Remover ' + str(p, 'name')}
                    onClick={() =>
                      setCart((old) => {
                        const next = { ...old };
                        delete next[str(p, 'id')];
                        return next;
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                  <div className="pos-quantity">
                    <Button
                      type="button"
                      className="secondary"
                      aria-label={'Diminuir ' + str(p, 'name')}
                      onClick={() =>
                        setCart((old) => ({
                          ...old,
                          [str(p, 'id')]: String(Math.max(0, Number(old[str(p, 'id')] || 0) - 1)),
                        }))
                      }
                    >
                      <Minus size={15} />
                    </Button>
                    <input
                      aria-label={'Quantidade ' + str(p, 'name')}
                      type="number"
                      min="0"
                      max={num(p, 'quantity')}
                      step={fractionalMeasure(p.measure) ? '0.001' : '1'}
                      value={cart[str(p, 'id')] ?? ''}
                      onChange={(e) => setCart((old) => ({ ...old, [str(p, 'id')]: e.target.value }))}
                    />
                    <Button
                      type="button"
                      className="secondary"
                      aria-label={'Aumentar ' + str(p, 'name')}
                      disabled={num(p, 'quantity') <= Number(cart[str(p, 'id')] || 0)}
                      onClick={() =>
                        setCart((old) => ({
                          ...old,
                          [str(p, 'id')]: String(
                            Math.min(num(p, 'quantity'), Number(old[str(p, 'id')] || 0) + 1),
                          ),
                        }))
                      }
                    >
                      <Plus size={15} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="pos-customer-fields">
              {allowed('customers.view') && !appointment && (
                <label>
                  Cliente (opcional)
                  <select
                    value={customer}
                    onChange={(e) => {
                      setCustomer(e.target.value);
                    }}
                  >
                    <option value="">Sem cadastro</option>
                    {rows(customers.data, 'customers')
                      .filter((r) => r.active)
                      .map((r) => (
                        <option key={str(r, 'id')} value={str(r, 'id')}>
                          {str(r, 'first_name')} {str(r, 'last_name')}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {serviceIds.some(
                (s) =>
                  professional &&
                  assignments.some((a) => a.professional_id === professional) &&
                  !assignments.some((a) => a.professional_id === professional && a.service_id === s),
              ) && (
                <Alert>
                  O responsável selecionado não está vinculado a todos os serviços do carrinho. Escolha
                  outro profissional ou configure os serviços.
                </Alert>
              )}
              {services.length > 0 && assignments.length === 0 && (
                <p className="muted">
                  Sem restrições individuais de serviço cadastradas.{' '}
                  {allowed('services.manage') && (
                    <Link to="/app/servicos">Configurar profissionais e serviços</Link>
                  )}
                </p>
              )}
              <label>
                Profissional responsável
                <select
                  disabled={!!appointment}
                  value={professional}
                  onChange={(e) => {
                    setProfessional(e.target.value);
                    setError('');
                  }}
                >
                  <option value="">
                    {appointment ? 'Profissional do atendimento' : 'Sem comissão de produto'}
                  </option>
                  {rows(catalog.data, 'professionals').map((r) => (
                    <option key={str(r, 'id')} value={str(r, 'id')}>
                      {str(r, 'name')}
                    </option>
                  ))}
                </select>
              </label>
              {allowed('discount.apply') && (
                <label>
                  Desconto de produtos (R$)
                  <input
                    inputMode="decimal"
                    value={discount}
                    aria-invalid={!!discountError}
                    onChange={(e) => {
                      setError('');
                      setDiscount(e.target.value);
                    }}
                  />
                </label>
              )}
            </div>
            {allowed('club.manage') && !!benefitCustomer && benefitItems.length > 0 && (
              <div className="subpanel">
                <h3>Benefício da assinatura</h3>
                <QueryState {...club} />
                {eligiblePlans.length > 0 ? (
                  <label>
                    Aplicar benefício
                    <select
                      value={clubPeriod}
                      onChange={(e) => {
                        setClubPeriod(e.target.value);
                        setPayments([]);
                        setPartialAmount('');
                      }}
                    >
                      <option value="">Sem utilização de benefício</option>
                      {eligiblePlans.map(({ p, coverage }) => (
                        <option key={str(p, 'id')} value={str(p, 'id')}>
                          {String((p.snapshot as Row)?.name ?? 'Plano')} · {money(coverage)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  club.data && <p>Nenhuma cobertura disponível para os serviços selecionados.</p>
                )}
              </div>
            )}
            <div className="pos-total">
              <div>
                <span>Produtos</span>
                <strong>{money(productTotal)}</strong>
              </div>
              <div>
                <span>Serviços</span>
                <strong>{money(num(ap ?? {}, 'pending_cents') + servicesTotal)}</strong>
              </div>
              {discountValue > 0 && (
                <div>
                  <span>Desconto</span>
                  <strong>− {money(discountValue)}</strong>
                </div>
              )}
              {coverage > 0 && (
                <div>
                  <span>Cobertura da assinatura</span>
                  <strong>− {money(coverage)}</strong>
                </div>
              )}
              <div className="pos-grand-total">
                <span>Total da venda</span>
                <strong>{money(total)}</strong>
              </div>
            </div>
            {allowed('payments.receive') ? (
              <>
                <PaymentChoice
                  total={total}
                  mode={paymentMode}
                  setMode={setPaymentMode}
                  method={paymentMethod}
                  setMethod={setPaymentMethod}
                  amount={partialAmount}
                  setAmount={setPartialAmount}
                  lines={payments}
                  setLines={setPayments}
                  tender={cashTender}
                  setTender={setCashTender}
                  disabled={busy}
                />
              </>
            ) : (
              <p>
                Sem autorização para registrar recebimentos. A venda ficará pendente e exige um cliente.
              </p>
            )}
            {(cartError || error) && <Alert>{cartError || error}</Alert>}
            {notice && (
              <p role="status" className="success-message">
                {notice}
              </p>
            )}
            <Button
              className="pos-submit"
              disabled={
                busy ||
                !!cartError ||
                !catalog.data ||
                total < 0 ||
                (!!clubPeriod && (!selectedBenefit || club.loading || !!club.error))
              }
              type="submit"
            >
              {busy ? 'Registrando…' : 'Confirmar venda'}{' '}
              <span>
                {money(total)} <ArrowRight size={16} />
              </span>
            </Button>
          </section>
        </form>
      )}
      {confirmation && !cartError && (
        <Modal
          title="Conferir e confirmar venda"
          onClose={() => {
            if (!busy) setConfirmation(false);
          }}
        >
          <div className="pos-confirmation">
            {ap && <p>Atendimento existente · {money(ap.pending_cents)}</p>}
            {cartServices.map((s) => (
              <p key={str(s, 'id')}>
                {str(s, 'name')} · {money(s.price_cents)}
              </p>
            ))}
            {cartProducts
              .filter((p) => Number(cart[str(p, 'id')]) > 0)
              .map((p) => (
                <p key={str(p, 'id')}>
                  {str(p, 'name')} × {cart[str(p, 'id')]} ·{' '}
                  {money(Math.round(Number(cart[str(p, 'id')]) * num(p, 'price_cents')))}
                </p>
              ))}
            <p>Desconto: {money(discountValue)}</p>
            {coverage > 0 && <p>Cobertura da assinatura: − {money(coverage)}</p>}
            <p>
              Cliente:{' '}
              {customer
                ? rows(customers.data, 'customers')
                    .filter((r) => r.id === customer)
                    .map((r) => `${str(r, 'first_name')} ${str(r, 'last_name')}`)
                    .join('') || 'Cliente selecionado'
                : ap
                  ? 'Cliente do atendimento'
                  : 'Sem cadastro'}
            </p>
            <p>
              Responsável:{' '}
              {str(
                rows(catalog.data, 'professionals').find((r) => r.id === professional) ?? {},
                'name',
              ) || 'Do atendimento / não informado'}
            </p>
            <p>
              Pagamento:{' '}
              {paymentMode === 'pending'
                ? 'Pendente'
                : paymentMethod === 'mixed'
                  ? 'Misto'
                  : (paymentMethods.find((m) => m.value === paymentMethod)?.label ?? 'Não selecionado')}
            </p>
            {(() => {
              try {
                const lines = allowed('payments.receive')
                  ? resolvePayments(total, paymentMode, paymentMethod, partialAmount, payments)
                  : [];
                const received = lines.reduce((n, p) => n + p.amount_cents, 0);
                return (
                  <>
                    <p>Recebido: {money(received)}</p>
                    <p>Pendente: {money(total - received)}</p>
                    {lines.map((p, i) => (
                      <p key={i}>
                        {paymentMethods.find((m) => m.value === p.method)?.label}:{' '}
                        {money(p.amount_cents)}
                      </p>
                    ))}
                  </>
                );
              } catch {
                return <p className="muted">Confira a forma de pagamento antes de finalizar.</p>;
              }
            })()}
            <strong className="big-number">{money(total)}</strong>
            {(cartError || error) && <Alert>{cartError || error}</Alert>}
            <div className="inline-actions">
              <Button disabled={busy} className="secondary" onClick={() => setConfirmation(false)}>
                Voltar e corrigir
              </Button>
              <Button disabled={busy} onClick={() => void save()}>
                {busy ? 'Registrando…' : 'Confirmar venda'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {view === 'history' && allowed('sales.view') && (
        <div className="pos-history">
          <QueryState {...checkouts} />
          <Panel title="Histórico de vendas" description="Serviços e produtos na mesma operação.">
            <Table
              data={checkouts.data ?? []}
              columns={[
                { label: 'Data', render: (r) => dateTime(r.created_at, unit?.timezone) },
                { label: 'Produtos', render: (r) => money(r.product_cents) },
                { label: 'Serviços', render: (r) => money(r.service_cents) },
                { label: 'Total da operação', render: (r) => money(r.total_cents) },
                { label: 'Recebido na operação', render: (r) => money(r.received_cents) },
                {
                  label: 'Situação',
                  render: (r) =>
                    r.sale_cancelled_at
                      ? 'Produtos cancelados'
                      : r.appointment_cancelled
                        ? 'Atendimento cancelado'
                        : 'Registrado',
                },
              ]}
              actions={(r) => (
                <>
                  <Button
                    className="secondary"
                    onClick={() => setReceipt({ ...r, receipt_kind: 'checkout' })}
                  >
                    Comprovante
                  </Button>
                  {c.membership?.role === 'owner' &&
                    allowed('payments.refund') &&
                    r.sale_id &&
                    !r.sale_cancelled_at && (
                      <Button
                        className="secondary"
                        onClick={() => setCancelSale({ ...r, id: r.sale_id })}
                      >
                        Cancelar produtos
                      </Button>
                    )}
                </>
              )}
            />
            <p className="muted">
              Valores originais do carrinho. Estornos e recebimentos posteriores aparecem no Financeiro.
            </p>
          </Panel>
          <QueryState {...history} />
          <Panel
            title="Detalhes de produtos"
            description="Consulte comprovantes e saldos. Não some estes valores ao histórico acima."
          >
            <Table
              data={history.data ?? []}
              columns={[
                { label: 'Data', render: (r) => dateTime(r.created_at, unit?.timezone) },
                {
                  label: 'Total original',
                  render: (r) => money(r.original_total_cents ?? r.total_cents),
                },
                { label: 'Recebido', render: (r) => money(r.received_cents) },
                {
                  label: 'Pendente',
                  render: (r) => money(num(r, 'total_cents') - num(r, 'received_cents')),
                },
                { label: 'Situação', render: (r) => (r.cancelled_at ? 'Cancelada' : 'Registrada') },
              ]}
              actions={(r) => (
                <>
                  <Button
                    className="secondary"
                    onClick={() => setReceipt({ ...r, receipt_kind: 'sale' })}
                  >
                    Comprovante
                  </Button>
                  {c.membership?.role === 'owner' &&
                    allowed('payments.refund') &&
                    !r.cancelled_at &&
                    rows(r, 'items').length > 0 && (
                      <Button className="secondary" onClick={() => setCancelSale(r)}>
                        Cancelar venda
                      </Button>
                    )}
                  {!r.cancelled_at &&
                    allowed('payments.receive') &&
                    num(r, 'total_cents') > num(r, 'received_cents') && (
                      <Button className="secondary" onClick={() => setReceive(r)}>
                        Receber saldo
                      </Button>
                    )}
                </>
              )}
            />
          </Panel>
          {cancelSale && (
            <Modal title="Cancelar venda de produtos" onClose={() => setCancelSale(null)}>
              <p>
                Esta operação reverte os recebimentos da venda de produtos, devolve os itens e preserva o
                histórico. Serviços de um atendimento vinculado não são cancelados automaticamente.
              </p>
              <Form
                key={str(cancelSale, 'id')}
                title="Confirmação de cancelamento"
                fields={[
                  {
                    key: 'reason',
                    label: 'Motivo obrigatório',
                    required: true,
                    type: 'textarea',
                    maxLength: 300,
                  },
                  { key: 'confirmed', label: 'Confirmo o cancelamento dos produtos', type: 'checkbox' },
                ]}
                submit={(p) => {
                  if (!p.confirmed) throw Error('Confirme o cancelamento.');
                  return cmd('pos', 'sale_cancel', {
                    unit_id: id,
                    sale_id: cancelSale.id,
                    reason: p.reason,
                  });
                }}
                onDone={() => {
                  setCancelSale(null);
                  reload();
                }}
              />
            </Modal>
          )}
          {receive && (
            <Form
              key={str(receive, 'id')}
              title="Recebimento posterior"
              fields={[
                { key: 'amount_cents', label: 'Valor recebido', required: true },
                { key: 'method', label: 'Forma', options: paymentMethods, required: true },
              ]}
              submit={(p) =>
                cmd('finance', 'receive', { ...p, unit_id: id, sale_id: receive.id, request_id: payRid })
              }
              onDone={() => {
                setPayRid(crypto.randomUUID());
                setReceive(null);
                reload();
              }}
            />
          )}
          {receipt && (
            <ReceiptPreview
              key={str(receipt, 'id')}
              unitId={id}
              recordId={str(receipt, 'id')}
              kind={receipt.receipt_kind === 'checkout' ? 'checkout' : 'sale'}
              onClose={() => setReceipt(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
