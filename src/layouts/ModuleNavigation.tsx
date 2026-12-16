import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NavLink } from 'react-router-dom';
import {
  Search,
  Star,
  Settings2,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Grid2X2,
  X,
  Zap,
  type LucideIcon
} from 'lucide-react';
import {
  categories,
  defaultShortcuts,
  searchMatches,
  visiblePins,
  movePin
} from '../../shared/navigation';
import { Modal } from '../components/ui/Modal';
export type ModuleLink = { to: string; label: string; icon: LucideIcon };
type Pref = { pins: string[]; open: string[]; quick: boolean };
const shopInitial: Pref = { pins: defaultShortcuts, open: [], quick: false };
const adminInitial: Pref = {
  pins: [
    '/admin',
    '/admin/barbearias',
    '/admin/cobrancas',
    '/admin/financeiro'
  ],
  open: ['Comercial', 'Plataforma'],
  quick: false
};
const platformGroups: Record<string, string> = {
  '/admin': 'Plataforma',
  '/admin/barbearias': 'Comercial',
  '/admin/planos': 'Comercial',
  '/admin/cobrancas': 'Comercial',
  '/admin/financeiro': 'Comercial',
  '/admin/paineis': 'Plataforma',
  '/admin/configuracoes': 'Plataforma',
  '/admin/privacidade': 'Plataforma',
  '/admin/conta': 'Plataforma'
};
function read(key: string, initial: Pref): Pref {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (p && Array.isArray(p.pins) && Array.isArray(p.open))
      return {
        pins: p.pins.filter((x: unknown) => typeof x === 'string'),
        open: p.open.filter((x: unknown) => typeof x === 'string'),
        quick: p.quick === true
      };
  } catch {
    /* storage unavailable */
  }
  return initial;
}
/** Super Admin uses a predictable, grouped navigation. Tenant personalization is untouched. */
const platformSections = [
  { label: 'VISÃO GERAL', paths: ['/admin'] },
  { label: 'GESTÃO DA PLATAFORMA', paths: ['/admin/barbearias', '/admin/planos', '/admin/cobrancas', '/admin/financeiro'] },
  { label: 'SITE E VENDAS', paths: ['/admin/site-comercial'] },
  { label: 'ADMINISTRAÇÃO', paths: ['/admin/paineis', '/admin/configuracoes', '/admin/privacidade', '/admin/ajuda', '/admin/conta'] }
];
function PlatformNavigation({ links, onNavigate }: { links: ModuleLink[]; onNavigate: () => void }) {
  const [filter, setFilter] = useState('');
  const matches = links.filter(link => searchMatches(link.to, link.label, filter));
  return <nav aria-label="Módulos do Super Admin" className="module-navigation platform-nav">
    <label className="platform-nav-search"><Search size={17}/><input value={filter} onChange={event => setFilter(event.target.value)} placeholder="Buscar uma função" aria-label="Pesquisar no Super Admin" type="search"/></label>
    {platformSections.map(section => {
      const items = matches.filter(link => section.paths.includes(link.to));
      if (!items.length) return null;
      return <div className="platform-nav-section" key={section.label}>
        <span className="platform-nav-group-label">{section.label}</span>
        {items.map(link => <NavLink key={link.to} end={link.to === '/admin'} to={link.to} onClick={onNavigate} title={link.label} className={({isActive}) => 'nav-item platform-nav-link' + (isActive ? ' active' : '')}>
          <link.icon size={18}/><span>{link.label}</span>
        </NavLink>)}
      </div>;
    })}
    {filter && !matches.length && <p className="platform-nav-empty">Nenhum módulo encontrado.</p>}
    <div className="platform-nav-bottom"><span className="platform-nav-bottom-dot"/>Controle e organização da plataforma</div>
  </nav>;
}
export function ModuleNavigation({
  links,
  userId,
  admin,
  onNavigate
}: {
  links: ModuleLink[];
  userId: string;
  admin: boolean;
  onNavigate: () => void;
}) {
  const key = 'barberos:menu:' + userId,
    initial = admin ? adminInitial : shopInitial;
  const [pref, setPref] = useState(() => read(key, initial));
  const [query, setQuery] = useState(''),
    [dialog, setDialog] = useState<'all' | 'edit' | null>(null),
    [quickOpen, setQuickOpen] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(pref));
    } catch {
      /* storage unavailable */
    }
  }, [key, pref]);
  useEffect(() => {
    const open = () => {
      setQuery('');
      setDialog('edit');
    };
    window.addEventListener('barberos-personalize-menu', open);
    return () => window.removeEventListener('barberos-personalize-menu', open);
  }, []);
  const pins = visiblePins(
    pref.pins,
    links.map((l) => l.to)
  );
  const found = links.filter((l) => searchMatches(l.to, l.label, query));
  const section = (l: ModuleLink) =>
    (admin ? platformGroups : categories)[l.to] ?? 'Outros';
  const groups = [...new Set(links.map(section))];
  const pin = (to: string) =>
    setPref((p) => ({
      ...p,
      pins: p.pins.includes(to)
        ? p.pins.filter((x) => x !== to)
        : [...p.pins, to]
    }));
  const finish = () => {
    setQuery('');
    setQuickOpen(false);
    setDialog(null);
    onNavigate();
  };
  const nav = (l: ModuleLink, edit = false) => (
    <div className="module-nav-row" key={l.to}>
      <NavLink
        end
        to={l.to}
        title={l.label}
        aria-label={l.label}
        className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}
        onClick={finish}
      >
        <l.icon size={18} />
        <span>{l.label}</span>
      </NavLink>
      {edit && (
        <button
          className="icon-btn module-star"
          aria-label={(pins.includes(l.to) ? 'Desafixar ' : 'Fixar ') + l.label}
          aria-pressed={pins.includes(l.to)}
          onClick={() => pin(l.to)}
        >
          <Star
            size={16}
            fill={pins.includes(l.to) ? 'currentColor' : 'none'}
          />
        </button>
      )}
    </div>
  );
  const close = () => {
    setDialog(null);
    setQuery('');
  };
  if (admin) return <PlatformNavigation links={links} onNavigate={onNavigate} />;
  return (
    <nav aria-label="Menu principal" className="module-navigation">
      <div className="module-search">
        <Search size={16} />
        <input
          aria-label="Buscar funcionalidades"
          placeholder="Pesquisar…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <button
        className="nav-item rail-search"
        title="Pesquisar módulos"
        aria-label="Pesquisar módulos"
        onClick={() => setDialog('all')}
      >
        <Search size={18} />
      </button>
      {query && !dialog ? (
        <div className="nav-group">
          <span>Resultados</span>
          {found.length ? (
            found.map((l) => nav(l, true))
          ) : (
            <small>Nenhuma função encontrada.</small>
          )}
        </div>
      ) : (
        <>
          {pins.length > 0 && (
            <div className="nav-group">
              <span>Favoritos</span>
              {pins.map((id) => nav(links.find((l) => l.to === id)!))}
            </div>
          )}
          {groups.map((group) => {
            const remaining = links.filter(
              (l) => section(l) === group && !pins.includes(l.to)
            );
            if (!remaining.length) return null;
            if (remaining.length === 1)
              return (
                <div className="nav-group" key={group}>
                  {nav(remaining[0]!)}
                </div>
              );
            return (
              <div className="nav-group group-section" key={group}>
                <button
                  className="nav-group-toggle"
                  aria-expanded={pref.open.includes(group)}
                  onClick={() =>
                    setPref((p) => ({
                      ...p,
                      open: p.open.includes(group)
                        ? p.open.filter((x) => x !== group)
                        : [...p.open, group]
                    }))
                  }
                >
                  {group}
                  <ChevronDown size={14} />
                </button>
                {pref.open.includes(group) && remaining.map((l) => nav(l))}
              </div>
            );
          })}
        </>
      )}
      <div className="nav-tools">
        <button
          className="nav-item"
          title="Todos os módulos"
          aria-label="Todos os módulos"
          onClick={() => setDialog('all')}
        >
          <Grid2X2 size={18} />
          <span>Todos os módulos</span>
        </button>
        <button
          className="nav-item"
          title="Personalizar menu"
          aria-label="Personalizar menu"
          onClick={() => setDialog('edit')}
        >
          <Settings2 size={18} />
          <span>Personalizar menu</span>
        </button>
      </div>
      {dialog &&
        createPortal(
          <Modal
            title={dialog === 'edit' ? 'Personalizar menu' : 'Todos os módulos'}
            onClose={close}
          >
            <div className="inline-actions">
              <button
                className="btn secondary"
                onClick={() => setDialog(dialog === 'edit' ? 'all' : 'edit')}
              >
                {dialog === 'edit' ? 'Ver catálogo' : 'Personalizar'}
              </button>
              {dialog === 'edit' && (
                <button
                  className="btn secondary"
                  onClick={() => setPref(initial)}
                >
                  Restaurar padrão
                </button>
              )}
            </div>
            {dialog === 'edit' && (
              <>
                {!admin && (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={pref.quick}
                      onChange={(e) =>
                        setPref((p) => ({ ...p, quick: e.target.checked }))
                      }
                    />{' '}
                    Exibir ações rápidas
                  </label>
                )}
                <h3>Ordem dos favoritos</h3>
                {pins.map((id, i) => (
                  <div className="favorite-order" key={id}>
                    <span>{links.find((l) => l.to === id)?.label}</span>
                    <button
                      className="icon-btn"
                      aria-label="Subir"
                      disabled={!i}
                      onClick={() =>
                        setPref((p) => ({
                          ...p,
                          pins: movePin(p.pins, id, -1)
                        }))
                      }
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="Descer"
                      disabled={i === pins.length - 1}
                      onClick={() =>
                        setPref((p) => ({ ...p, pins: movePin(p.pins, id, 1) }))
                      }
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="Remover favorito"
                      onClick={() => pin(id)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </>
            )}
            <label className="appearance-field">
              Pesquisar módulos
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nome ou função"
              />
            </label>
            <div className="module-catalog">
              {groups.map((g) => {
                const matches = found.filter((l) => section(l) === g);
                return (
                  matches.length > 0 && (
                    <section key={g}>
                      <h3>{g}</h3>
                      {matches.map((l) => nav(l, dialog === 'edit'))}
                    </section>
                  )
                );
              })}
            </div>
            {!found.length && (
              <p className="muted">Nenhum módulo encontrado.</p>
            )}
          </Modal>,
          document.body
        )}
      {!admin &&
        pref.quick &&
        createPortal(
          <div className="quick-fab">
            <button
              className="btn"
              aria-expanded={quickOpen}
              onClick={() => setQuickOpen((v) => !v)}
            >
              <Zap size={16} /> Ações rápidas
            </button>
            {quickOpen && (
              <div className="panel quick-menu">
                {links
                  .filter((l) =>
                    [
                      '/app/pdv',
                      '/app/agenda',
                      '/app/atendimentos',
                      '/app/clientes',
                      '/app/recebimentos'
                    ].includes(l.to)
                  )
                  .map((l) => nav(l))}
              </div>
            )}
          </div>,
          document.body
        )}
    </nav>
  );
}
