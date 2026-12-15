import {SetupAssistant} from './SetupAssistant';
import {formatDateBR,businessDay,formatTimeBR,validDate,safeTimezone} from '../../../shared/dates';
import { TimelineChart, colors } from './Charts';
import { Modal } from '../../components/ui/Modal';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  ShoppingCart,
  Scissors,
  UserPlus,
  CalendarDays,
  Settings2,
  Wallet,
  Receipt,
  Package,
  TrendingUp,
  ArrowUpRight,
  ArrowDownLeft,
  Hourglass,
  Coins,
  ChevronRight,
  type LucideIcon
} from 'lucide-react';
import { useAuth } from '../auth/session';
import { useUnit } from './unit';
import { can } from '../../../shared/permissions';
import {
  dashboardLabels,
  roleWidgets,
  formatDashboardValue,
  formatMessage
} from '../../../shared/dashboard';
import { Panel, Button, Empty } from '../../components/ui';
import {
  Heading,
  QueryState,
  useQuery,
  obj,
  rows,
  str,
  Form,
  Table,
  col,
  Action,
  cmd,
  roles,
  type Row
} from './common';
import { movePin } from '../../../shared/navigation';
const metricIcons: Record<string, LucideIcon> = {
  faturamento_mes: TrendingUp,
  recebimentos_mes: Wallet,
  recebimentos_hoje: ArrowDownLeft,
  contas_a_receber: Hourglass,
  despesas_mes: Receipt,
  agendamentos_hoje: CalendarDays,
  cortes_hoje: Scissors,
  cortes_mes: Scissors,
  comissoes_pendentes: Coins,
  comissoes_pagas: Wallet,
  estoque_baixo: Package
};
const quick = [
  {
    label: 'Agendar horário',
    path: '/app/agenda?new=1',
    permission: 'agenda.manage',
    icon: CalendarPlus
  },
  {
    label: 'Nova venda',
    path: '/app/pdv',
    permission: 'sales.manage',
    icon: ShoppingCart
  },
  {
    label: 'Atender agora',
    path: '/app/agenda?tab=attendance&new=1',
    permission: 'attendance.own',
    icon: Scissors
  },
  {
    label: 'Cadastrar cliente',
    path: '/app/clientes',
    permission: 'customers.manage',
    icon: UserPlus
  },
  {
    label: 'Consultar agenda',
    path: '/app/agenda',
    permission: 'agenda.view',
    icon: CalendarDays
  }
];
type Pref = {
  widgets: string[];
  messages: boolean;
  graph: boolean;
  actions: string[];
};
export function HomeDashboard() {
  const { session } = useAuth();
  const { id } = useUnit();
  const c = session!.context;
  const role = c.membership!.role;
  return id ? (
    <HomeInner
      key={c.user.id + id}
      unitId={id}
      userId={c.user.id}
      role={role}
    />
  ) : (
    <Panel title="Visão geral">
      <Empty>Selecione uma unidade para abrir o painel de trabalho.</Empty>
    </Panel>
  );
}
function HomeInner({
  unitId,
  userId,
  role
}: {
  unitId: string;
  userId: string;
  role: string;
}) {
  const { session } = useAuth();
  const { unit } = useUnit();
  const c = session!.context;
  const key = 'barberos:dashboard:' + userId;
  const defaults: Pref = {
    widgets: roleWidgets[role] ?? [],
    messages: true,
    graph: role === 'owner',
    actions: quick.map((a) => a.path)
  };
  const [pref, setPref] = useState<Pref>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null');
      return v && Array.isArray(v.widgets) && Array.isArray(v.actions)
        ? {
            widgets: v.widgets.filter((x: unknown) => typeof x === 'string'),
            messages: v.messages !== false,
            graph: v.graph === true,
            actions: v.actions.filter((x: unknown) => typeof x === 'string')
          }
        : defaults;
    } catch {
      return defaults;
    }
  });
  const [custom, setCustom] = useState(
    () =>
      new URLSearchParams(window.location.search).get('personalizar') === '1'
  );
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(pref));
    } catch {
      /* unavailable */
    }
  }, [key, pref]);
  const q = useQuery<Row>('home', 'summary', { unit_id: unitId });
  const m = obj(q.data?.metrics);
  const authorized = Object.keys(dashboardLabels).filter((k) => k !== 'clientes_aguardando' && m[k] != null);
  const widgets = pref.widgets.filter((k) => authorized.includes(k));
  const allowed = (p: string) =>
    can(c.membership!.role, p, c.overrides, unitId);
  const allowedActions = quick.filter(
    (a) =>
      allowed(a.permission) ||
      (a.permission === 'attendance.own' && allowed('attendance.manage'))
  );
  const series = rows(q.data, 'series');
  const messages = Array.isArray(q.data?.messages)
    ? (q.data.messages as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .filter((s) => !s.includes('{clientes_aguardando}'))
        .map((s) => formatMessage(s, m))
        .filter(Boolean)
    : [];
  const tz = safeTimezone(unit?.timezone);
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: tz,
      hour: '2-digit',
      hourCycle: 'h23'
    }).format(now)
  );
  const salutation =
    hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const main = widgets[0],
    MainIcon = metricIcons[main ?? ''] ?? TrendingUp;
  const showChart = Boolean(q.data) && pref.graph && allowed('finance.view');
  const hasLeadChart =
    showChart && (main === 'faturamento_mes' || main === 'recebimentos_mes');
  const cashLines = [
    { key: 'received', label: 'Recebimentos por dia', color: colors[0]! }
  ];
  const upcoming = rows(q.data, 'next'),
    actions = allowedActions.filter((a) => pref.actions.includes(a.path));
  return (
    <>
      <div className="home-header">
        <div>
          <p className="dashboard-date">
            {formatDateBR(now,tz)}
          </p>
          <h1>
            {salutation}, {c.profile.display_name.trim().split(/\s+/)[0]}.
          </h1>
          <p className="muted">{unit?.name ?? c.organization?.name}</p>
        </div>
        <Button
          className="secondary"
          title="Personalizar painel"
          aria-label="Personalizar painel"
          onClick={() => setCustom(true)}
        >
          <Settings2 size={17} />
          <span>Personalizar</span>
        </Button>
      </div>
      <SetupAssistant compact/>
      <QueryState {...q} />
      {custom && (
        <Modal title="Personalizar painel" onClose={() => setCustom(false)}>
          <div className="dashboard-options">
            <div className="fields-grid">
              {authorized.map((k) => (
                <div key={k} className="inline-actions">
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={pref.widgets.includes(k)}
                      onChange={(e) =>
                        setPref((p) => ({
                          ...p,
                          widgets: e.target.checked
                            ? [...p.widgets, k]
                            : p.widgets.filter((x) => x !== k)
                        }))
                      }
                    />
                    {dashboardLabels[k]}
                  </label>
                  {pref.widgets.includes(k) && (
                    <>
                      <Button
                        className="secondary"
                        onClick={() =>
                          setPref((p) => ({
                            ...p,
                            widgets: movePin(p.widgets, k, -1)
                          }))
                        }
                      >
                        Subir
                      </Button>
                      <Button
                        className="secondary"
                        onClick={() =>
                          setPref((p) => ({
                            ...p,
                            widgets: movePin(p.widgets, k, 1)
                          }))
                        }
                      >
                        Descer
                      </Button>
                    </>
                  )}
                </div>
              ))}
              {allowed('finance.view') && (
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={pref.graph}
                    onChange={(e) =>
                      setPref((p) => ({ ...p, graph: e.target.checked }))
                    }
                  />{' '}
                  Gráfico de recebimentos
                </label>
              )}
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={pref.messages}
                  onChange={(e) =>
                    setPref((p) => ({ ...p, messages: e.target.checked }))
                  }
                />{' '}
                Mensagens
              </label>
            </div>
            <h3>Ações rápidas</h3>
            {allowedActions.map((a) => (
              <label className="check-field" key={a.path}>
                <input
                  type="checkbox"
                  checked={pref.actions.includes(a.path)}
                  onChange={(e) =>
                    setPref((p) => ({
                      ...p,
                      actions: e.target.checked
                        ? [...p.actions, a.path]
                        : p.actions.filter((x) => x !== a.path)
                    }))
                  }
                />
                {a.label}
              </label>
            ))}
            <Button className="secondary" onClick={() => setPref(defaults)}>
              Restaurar padrão do cargo
            </Button>
          </div>
        </Modal>
      )}
      {q.data && (
        <>
          {m.agendamentos_hoje!=null&&m.agendamentos_pendentes!=null&&<p className="muted">Agendamentos de hoje: {String(m.agendamentos_hoje)} no total · {String(m.agendamentos_pendentes)} pendentes · {String(m.cortes_hoje)} concluídos · {String(m.agendamentos_cancelados)} cancelados · {String(m.agendamentos_faltas)} faltas.</p>}
          {main && (
            <section className="dashboard-overview">
              <article className="lead-metric">
                <div className="metric-kicker">
                  <span className="metric-symbol">
                    <MainIcon size={17} />
                  </span>
                  <h2>{dashboardLabels[main]}</h2>
                </div>
                <strong className="lead-value">
                  {formatDashboardValue(main, m[main])}
                </strong>
                {hasLeadChart && (
                  <TimelineChart
                    data={series}
                    keys={cashLines}
                    compact
                    switchable={false}
                  />
                )}
              </article>
              {widgets.length > 1 && (
                <div className="support-metrics">
                  {widgets.slice(1).map((k) => {
                    const Icon = metricIcons[k] ?? Wallet;
                    return (
                      <article className={'small-metric metric-' + k} key={k}>
                        <span className="metric-symbol">
                          <Icon size={17} />
                        </span>
                        <h2>{dashboardLabels[k]}</h2>
                        <strong>{formatDashboardValue(k, m[k])}</strong>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          {actions.length > 0 && (
            <div className="home-shortcuts">
              {actions.map((a) => (
                <Link to={a.path} key={a.path}>
                  <a.icon size={16} />
                  {a.label}
                </Link>
              ))}
            </div>
          )}
          {pref.messages && messages.length > 0 && (
            <Panel title="Avisos da barbearia">
              {messages.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </Panel>
          )}
          <div className="dashboard-detail">
            {showChart && (m.despesas_mes != null || !hasLeadChart) && (
              <Panel
                title={
                  m.despesas_mes != null
                    ? 'Recebimentos e despesas'
                    : 'Recebimentos do mês'
                }
              >
                <TimelineChart
                  data={series}
                  initial={m.despesas_mes != null ? 'bars' : 'line'}
                  keys={[
                    {
                      key: 'received',
                      label: 'Recebimentos',
                      color: colors[0]!
                    },
                    ...(m.despesas_mes != null
                      ? [
                          {
                            key: 'expenses',
                            label: 'Despesas',
                            color: colors[1]!
                          }
                        ]
                      : [])
                  ]}
                />
              </Panel>
            )}
            {allowed('agenda.view') && (
              <section className="panel upcoming">
                <header>
                  <h2>Próximos horários</h2>
                  <Link to="/app/agenda" aria-label="Abrir agenda">
                    <ArrowUpRight size={18} />
                  </Link>
                </header>
                {upcoming.length ? (
                  <ol>
                    {upcoming.map((r, i) => {
                      const start = validDate(r.starts_at);
                      if(!start)return null;
                      return (
                        <li key={i}>
                          <Link
                            to={
                              '/app/agenda?date=' +
                              businessDay(tz,start)
                            }
                          >
                            <time dateTime={start.toISOString()}>
                              {formatTimeBR(start,tz)}
                            </time>
                            <div>
                              <strong>{str(r, 'professional_name')}</strong>
                              <small>
                                {formatDateBR(start,tz)}
                              </small>
                            </div>
                            <ChevronRight size={16} />
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <Empty>Nenhum horário agendado a partir de agora.</Empty>
                )}
              </section>
            )}
          </div>
          {!main &&
            !showChart &&
            !actions.length &&
            !allowed('agenda.view') && (
              <Empty>Escolha os indicadores em Personalizar painel.</Empty>
            )}
        </>
      )}
    </>
  );
}

export function DashboardMessages() {
  const q = useQuery<Row[]>('home', 'message_list');
  const org = useQuery<Row>('admin', 'admin_directory', { size: 100, page: 0 });
  const [edit, setEdit] = useState<Row | null>(null);
  return (
    <>
      <Heading
        title="Personalização dos painéis"
        description="Mensagens em texto simples. Variáveis sem autorização são omitidas."
      />
      <QueryState {...q} />
      <Form
        key={str(edit ?? {}, 'id') || 'new'}
        title={edit ? 'Editar mensagem' : 'Nova mensagem'}
        fields={[
          {
            key: 'organization_id',
            label: 'Barbearia (vazio = geral)',
            options: rows(org.data, 'items').map((r) => ({
              value: str(r, 'id'),
              label: str(r, 'name')
            }))
          },
          {
            key: 'role',
            label: 'Cargo',
            options: [{ value: 'owner', label: 'Proprietário' }, ...roles],
            required: true
          },
          {
            key: 'message',
            label: 'Mensagem',
            type: 'textarea',
            required: true
          },
          {
            key: 'condition_key',
            label: 'Exibir',
            options: [
              { value: 'always', label: 'Sempre' },
              { value: 'has_appointments', label: 'Quando há agendamentos' }
            ],
            default: 'always',
            required: true
          },
          { key: 'active', label: 'Ativa', type: 'checkbox', default: true }
        ]}
        initial={edit ?? {}}
        submit={(p) => cmd('home', 'message_save', { ...p, id: edit?.id })}
        onDone={() => {
          q.reload();
          setEdit(null);
        }}
      >
        {(values) => (
          <>
            <p>
              Variáveis: {'{nome}'}{' '}
              {Object.keys(dashboardLabels)
                .filter(k => k !== 'clientes_aguardando')
                .map((k) => '{' + k + '}')
                .join(' · ')}
            </p>
            <p>Prévia do texto: {String(values.message ?? '')}</p>
          </>
        )}
      </Form>
      <Panel title="Mensagens cadastradas">
        <Table
          data={q.data ?? []}
          columns={[
            col('Barbearia', 'organization_name'),
            {
              label: 'Cargo',
              render: (r) =>
                r.role === 'owner'
                  ? 'Proprietário'
                  : (roles.find((x) => x.value === r.role)?.label ?? '')
            },
            col('Mensagem', 'message'),
            {
              label: 'Situação',
              render: (r) => (r.active ? 'Ativa' : 'Arquivada')
            }
          ]}
          actions={(r) => (
            <>
              <Button className="secondary" onClick={() => setEdit(r)}>
                Editar
              </Button>
              {r.active && (
                <Action
                  label="Arquivar"
                  run={() => cmd('home', 'message_archive', { id: r.id })}
                  after={q.reload}
                />
              )}
            </>
          )}
        />
      </Panel>
    </>
  );
}
