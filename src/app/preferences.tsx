import {mobileShortcuts,reorderShortcut} from '../../shared/mobile-navigation';
import {Button} from '../components/ui';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react';

type Theme = 'dark' | 'light';
type Layout = {
  compact: boolean;
  focus: boolean;
  collapsed: boolean;
  mobileNav: 'bottom' | 'side';
  showHints:boolean;
  mobileShortcuts:string[]|null;
};
type Pref = Layout & { theme: Theme };
type Context = { prefs: Pref; set: (patch: Partial<Pref>) => void };
const defaults: Pref = {
  theme: 'dark',
  compact: false,
  focus: false,
  collapsed: false,
  mobileNav: 'bottom',showHints:true,mobileShortcuts:null
};
const globalKey = 'barberos:visual';
const PreferenceContext = createContext<Context | null>(null);

function read(key: string, fallback: Pref): Pref {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!data || typeof data !== 'object') return fallback;
    return {
      theme:
        data.theme === 'light'
          ? 'light'
          : data.theme === 'dark'
            ? 'dark'
            : fallback.theme,
      compact:
        typeof data.compact === 'boolean' ? data.compact : fallback.compact,
      focus: typeof data.focus === 'boolean' ? data.focus : fallback.focus,
      collapsed:
        typeof data.collapsed === 'boolean'
          ? data.collapsed
          : fallback.collapsed,
      mobileShortcuts:Array.isArray(data.mobileShortcuts)?[...new Set<string>(data.mobileShortcuts.filter((v:unknown):v is string=>typeof v==='string'))].slice(0,4):null,
      mobileNav: data.mobileNav === 'side' ? 'side' : 'bottom',showHints:typeof data.showHints==='boolean'?data.showHints:fallback.showHints
    };
  } catch {
    return fallback;
  }
}
function save(key: string, value: Partial<Pref>) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing. */
  }
}
export function Preferences({ children }: { children: ReactNode }) {
  const [prefs, update] = useState(() => read(globalKey, defaults));
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    const color = prefs.theme === 'dark' ? '#0b1018' : '#f4f6fa';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', color);
    save(globalKey, prefs);
  }, [prefs]);
  return (
    <PreferenceContext.Provider
      value={{ prefs, set: (p) => update((old) => ({ ...old, ...p })) }}
    >
      {children}
    </PreferenceContext.Provider>
  );
}
export function WorkspacePreferences({
  userId,
  workspace,
  children
}: {
  userId: string;
  workspace: 'admin'|'tenant';
  children: ReactNode;
}) {
  const parent = usePreferences();
  const key = globalKey + ':' + userId + ':' + workspace;
  const [layout, update] = useState(() => read(key, parent.prefs));
  useEffect(() => {
    const { compact, focus, collapsed, mobileNav,showHints,mobileShortcuts } = layout;
    save(key, { compact, focus, collapsed, mobileNav,showHints,mobileShortcuts });
    document.documentElement.dataset.compact = String(compact);
    return () => {
      delete document.documentElement.dataset.compact;
    };
  }, [key, layout]);
  const set = (patch: Partial<Pref>) => {
    const { theme, ...next } = patch;
    if (theme) parent.set({ theme });
    if (Object.keys(next).length) update((old) => ({ ...old, ...next }));
  };
  return (
    <PreferenceContext.Provider
      value={{ prefs: { ...layout, theme: parent.prefs.theme }, set }}
    >
      {children}
    </PreferenceContext.Provider>
  );
}
export function usePreferences() {
  const ctx = useContext(PreferenceContext);
  if (!ctx) throw new Error('Preferences ausente');
  return ctx;
}
type NavigationOption={to:string;label:string};
const MobileOptionsContext=createContext<{links:NavigationOption[];admin:boolean;ready:boolean}>({links:[],admin:false,ready:false});
export const MobileNavigationProvider=MobileOptionsContext.Provider;
export function MobileNavigationSanitizer(){const {links,admin,ready}=useContext(MobileOptionsContext);const {prefs,set}=usePreferences();const allowed=links.map(link=>link.to);const cleaned=mobileShortcuts(prefs.mobileShortcuts,allowed,admin);const next=JSON.stringify(cleaned),current=JSON.stringify(prefs.mobileShortcuts);useEffect(()=>{if(ready&&prefs.mobileShortcuts!==null&&next!==current)set({mobileShortcuts:cleaned});},[ready,next,current]);return null;}
export function NavigationPreference() {
  const { prefs, set } = usePreferences();
  const {links,admin}=useContext(MobileOptionsContext);
  const selected=mobileShortcuts(prefs.mobileShortcuts,links.map(link=>link.to),admin);
  return (
    <section className="mobile-nav-preferences"><h3>Personalizar navegação do celular</h3><label className="appearance-field">
      Navegação no celular
      <select
        value={prefs.mobileNav}
        onChange={(e) =>
          set({ mobileNav: e.target.value === 'side' ? 'side' : 'bottom' })
        }
      >
        <option value="bottom">Barra inferior</option>
        <option value="side">Menu lateral</option>
      </select>
    </label>
    <p className="muted">Escolha até quatro atalhos e ajuste a ordem. O botão Mais permanece disponível.</p>
    <ol className="mobile-shortcut-order">{selected.map((path,index)=><li key={path}><span>{links.find(link=>link.to===path)?.label}</span><Button className="secondary" disabled={index===0} aria-label={'Subir '+(links.find(link=>link.to===path)?.label??'atalho')} onClick={()=>set({mobileShortcuts:reorderShortcut(selected,path,-1)})}>Subir</Button><Button className="secondary" disabled={index===selected.length-1} aria-label={'Descer '+(links.find(link=>link.to===path)?.label??'atalho')} onClick={()=>set({mobileShortcuts:reorderShortcut(selected,path,1)})}>Descer</Button></li>)}</ol>
    <div className="mobile-shortcut-choices">{links.map(link=><label key={link.to} className="check-field"><input type="checkbox" checked={selected.includes(link.to)} disabled={!selected.includes(link.to)&&selected.length>=4} onChange={event=>set({mobileShortcuts:event.target.checked?[...selected,link.to]:selected.filter(path=>path!==link.to)})}/>{link.label}</label>)}</div>
    <Button className="secondary" onClick={()=>set({mobileNav:'bottom',mobileShortcuts:null})}>Restaurar navegação padrão</Button>
    </section>
  );
}
