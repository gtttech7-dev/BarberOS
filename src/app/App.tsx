import { Suspense } from 'react';
import { recoverableLazy as lazy } from '../lib/recoverable-lazy';
import { RouteErrorBoundary } from '../components/ui/RouteErrorBoundary';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  Link,
  useLocation
} from 'react-router-dom';
import { AuthProvider, useAuth } from '../features/auth/session';
import { Preferences, WorkspacePreferences } from './preferences';
import { Login } from '../pages/Login';
import { AdminLayout, AppLayout } from '../layouts/Shell';
import { Brand, RouteLoading } from '../components/ui';
import { LegalGate, LegalPublic, LegalAdmin, PrivacyRequests } from '../features/management/Privacy';
import { UnitProvider } from '../features/management/unit';
const MarketingAdmin = lazy(() => import('../features/management/MarketingAdmin').then(m=>({default:m.MarketingAdmin})));
const HelpCenter = lazy(() => import('../features/management/HelpCenter').then(m=>({default:m.HelpCenter})));
const HomeDashboard = lazy(() =>
  import('../features/management/HomeDashboard').then((m) => ({
    default: m.HomeDashboard
  }))
);
const DashboardMessages = lazy(() =>
  import('../features/management/HomeDashboard').then((m) => ({
    default: m.DashboardMessages
  }))
);
const AdminDashboard = lazy(() =>
  import('../features/management/AdminRC2').then((m) => ({
    default: m.AdminDashboard
  }))
);
const BarberDirectory = lazy(() =>
  import('../features/management/AdminRC2').then((m) => ({
    default: m.BarberDirectory
  }))
);
const BarberDetail = lazy(() =>
  import('../features/management/AdminRC2').then((m) => ({
    default: m.BarberDetail
  }))
);
const Onboarding = lazy(() =>
  import('../features/management/AdminRC2').then((m) => ({
    default: m.Onboarding
  }))
);
const AdminPage = lazy(() =>
  import('../features/management/Admin').then((m) => ({ default: m.AdminPage }))
);
const Reports = lazy(() =>
  import('../features/management/Reports').then((m) => ({ default: m.Reports }))
);
const Club = lazy(() =>
  import('../features/management/Club').then((m) => ({ default: m.Club }))
);
const Relationship = lazy(() =>
  import('../features/management/Relationship').then((m) => ({
    default: m.Relationship
  }))
);
const POS = lazy(() =>
  import('../features/management/POS').then((m) => ({ default: m.POS }))
);
const Commissions = lazy(() =>
  import('../features/management/Commissions').then((m) => ({
    default: m.Commissions
  }))
);
const Finance = lazy(() =>
  import('../features/management/Finance').then((m) => ({ default: m.Finance }))
);
const OwnerUnits = lazy(() =>
  import('../features/management/OwnerUnits').then((m) => ({
    default: m.OwnerUnits
  }))
);
const SettingsHub = lazy(() =>
  import('../features/management/SettingsHub').then((m) => ({
    default: m.SettingsHub
  }))
);
const Team = lazy(() =>
  import('../features/management/Operations').then((m) => ({ default: m.Team }))
);
const Catalog = lazy(() =>
  import('../features/management/Operations').then((m) => ({
    default: m.Catalog
  }))
);
const Agenda = lazy(() =>
  import('../features/management/Operations').then((m) => ({
    default: m.Agenda
  }))
);
const Customers = lazy(() =>
  import('../features/management/Operations').then((m) => ({
    default: m.Customers
  }))
);
const PublicBooking = lazy(() =>
  import('../features/management/PublicBooking').then((m) => ({
    default: m.PublicBooking
  }))
);
const ManageBooking = lazy(() =>
  import('../features/management/PublicBooking').then((m) => ({
    default: m.ManageBooking
  }))
);
const SiteEditor = lazy(() =>
  import('../features/management/PublicBooking').then((m) => ({
    default: m.SiteEditor
  }))
);
const Account = lazy(() =>
  import('../pages/Account').then((m) => ({ default: m.Account }))
);
function Guard({ admin }: { admin: boolean }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) return <Navigate to="/login" replace />;
  if (session.context.admin !== admin) return <Denied />;
  if (
    session.context.profile.must_change_password &&
    !location.pathname.endsWith('/conta')
  )
    return <Navigate to={(admin ? '/admin' : '/app') + '/conta'} replace />;
  return (
    <WorkspacePreferences
      key={session.context.user.id}
      userId={session.context.user.id}
      workspace={admin?'admin':'tenant'}
    >
      <LegalGate>
        <Outlet />
      </LegalGate>
    </WorkspacePreferences>
  );
}
function LegacyTab({path,tab}:{path:string;tab:string}){const location=useLocation();const params=new URLSearchParams(location.search);params.set("tab",tab);return <Navigate replace to={{pathname:path,search:params.toString()}}/>;}
function Denied() {
  const { session } = useAuth();
  return (
    <main className="state-page">
      <Brand />
      <h1>Acesso não autorizado</h1>
      <p>Este ambiente não pertence ao seu perfil.</p>
      <Link
        to={session?.context.admin ? '/admin' : session ? '/app' : '/login'}
      >
        Voltar ao meu ambiente
      </Link>
    </main>
  );
}
function NotFound() {
  return (
    <main className="state-page">
      <Brand />
      <h1>Página não encontrada</h1>
      <Link to="/">Voltar ao início</Link>
    </main>
  );
}
function Home() {
  // A landing pública é servida pelo servidor em /. Navegações SPA devem
  // solicitar um documento novo, sem redirecionar usuários logados ao painel.
  window.location.replace('/');
  return <RouteLoading />;
}
function PrivateRoot() {
  return (
    <AuthProvider>
      <UnitProvider>
        <Outlet />
      </UnitProvider>
    </AuthProvider>
  );
}
export function App() {
  return (
    <Preferences>
      <BrowserRouter>
        <RouteErrorBoundary>
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/legal/:kind" element={<LegalPublic />} />
            <Route path="/avaliar/:token" element={<main className="state-page"><Brand/><h1>Avaliações indisponíveis</h1><p>Este recurso está temporariamente desativado.</p></main>} />
            <Route path="/b/:slug" element={<PublicBooking />} />
            <Route path="/reserva/:token" element={<ManageBooking />} />
            <Route element={<PrivateRoot />}>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/legal/admin" element={<LegalAdmin />} />
              <Route
                path="/legal/requests"
                element={
                  <main className="legal-page">
                    <PrivacyRequests />
                  </main>
                }
              />
              <Route element={<Guard admin={true} />}>
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route
                    path="proprietarios"
                    element={<Navigate replace to="/admin/barbearias" />}
                  />
                  <Route
                    path="unidades"
                    element={<Navigate replace to="/admin/barbearias" />}
                  />
                  <Route path="site-comercial" element={<MarketingAdmin />} />
                  <Route path="barbearias" element={<BarberDirectory />} />
                  <Route path="barbearias/nova" element={<Onboarding />} />
                  <Route path="barbearias/:id" element={<BarberDetail />} />
                  <Route
                    path="planos"
                    element={<AdminPage key="plans" section="plans" />}
                  />
                  <Route
                    path="cobrancas"
                    element={<AdminPage key="billing" section="billing" />}
                  />
                  <Route
                    path="financeiro"
                    element={<AdminPage key="finance" section="finance" />}
                  />
                  <Route
                    path="configuracoes"
                    element={<AdminPage key="settings" section="settings" />}
                  />
                  <Route path="privacidade" element={<LegalAdmin />} />
                  <Route path="paineis" element={<DashboardMessages />} />
                  <Route path="site/:unitId" element={<SiteEditor />} />
                  <Route path="conta" element={<Account />} />
                  <Route path="ajuda" element={<HelpCenter />} />
                </Route>
              </Route>
              <Route element={<Guard admin={false} />}>
                <Route path="/app" element={<AppLayout />}>
                  <Route index element={<HomeDashboard />} />
                  <Route path="unidades" element={<OwnerUnits />} />
                  <Route path="equipe" element={<Team />} />
                  <Route path="servicos" element={<Catalog />} />
                  <Route path="agenda" element={<Agenda key="agenda" />} />
                  <Route
                    path="atendimentos"
                    element={<LegacyTab path="/app/agenda" tab="attendance"/>}
                  />
                  <Route path="clientes" element={<Customers />} />
                  <Route path="fila" element={<Navigate replace to="/app/atendimentos" />} />
                  <Route
                    path="financeiro"
                    element={<Finance section="finance" />}
                  />
                  <Route
                    path="estoque"
                    element={<Finance section="inventory" />}
                  />
                  <Route path="pdv" element={<POS />} />
                  <Route path="privacidade" element={<LegacyTab path="/app/configuracoes" tab="privacy"/>} />
                  <Route path="comissoes" element={<Commissions />} />
                  <Route
                    path="fidelidade"
                    element={<Relationship section="loyalty" />}
                  />
                  <Route
                    path="recuperacao"
                    element={<Relationship section="recovery" />}
                  />
                  <Route
                    path="avaliacoes"
                    element={<Navigate replace to="/app" />}
                  />
                  <Route path="clube" element={<Club />} />
                  <Route
                    path="relatorios"
                    element={<Reports section="summary" />}
                  />
                  <Route path="metas" element={<Reports section="goals" />} />
                  <Route path="notificacoes" element={<LegacyTab path="/app/configuracoes" tab="notifications"/>} />
                  <Route path="configuracoes" element={<SettingsHub />} />
                  <Route path="recebimentos" element={<LegacyTab path="/app/financeiro" tab="receivables"/>} />
                  <Route path="historico" element={<LegacyTab path="/app/relatorios" tab="history"/>} /><Route path="diario" element={<Navigate to="/app/historico" replace />} />
                  <Route path="conta" element={<Account />} />
                  <Route path="ajuda" element={<HelpCenter />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </BrowserRouter>
    </Preferences>
  );
}
