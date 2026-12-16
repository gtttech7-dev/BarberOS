import { ModuleNavigation } from './ModuleNavigation';
import { RouteErrorBoundary } from '../components/ui/RouteErrorBoundary';
import { useQuery } from '../features/management/common';
import { useEffect, useRef, useState, Suspense, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  UserRound,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Focus,
  Minimize2,
  ShieldCheck,
  CircleHelp,
  ChevronRight,
  RefreshCw,
  Users,
  CalendarDays,
  Scissors,
  Wallet,
  Settings,
  ClipboardList,
  CreditCard,
  Store,
  ShoppingCart,
  Package,
  Bell,
  Ellipsis
} from 'lucide-react';
import { Brand, Button, RouteLoading } from '../components/ui';
import { useAuth } from '../features/auth/session';
import { can } from '../../shared/permissions';
import { UnitSelector, useUnit } from '../features/management/unit';
import { usePreferences,MobileNavigationProvider,MobileNavigationSanitizer } from '../app/preferences';
import {mobileShortcuts} from '../../shared/mobile-navigation';
export const roleNames = {
  owner: 'Proprietário',
  manager: 'Gerente',
  barber: 'Barbeiro',
  receptionist: 'Recepcionista'
};
export function Shell({
  admin = false,
  children
}: {
  admin?: boolean;
  children?: ReactNode;
}) {
  const { session, logout, refresh } = useAuth();
  const { prefs, set } = usePreferences();
  const activeUnit = useUnit();
  const [mobile, setMobile] = useState(false);
  const [checking, setChecking] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const location = useLocation();
  const modules = useQuery<{ hidden: string[]; forced_hidden?:string[]; hide_help?:boolean }>(
    'business',
    'module_list',
    { unit_id: activeUnit.id },
    !admin && !!activeUnit.id
  );
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!mobile) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebar.current?.querySelector<HTMLElement>('.mobile-close')?.focus();
    function handle(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') setMobile(false);
      if (e.key !== 'Tab') return;
      const items = Array.from(
        sidebar.current?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input,select'
        ) ?? []
      ).filter((el) => el.getClientRects().length);
      const first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
    const mq = window.matchMedia('(max-width:700px)');
    const resize = () => {
      if (!mq.matches) setMobile(false);
    };
    document.addEventListener('keydown', handle);
    mq.addEventListener('change', resize);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('keydown', handle);
      mq.removeEventListener('change', resize);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [mobile]);
  if (!session) return null;
  const c = session.context,
    base = admin ? '/admin' : '/app';
  const allowed = (permission: string) =>
    !!c.membership &&
    (activeUnit.id
      ? can(c.membership.role, permission, c.overrides, activeUnit.id)
      : c.units.some((u) =>
          can(c.membership!.role, permission, c.overrides, u.id)
        ));
  const nav = admin
    ? [
        {
          label: 'PRINCIPAL',
          links: [
            { to: base, label: 'Visão geral', icon: LayoutDashboard },
            { to: base + '/barbearias', label: 'Barbearias', icon: Building2 }
          ]
        },
        {
          label: 'COMERCIAL',
          links: [
            { to: base + '/site-comercial', label: 'Site e vendas', icon: Store },
            { to: base + '/planos', label: 'Planos existentes', icon: CreditCard },
            {
              to: base + '/cobrancas',
              label: 'Cobranças',
              icon: ClipboardList
            },
            { to: base + '/financeiro', label: 'Financeiro', icon: Wallet }
          ]
        },
        {
          label: 'SISTEMA',
          links: [
            { to: base + '/paineis', label: 'Painéis', icon: LayoutDashboard },
            {
              to: base + '/configuracoes',
              label: 'Configurações',
              icon: Settings
            },
            { to: base + '/ajuda', label: 'Central de ajuda', icon: CircleHelp },
            {
              to: base + '/privacidade',
              label: admin ? 'Termos e privacidade' : 'Privacidade',
              icon: ShieldCheck
            },
            { to: base + '/conta', label: 'Minha conta', icon: UserRound },
            { to: base + '/ajuda', label: 'Central de ajuda', icon: CircleHelp }
          ]
        }
      ]
    : [
        {
          label: 'PRINCIPAL',
          links: [
            { to: base, label: 'Visão geral', icon: LayoutDashboard },
            ...(activeUnit.multiunit
              ? [{ to: base + '/unidades', label: 'Unidades', icon: Building2 }]
              : []),
            ...(allowed('agenda.view')
              ? [
                  { to: base + '/agenda', label: 'Agenda', icon: CalendarDays }
                ]
              : [])
          ]
        },
        {
          label: 'RELACIONAMENTO',
          links: [
            ...(allowed('club.manage')
              ? [
                  {
                    to: base + '/clube',
                    label: 'Clube de assinaturas',
                    icon: CreditCard
                  }
                ]
              : []),
            ...(allowed('loyalty.manage')
              ? [{ to: base + '/fidelidade', label: 'Fidelidade', icon: Users }]
              : []),
            ...(allowed('recovery.manage')
              ? [
                  {
                    to: base + '/recuperacao',
                    label: 'Recuperação',
                    icon: Users
                  }
                ]
              : [])
          ]
        },
        {
          label: 'GESTÃO',
          links: [
            ...(allowed('unit.view') || allowed('audit.view')
              ? [
                  {
                    to: base + '/relatorios',
                    label: 'Relatórios e ranking',
                    icon: ClipboardList
                  }
                ]
              : []),
            ...(allowed('goals.manage')
              ? [{ to: base + '/metas', label: 'Metas', icon: ClipboardList }]
              : []),
            ...(allowed('sales.view') || allowed('sales.manage')
              ? [{ to: base + '/pdv', label: 'Vendas', icon: ShoppingCart }]
              : []),
            ...(allowed('commission.own') || allowed('commission.other')
              ? [{ to: base + '/comissoes', label: 'Comissões', icon: Wallet }]
              : []),
            ...(allowed('finance.view') || allowed('payments.receive')
              ? [
                  {
                    to: base + '/financeiro',
                    label: 'Financeiro',
                    icon: Wallet
                  }
                ]
              : []),
            ...(allowed('inventory.view')
              ? [{ to: base + '/estoque', label: 'Estoque', icon: Package }]
              : []),
            ...(allowed('customers.view')
              ? [{ to: base + '/clientes', label: 'Clientes', icon: Users }]
              : []),
            ...(allowed('services.view')
              ? [
                  {
                    to: base + '/servicos',
                    label: 'Serviços e horários',
                    icon: Scissors
                  }
                ]
              : []),
            ...(c.membership?.role === 'owner' || (c.membership?.role === 'manager' && allowed('team.delegate'))
              ? [{ to: base + '/equipe', label: 'Equipe', icon: ShieldCheck }]
              : [])
          ]
        },
        {
          label: 'SISTEMA',
          links: [
            {
              to: base + '/configuracoes',
              label: 'Configurações',
              icon: Settings
            },
            { to: base + '/ajuda', label: 'Central de ajuda', icon: CircleHelp }
          ]
        }
      ];
  const moduleRoutes: Record<string, string> = {
    loyalty: 'fidelidade',
    club: 'clube',
    recovery: 'recuperacao',
    inventory: 'estoque',
    pos: 'pdv',
    goals: 'metas',
    reports: 'relatorios', commission:'comissoes', team:'equipe', customers:'clientes', finance:'financeiro', catalog:'servicos', agenda:'agenda'
  };
  const hidden = new Set(
    admin
      ? []
      : (modules.data?.hidden ?? ['goals']).map(
          (k) => base + '/' + moduleRoutes[k]
        )
  );
  const forcedRoutes=(modules.data?.forced_hidden??[]).filter(k=>moduleRoutes[k]).map(k=>base+'/'+moduleRoutes[k]);
  const forcedBlocked=!admin&&forcedRoutes.some(path=>location.pathname===path||location.pathname.startsWith(path+'/'));
  const visible = nav
    .map((g) => ({ ...g, links: g.links.filter((l) => !hidden.has(l.to)) }))
    .filter((g) => g.links.length);
  const links = visible.flatMap((g) => g.links);
  const current =
    links.find((l) => l.to === location.pathname)?.label ??
    (location.pathname.startsWith('/admin/barbearias/')
      ? 'Barbearia'
      : 'Painel');
  const dock = mobileShortcuts(prefs.mobileShortcuts,links.map(link=>link.to),admin).flatMap(path=>{const link=links.find(item=>item.to===path);return link?[{...link,label:path===base?'Início':link.label}]:[]});
  const hasDock = prefs.mobileNav === 'bottom';
  return (
    <MobileNavigationProvider value={{links,admin,ready:admin||!!modules.data}}><MobileNavigationSanitizer/><div
      className={[
        'shell',
        admin ? 'platform-shell' : 'shop-shell',
        prefs.collapsed ? 'collapsed' : '',
        prefs.focus ? 'focus-mode' : '',
        hasDock ? 'with-dock' : 'side-mode'
      ].join(' ')}
    >
      <a className="skip" href="#main">
        Pular para conteúdo
      </a>
      {mobile && (
        <button
          className="backdrop"
          tabIndex={-1}
          aria-label="Fechar navegação"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        id="workspace-menu"
        ref={sidebar}
        role={mobile ? 'dialog' : undefined}
        aria-modal={mobile || undefined}
        aria-label="Navegação"
        className={'sidebar ' + (mobile ? 'mobile-open' : '')}
      >
        <div className="sidebar-head">
          <Brand />
          <button
            className="mobile-close icon-btn"
            aria-label="Fechar menu"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="tenant">
          <span className="tenant-icon">
            {admin ? <ShieldCheck size={19} /> : <Building2 size={19} />}
          </span>
          <div className="tenant-text">
            <strong>{admin ? 'Super Admin' : c.organization?.name}</strong>
            <small>
              {admin
                ? 'Gestão da plataforma'
                : c.membership
                  ? roleNames[c.membership.role]
                  : ''}
            </small>
          </div>
        </div>
        <div className="drawer-unit">{!admin && <UnitSelector />}</div>
        <ModuleNavigation
          key={c.user.id}
          userId={c.user.id}
          admin={admin}
          links={links}
          onNavigate={() => setMobile(false)}
        />
        <div className="sidebar-foot">
          <Button
            className="secondary nav-item"
            title="Sair"
            onClick={() => void logout()}
          >
            <LogOut size={18} />
            <span>Sair da conta</span>
          </Button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-start">
            <Button
              className="secondary icon-btn mobile-toggle"
              aria-label="Abrir menu"
              aria-controls="workspace-menu"
              aria-expanded={mobile}
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </Button>
            <span className="mobile-wordmark">
              Barber<b>OS</b>
            </span>
            <Button
              className="secondary icon-btn desktop-toggle"
              aria-label={prefs.collapsed ? 'Expandir menu' : 'Recolher menu'}
              onClick={() => set({ collapsed: !prefs.collapsed })}
            >
              {prefs.collapsed ? (
                <PanelLeftOpen size={18} />
              ) : (
                <PanelLeftClose size={18} />
              )}
            </Button>
            <div className="crumb">
              {admin ? 'Plataforma' : 'Barbearia'} <ChevronRight size={14} />
              <strong>{current}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            {!admin && (
              <div className="top-unit">
                <UnitSelector />
              </div>
            )}
            <Button
              className="icon-btn utility refresh-toggle"
              title="Atualizar acesso"
              aria-label="Atualizar acesso"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                try {
                  await refresh();
                } finally {
                  setChecking(false);
                }
              }}
            >
              <RefreshCw size={16} />
            </Button>
            <Button
              className="icon-btn utility focus-toggle"
              title="Modo foco"
              aria-label="Modo foco"
              aria-pressed={prefs.focus}
              onClick={() => set({ focus: !prefs.focus })}
            >
              <Focus size={17} />
            </Button>
            <Button
              className="icon-btn utility compact-toggle"
              title="Modo compacto"
              aria-label="Modo compacto"
              aria-pressed={prefs.compact}
              onClick={() => set({ compact: !prefs.compact })}
            >
              <Minimize2 size={17} />
            </Button>
            <Button
              className="icon-btn"
              title="Alterar tema"
              aria-label="Alterar tema"
              onClick={() =>
                set({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })
              }
            >
              {prefs.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
            {!admin && (
              <Link
                className="icon-btn"
                to="/app/configuracoes?tab=notifications"
                aria-label="Notificações"
              >
                <Bell size={18} />
              </Link>
            )}
            <Link
              className="avatar"
              to={admin||c.profile.must_change_password?base+'/conta':'/app/configuracoes?tab=account'}
              aria-label={'Minha conta, ' + c.profile.display_name}
            >
              {c.profile.display_name.trim().slice(0, 1).toUpperCase()}
            </Link>
          </div>
        </header>
        <main id="main" className={"content"+(!prefs.showHints||modules.data?.hide_help?" hide-context-help":"")}>
          <Link className="context-help context-help-link" to={base+'/ajuda'}>Ajuda nesta tela</Link>
          <RouteErrorBoundary scope={admin ? 'admin' : activeUnit.id}>
          <Suspense fallback={<RouteLoading />}>
            {forcedBlocked?<section className="panel"><h2>Recurso ocultado pela administração</h2><Link to={base}>Voltar para o início</Link></section>:children ?? <Outlet key={admin ? 'admin' : activeUnit.id} />}
          </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>
      {hasDock && (
        <nav className="bottom-dock" aria-label="Atalhos do celular">
          {dock.map(({ to, label, icon: Icon }) => (
            <NavLink end={to===base} to={to} key={to} className={location.pathname===to||(to!==base&&location.pathname.startsWith(to+'/'))?'selected':''} onClick={() => setMobile(false)}><Icon size={20}/><span>{label}</span></NavLink>
          ))}
          <button
            type="button"
            aria-label="Mais opções"
            aria-expanded={mobile}
            aria-controls="workspace-menu"
            onClick={() => setMobile(true)}
          >
            <Ellipsis size={21} />
            <span>Mais</span>
          </button>
        </nav>
      )}
    </div></MobileNavigationProvider>
  );
}
export function AdminLayout() {
  return <Shell admin />;
}
export function AppLayout() {
  return <Shell />;
}
export function PublicLayout() {
  return (
    <main className="public-layout">
      <Outlet />
    </main>
  );
}
