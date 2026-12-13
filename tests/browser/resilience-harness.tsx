import {StrictMode,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {HashRouter,Link,Route,Routes} from 'react-router-dom';
import {recoverableLazy} from '../../src/lib/recoverable-lazy';
import {RouteErrorBoundary} from '../../src/components/ui/RouteErrorBoundary';
import {InstallApp} from '../../src/components/ui/InstallApp';
import '../../src/styles/main.css';

declare global {interface Window {resilience:{failRender:boolean;events:unknown[]}}}
window.resilience={failRender:false,events:[]};
window.addEventListener('barberos-route-error',event=>window.resilience.events.push((event as CustomEvent).detail));
const initialUrl='/__resilience/lazy-initial.js';
const flakyUrl='/__resilience/lazy-flaky.js';
const Initial=recoverableLazy(()=>import(/* @vite-ignore */ initialUrl));
const Flaky=recoverableLazy(()=>import(/* @vite-ignore */ flakyUrl));
function RenderFault(){if(window.resilience.failRender)throw new Error('Synthetic RC15 render fault: SYNTHETIC_SECRET_RC15');return <h2>Renderização recuperada</h2>}
function Home(){return <h2>Início disponível</h2>}
createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter>
  <main><h1>Verificação isolada de resiliência RC15</h1><p>Somente dados sintéticos. Componentes de carregamento, recuperação e atualização são os módulos reais do aplicativo.</p>
    <nav className="inline-actions"><Link to="/app/initial">Abrir import inicial</Link><Link to="/app/flaky">Abrir import com falha</Link><Link to="/app/render">Abrir falha de renderização</Link><Link to="/app">Início de teste</Link></nav>
    <label>Rascunho na aba antiga<input aria-label="Rascunho na aba antiga"/></label>
    <RouteErrorBoundary scope="resilience"><Suspense fallback={<p role="status">Carregando módulo de teste…</p>}><Routes>
      <Route path="/app/initial" element={<section><Initial/></section>}/><Route path="/app/flaky" element={<section><Flaky/></section>}/><Route path="/app/render" element={<RenderFault/>}/><Route path="*" element={<Home/>}/>
    </Routes></Suspense></RouteErrorBoundary><InstallApp/>
  </main>
</HashRouter></StrictMode>);
