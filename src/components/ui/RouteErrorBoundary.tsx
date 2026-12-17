import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { retryLazyModules } from '../../lib/recoverable-lazy';
import { Button } from './index';
type Props = { children: ReactNode; resetKey: string; home: string };
type State = { failed: boolean; reference: string; module: boolean };
class Boundary extends Component<Props, State> {
  state: State = { failed: false, reference: '', module: false };
  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : '';
    const module = /dynamically imported module|importing a module script|loading chunk|module script|preload/i.test(message);
    const reference = `RC16-${module ? 'MOD' : 'UI'}-${Date.now().toString(36).toUpperCase()}`;
    return { failed: true, reference, module };
  }
  componentDidCatch(_error: unknown, _info: ErrorInfo) {
    // No exception message, URL query, customer data or stack is sent to logs or external services.
    window.dispatchEvent(new CustomEvent('barberos-route-error', { detail: { reference: this.state.reference, module: this.state.module } }));
  }
  componentDidUpdate(previous: Props) { if (previous.resetKey !== this.props.resetKey && this.state.failed) this.retry(); }
  retry = () => { retryLazyModules(); this.setState({ failed: false, reference: '', module: false }); };
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="panel route-recovery" role="alert" aria-labelledby="route-recovery-title">
      <h1 id="route-recovery-title">Não foi possível abrir esta tela</h1>
      <p>{this.state.module ? 'Uma parte do aplicativo não carregou. Tentar novamente recarrega a página e descarta dados não salvos. Confira as vendas antes de repetir um pagamento.' : 'Ocorreu um erro ao exibir o módulo. Você pode tentar novamente ou voltar ao início.'}</p>
      <div className="inline-actions"><Button onClick={this.state.module ? () => window.location.reload() : this.retry}>Tentar novamente</Button>{!this.state.module && <Button className="secondary" onClick={() => window.location.reload()}>Atualizar página</Button>}<Link className="btn secondary" to={this.props.home}>Voltar ao início</Link></div>
      <small className="muted">Referência para suporte: {this.state.reference}</small>
    </section>;
  }
}
export function RouteErrorBoundary({ children, scope = '' }: { children: ReactNode; scope?: string }) {
  const location = useLocation();
  return <Boundary resetKey={location.pathname + '|' + scope} home={location.pathname.startsWith('/admin') ? '/admin' : '/app'}>{children}</Boundary>;
}
