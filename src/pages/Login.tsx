import {ApiError} from '../lib/api';
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Sun, Moon } from 'lucide-react';
import { LegalLinks } from '../features/management/Privacy';
import { PasswordInput } from '../components/ui/PasswordInput';
import { useAuth } from '../features/auth/session';
import { Brand, Button, Alert } from '../components/ui';
import { usePreferences } from '../app/preferences';

export function Login() {
  const { session, login, notice } = useAuth(),
    { prefs, set } = usePreferences(),
    navigate = useNavigate();
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [blockedUntil,setBlockedUntil]=useState(0),[remaining,setRemaining]=useState(0);
  useEffect(()=>{if(!blockedUntil)return;const tick=()=>{const seconds=Math.max(0,Math.ceil((blockedUntil-Date.now())/1000));setRemaining(seconds);if(!seconds)setBlockedUntil(0);};tick();const id=window.setInterval(tick,1000);return()=>window.clearInterval(id);},[blockedUntil]);
  if (session)
    return <Navigate to={session.context.admin ? '/admin' : '/app'} replace />;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || Date.now()<blockedUntil) return;
    setBusy(true);
    setError('');
    try {
      const c = await login(email, password);
      setPassword('');
      navigate(c.admin ? '/admin' : '/app', { replace: true });
    } catch (e) {
      if(e instanceof ApiError&&e.status===429&&e.retryAfter!==undefined&&e.retryAfter>0){setRemaining(e.retryAfter);setBlockedUntil(Date.now()+e.retryAfter*1000);}
      setError(e instanceof ApiError ? e.message : 'A tentativa de acesso foi interrompida. Confira a conexão e tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <div className="login-stage" aria-hidden="true">
        <div className="orbit-art">
          {Array.from({ length: 13 }, (_, i) => (
            <i key={i} style={{ inset: i * 2.85 + '%' }} />
          ))}
        </div>
      </div>
      <header className="login-top">
        <Brand />
        <Button
          className="icon-btn secondary"
          aria-label="Alterar tema"
          onClick={() =>
            set({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })
          }
        >
          {prefs.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </Button>
      </header>
      <section className="login-card">
        <div className="login-key">
          <KeyRound size={23} />
        </div>
        <div>
          <h1>Entre na sua conta</h1>
          <p className="muted">Acesse o seu painel BarberOS.</p>
        </div>
        {(error || notice) && <Alert>{error || notice}</Alert>}
        <form onSubmit={submit}>
          <label>
            E-mail
            <input
              type="email"
              autoComplete="username"
              placeholder="seu@email.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Senha
            <PasswordInput
              autoComplete="current-password"
              placeholder="Sua senha"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <Button disabled={busy||remaining>0} type="submit">
            {busy ? 'Verificando acesso…' : remaining>0?`Aguarde ${remaining}s`:'Entrar'} <ArrowRight size={17} />
          </Button>
        </form>
        <p className="login-foot">
          Esqueceu a senha? Solicite a redefinição ao administrador da sua barbearia.
        </p>
      </section>
      <footer className="login-legal">
        <LegalLinks />
      </footer>
    </main>
  );
}
