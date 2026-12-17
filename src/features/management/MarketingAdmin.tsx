import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, privateSignal } from '../../lib/api';
import {
  DEFAULT_MARKETING,
  marketingQuote,
  centsBR,
  type MarketingSettings,
  type MarketingMedia,
  type MarketingPeriod,
  safeMediaUrl,
} from '../../../shared/marketing';
import { Heading } from './common';
type Tab = 'overview' | 'pricing' | 'content' | 'media' | 'faq' | 'leads' | 'contact' | 'seo';
type Lead = {
  id: string;
  created_at: string;
  name: string;
  business: string;
  phone: string;
  staff: number;
  period: string;
  intent: string;
  total_cents: number;
  status: string;
  note: string;
  source: string;
};
const tabs: Record<Tab, string> = {
  overview: 'Visão geral',
  content: 'Textos e seções',
  media: 'Fotos e vídeos',
  pricing: 'Preços e planos',
  faq: 'Perguntas frequentes',
  leads: 'Interessados',
  contact: 'Contato e Stripe',
  seo: 'Identidade e SEO',
};
const tabDescriptions: Record<Tab, string> = {
  overview: 'Acompanhe o que está salvo, publicado e pronto para editar.',
  content: 'Ajuste as mensagens, a ordem e a visibilidade de cada parte do site.',
  media: 'Organize as imagens, os vídeos e os materiais exibidos na página.',
  pricing: 'Gerencie preços sem alterar os contratos existentes.',
  faq: 'Atualize as respostas exibidas na área de dúvidas.',
  leads: 'Acompanhe pessoas que solicitaram contato ou uma contratação.',
  contact: 'Defina WhatsApp, mensagens e integrações opcionais.',
  seo: 'Cuide da marca e de como o site aparece nos mecanismos de busca.',
};
const fields = [
  'hero',
  'features',
  'steps',
  'media',
  'pricing',
  'faq',
  'contact',
  'testimonials',
] as const;
const staffLabel = (value: number | string) =>
  Number(value) === 1 ? '1 profissional' : value + ' profissionais';
function feedback(error: unknown, fallback: string) {
  if (error instanceof TypeError) return 'Falha de comunicação. Confira a conexão e tente novamente.';
  return error instanceof Error ? error.message : fallback;
}
const brInput = (v: number) => (v / 100).toFixed(2).replace('.', ',');
const cents = (v: string) => {
  let x = v.trim().replace(/\s/g, '');
  if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
  const n = Number(x);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
};
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="marketing-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="marketing-card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function MarketingAdmin() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState<Tab>(
      requestedTab && Object.prototype.hasOwnProperty.call(tabs, requestedTab)
        ? (requestedTab as Tab)
        : 'overview',
    ),
    [saved, setSaved] = useState(''),
    [previewSize, setPreviewSize] = useState<'desktop' | 'mobile'>('desktop'),
    [draft, setDraft] = useState<MarketingSettings | null>(null),
    [published, setPublished] = useState<MarketingSettings | null>(null),
    [version, setVersion] = useState(0),
    [leads, setLeads] = useState<Lead[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [notice, setNotice] = useState(''),
    [preview, setPreview] = useState(''),
    [staff, setStaff] = useState(3),
    [term, setTerm] = useState<MarketingPeriod>('1'),
    [leadFilter, setLeadFilter] = useState(''),
    [revisions, setRevisions] = useState<{ version: number; published_at: string }[]>([]);
  const edit = (fn: (s: MarketingSettings) => void) =>
    setDraft((old) => {
      const next = structuredClone(old ?? DEFAULT_MARKETING);
      fn(next);
      return next;
    });
  const get = async () => {
    try {
      const v = await api<{
        draft: MarketingSettings;
        published: MarketingSettings | null;
        version: number;
      }>('/marketing/admin', { action: 'get', p: {} });
      setDraft(v.draft);
      setSaved(JSON.stringify(v.draft));
      setPublished(v.published);
      setVersion(v.version);
    } catch (e) {
      setErr(feedback(e, 'Erro ao carregar configuração.'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void get();
  }, []);
  const run = async (action: string, p: Record<string, unknown>, after?: () => void) => {
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      await api('/marketing/admin', { action, p });
      setNotice(action === 'publish' ? 'Site comercial publicado.' : 'Alteração salva.');
      after?.();
      return true;
    } catch (e) {
      setErr(feedback(e, 'Não foi possível concluir a ação.'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!draft) return false;
    const snapshot = JSON.stringify(draft);
    const ok = await run('save', { settings: draft });
    if (ok) setSaved(snapshot);
    return ok;
  };
  const publish = async () => {
    if (!draft) return;
    const ok = await save();
    if (ok)
      await run('publish', {}, () => {
        void get();
      });
  };
  const loadLeads = async () => {
    setErr('');
    try {
      const v = await api<{ leads: Lead[] }>('/marketing/admin', { action: 'leads', p: {} });
      setLeads(v.leads);
    } catch (e) {
      setErr(feedback(e, 'Erro ao carregar leads.'));
    }
  };
  useEffect(() => {
    if (tab === 'leads') void loadLeads();
    if (tab === 'overview')
      void api<{ revisions: { version: number; published_at: string }[] }>('/marketing/admin', {
        action: 'revisions',
        p: {},
      })
        .then((v) => setRevisions(v.revisions))
        .catch(() => {});
  }, [tab]);
  const input = (value: string, set: (v: string) => void, placeholder = '') => (
    <input value={value ?? ''} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
  );
  const area = (value: string, set: (v: string) => void) => (
    <textarea rows={3} value={value ?? ''} onChange={(e) => set(e.target.value)} />
  );
  const money = (value: number, set: (c: number) => void) => (
    <input
      type="text"
      inputMode="decimal"
      key={String(value)}
      defaultValue={brInput(value)}
      onBlur={(e) => {
        const n = cents(e.target.value);
        set(n);
        e.target.value = brInput(n);
      }}
    />
  );
  const checkbox = (checked: boolean, set: (v: boolean) => void) => (
    <input type="checkbox" checked={!!checked} onChange={(e) => set(e.target.checked)} />
  );
  const select = (value: string, set: (v: string) => void, opts: { value: string; label: string }[]) => (
    <select value={value} onChange={(e) => set(e.target.value)}>
      {opts.map((x) => (
        <option key={x.value} value={x.value}>
          {x.label}
        </option>
      ))}
    </select>
  );
  const dirty = !!draft && JSON.stringify(draft) !== saved;
  const unpublished = !!draft && JSON.stringify(draft) !== JSON.stringify(published);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    const next = searchParams.get('tab');
    if (next && Object.prototype.hasOwnProperty.call(tabs, next)) setTab(next as Tab);
  }, [searchParams]);
  useEffect(() => {
    if (!preview) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreview('');
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [preview]);
  const switchTab = (next: Tab) => {
    setTab(next);
    setSearchParams({ tab: next }, { replace: true });
  };
  const config = draft;
  if (loading) return <p>Carregando Site e vendas…</p>;
  if (!config)
    return (
      <>
        <Heading title="Site e vendas" />
        <p role="alert">{err || 'Execute a migration do Site Comercial e tente novamente.'}</p>
        <button className="btn" onClick={() => void get()}>
          Tentar novamente
        </button>
      </>
    );
  let quote;
  try {
    quote = marketingQuote(config.pricing, Math.min(staff, config.pricing.maxStaff), term);
  } catch {
    quote = null;
  }
  return (
    <div className="marketing-admin">
      <Heading
        title="Site e vendas"
        description="O centro de edição do site comercial, dos preços e das pessoas interessadas."
      />
      <div className="marketing-studio">
        <nav aria-label="Áreas do editor comercial" className="marketing-admin-nav">
          <span className="marketing-nav-eyebrow">WORKSPACE / SITE</span>
          {(Object.keys(tabs) as Tab[]).map((t, i) => (
            <button
              key={t}
              type="button"
              className={t === tab ? 'active' : ''}
              aria-current={t === tab ? 'page' : undefined}
              onClick={() => switchTab(t)}
            >
              <span className="marketing-nav-index">{String(i + 1).padStart(2, '0')}</span>
              {tabs[t]}
              <span aria-hidden="true" className="marketing-nav-arrow">
                ›
              </span>
            </button>
          ))}
          <div className="marketing-nav-foot">
            As alterações no rascunho não aparecem para visitantes até a publicação.
          </div>
        </nav>
        <section className="marketing-stage">
          <div className="marketing-stage-top">
            <div>
              <span className="marketing-stage-eyebrow">EDITOR DO SITE COMERCIAL</span>
              <h2>{tabs[tab]}</h2>
              <p>{tabDescriptions[tab]}</p>
            </div>
            <div className="marketing-state-labels">
              <span className={dirty ? 'marketing-state-dirty' : 'marketing-state-saved'}>
                {dirty ? 'Alterações não salvas' : 'Rascunho salvo'}
              </span>
              <span className="marketing-state-published">
                {version ? 'Público · v' + version : 'Site ainda não publicado'}
              </span>
              <span className={unpublished ? 'marketing-state-dirty' : 'marketing-state-saved'}>
                {unpublished ? 'Há alterações para publicar' : 'Igual ao site publicado'}
              </span>
            </div>
          </div>
          {err && (
            <div className="alert" role="alert">
              {err}
            </div>
          )}
          {notice && (
            <p className="marketing-success" role="status">
              {notice}
            </p>
          )}
          <div className="marketing-admin-actions">
            <a className="btn secondary" href="/" target="_blank" rel="noreferrer">
              Abrir site publicado
            </a>
            <button
              className="btn secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setErr('');
                try {
                  const v = await api<{ html: string }>('/marketing/admin', {
                    action: 'preview',
                    p: { settings: config },
                  });
                  setPreview(v.html);
                } catch (e) {
                  setErr(feedback(e, 'Prévia indisponível.'));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Prévia do rascunho
            </button>
            <button className="btn secondary" disabled={busy || !dirty} onClick={() => void save()}>
              Salvar rascunho
            </button>
            <button className="btn" disabled={busy} onClick={() => void publish()}>
              Publicar alterações
            </button>
          </div>
          {preview && (
            <div
              className="marketing-preview"
              role="dialog"
              aria-modal="true"
              aria-label="Prévia privada do rascunho"
            >
              <div className="marketing-preview-toolbar">
                <div>
                  <strong>Prévia do rascunho</strong>
                  <small>Não publicada · alterações visíveis só nesta prévia</small>
                </div>
                <div className="marketing-preview-actions">
                  <button
                    className={'btn secondary ' + (previewSize === 'desktop' ? 'is-selected' : '')}
                    type="button"
                    aria-pressed={previewSize === 'desktop'}
                    onClick={() => setPreviewSize('desktop')}
                  >
                    Desktop
                  </button>
                  <button
                    className={'btn secondary ' + (previewSize === 'mobile' ? 'is-selected' : '')}
                    type="button"
                    aria-pressed={previewSize === 'mobile'}
                    onClick={() => setPreviewSize('mobile')}
                  >
                    Celular
                  </button>
                  <button
                    autoFocus
                    className="btn secondary"
                    type="button"
                    onClick={() => setPreview('')}
                  >
                    Fechar
                  </button>
                </div>
              </div>
              <div className={'marketing-preview-canvas ' + previewSize}>
                <iframe title="Pré-visualização da landing" srcDoc={preview} sandbox="allow-scripts" />
              </div>
            </div>
          )}
          {tab === 'overview' && (
            <div className="marketing-columns">
              <Card title="Estado do site">
                <p>
                  Versão publicada: <strong>{version || 'nenhuma'}</strong>
                </p>
                <p>
                  Identidade pública: <strong>{published?.brand.name ?? 'Ainda não publicada'}</strong>
                </p>
                <p>
                  Contato: <strong>{config.contact.whatsapp || 'Não configurado'}</strong>
                </p>
                <p>
                  Checkout Stripe: <strong>{config.stripe.enabled ? 'Ativado' : 'Desativado'}</strong>
                </p>
                <p>
                  Avisos: mudanças de preços não alteram assinaturas existentes. O acesso continua
                  manual.
                </p>
              </Card>
              <Card title="Versões publicadas">
                {revisions.map((v) => (
                  <div key={v.version} className="marketing-band">
                    <span>
                      Versão {v.version} · {new Date(v.published_at).toLocaleString('pt-BR')}
                    </span>
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        if (!window.confirm('Restaurar esta configuração apenas como rascunho?')) return;
                        const ok = await run('restore', { version: v.version });
                        if (ok) void get();
                      }}
                    >
                      Restaurar rascunho
                    </button>
                  </div>
                ))}
              </Card>
              <Card title="Seções visíveis">
                {config.sectionOrder.map((k, i) => (
                  <div className="marketing-band" key={k}>
                    <span>
                      {
                        (
                          {
                            hero: 'Apresentação',
                            features: 'Recursos',
                            steps: 'Como começar',
                            media: 'Mídias',
                            pricing: 'Planos',
                            faq: 'Dúvidas',
                            contact: 'Contato',
                            testimonials: 'Depoimentos',
                          } as Record<string, string>
                        )[k]
                      }
                    </span>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={i === 0}
                      onClick={() =>
                        edit((s) => {
                          [s.sectionOrder[i - 1], s.sectionOrder[i]] = [
                            s.sectionOrder[i]!,
                            s.sectionOrder[i - 1]!,
                          ];
                        })
                      }
                    >
                      Mover para cima
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={i === config.sectionOrder.length - 1}
                      onClick={() =>
                        edit((s) => {
                          [s.sectionOrder[i], s.sectionOrder[i + 1]] = [
                            s.sectionOrder[i + 1]!,
                            s.sectionOrder[i]!,
                          ];
                        })
                      }
                    >
                      Mover para baixo
                    </button>
                  </div>
                ))}
                {fields.map((k) => (
                  <label className="marketing-check" key={k}>
                    {checkbox(config.sections[k] ?? false, (v) =>
                      edit((s) => {
                        s.sections[k] = v;
                      }),
                    )}
                    <span>
                      {
                        (
                          {
                            hero: 'Apresentação',
                            features: 'Funcionalidades',
                            steps: 'Como começar',
                            media: 'Mídia',
                            pricing: 'Preços',
                            faq: 'Dúvidas',
                            contact: 'Contato',
                            testimonials: 'Depoimentos reais',
                          } as Record<string, string>
                        )[k]
                      }
                    </span>
                  </label>
                ))}
              </Card>
            </div>
          )}
          {tab === 'pricing' && (
            <>
              <div className="marketing-columns">
                <Card title="Planos principais">
                  <Field label="Nome do plano Solo">
                    {input(config.pricing.soloTitle, (v) =>
                      edit((s) => {
                        s.pricing.soloTitle = v;
                      }),
                    )}
                  </Field>
                  <Field label="Descrição Solo">
                    {input(config.pricing.soloDescription, (v) =>
                      edit((s) => {
                        s.pricing.soloDescription = v;
                      }),
                    )}
                  </Field>
                  <Field label="Solo (R$/mês)">
                    {money(config.pricing.soloCents, (v) =>
                      edit((s) => {
                        s.pricing.soloCents = v;
                      }),
                    )}
                  </Field>
                  <Field label="Nome do plano Equipe">
                    {input(config.pricing.teamTitle, (v) =>
                      edit((s) => {
                        s.pricing.teamTitle = v;
                      }),
                    )}
                  </Field>
                  <Field label="Descrição Equipe">
                    {input(config.pricing.teamDescription, (v) =>
                      edit((s) => {
                        s.pricing.teamDescription = v;
                      }),
                    )}
                  </Field>
                  <Field label="Equipe até 3 (R$/mês)">
                    {money(config.pricing.teamCents, (v) =>
                      edit((s) => {
                        s.pricing.teamCents = v;
                      }),
                    )}
                  </Field>
                  <Field label="Máximo no simulador">
                    {select(
                      String(config.pricing.maxStaff),
                      (v) =>
                        edit((s) => {
                          s.pricing.maxStaff = Number(v);
                        }),
                      Array.from({ length: 28 }, (_, i) => ({
                        value: String(i + 3),
                        label: String(i + 3) + ' profissionais',
                      })),
                    )}
                  </Field>
                </Card>
                <Card title="Adicionais por faixa">
                  <p>
                    Informe quanto custa adicionar cada profissional dentro de uma faixa. O preço é
                    cumulativo.
                  </p>
                  {config.pricing.bands.map((b, i) => (
                    <div className="marketing-band" key={i}>
                      <Field label="De">
                        <input
                          type="number"
                          min={4}
                          max={30}
                          value={b.from}
                          onChange={(e) =>
                            edit((s) => {
                              s.pricing.bands[i]!.from = Number(e.target.value);
                            })
                          }
                        />
                      </Field>
                      <Field label="Até">
                        <input
                          type="number"
                          min={4}
                          max={30}
                          value={b.to}
                          onChange={(e) =>
                            edit((s) => {
                              s.pricing.bands[i]!.to = Number(e.target.value);
                            })
                          }
                        />
                      </Field>
                      <Field label="Adicional R$">
                        {money(b.incrementCents, (v) =>
                          edit((s) => {
                            s.pricing.bands[i]!.incrementCents = v;
                          }),
                        )}
                      </Field>
                      <button
                        className="btn secondary"
                        onClick={() =>
                          edit((s) => {
                            s.pricing.bands.splice(i, 1);
                          })
                        }
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                  <button
                    className="btn secondary"
                    onClick={() =>
                      edit((s) => {
                        const last = s.pricing.bands.at(-1)?.to ?? 3;
                        s.pricing.bands.push({
                          from: last + 1,
                          to: Math.min(30, last + 2),
                          incrementCents: 500,
                        });
                      })
                    }
                  >
                    Adicionar faixa
                  </button>
                </Card>
              </div>
              <div className="marketing-columns">
                {(['3', '12'] as const).map((period) => (
                  <Card title={period === '3' ? 'Trimestral' : 'Anual'} key={period}>
                    <Field label="Modelo de preço">
                      {select(
                        config.pricing.periods[period].mode,
                        (v) =>
                          edit((s) => {
                            s.pricing.periods[period].mode = v as 'percent' | 'fixed';
                          }),
                        [
                          { value: 'percent', label: 'Desconto percentual' },
                          { value: 'fixed', label: 'Total fixo por quantidade' },
                        ],
                      )}
                    </Field>
                    <Field label="Desconto (%) para regra percentual">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="50"
                        value={config.pricing.periods[period].discountPct}
                        onChange={(e) =>
                          edit((s) => {
                            s.pricing.periods[period].discountPct = Number(e.target.value);
                          })
                        }
                      />
                    </Field>
                    {config.pricing.periods[period].mode === 'fixed' && (
                      <>
                        <p>
                          Preço total específico para cada quantidade. Se não houver valor específico,
                          aplica-se o percentual configurado.
                        </p>
                        {Object.entries(config.pricing.periods[period].fixedTotals).map(([n, c]) => (
                          <div className="marketing-band" key={n}>
                            <span>{staffLabel(n)}</span>
                            {money(c, (v) =>
                              edit((s) => {
                                s.pricing.periods[period].fixedTotals[n] = v;
                              }),
                            )}
                            <button
                              className="btn secondary"
                              onClick={() =>
                                edit((s) => {
                                  delete s.pricing.periods[period].fixedTotals[n];
                                })
                              }
                            >
                              Excluir
                            </button>
                          </div>
                        ))}
                        <button
                          className="btn secondary"
                          onClick={() =>
                            edit((s) => {
                              s.pricing.periods[period].fixedTotals[String(staff)] = marketingQuote(
                                s.pricing,
                                staff,
                                period,
                              ).totalCents;
                            })
                          }
                        >
                          Adicionar valor para {staffLabel(staff)}
                        </button>
                      </>
                    )}
                  </Card>
                ))}
              </div>
              <Card title="Prévia do simulador">
                <div className="marketing-columns">
                  <Field label="Profissionais">
                    <input
                      type="range"
                      min={1}
                      max={config.pricing.maxStaff}
                      value={Math.min(staff, config.pricing.maxStaff)}
                      onChange={(e) => setStaff(Number(e.target.value))}
                    />
                    <strong>{Math.min(staff, config.pricing.maxStaff)}</strong>
                  </Field>
                  <Field label="Período">
                    {select(term, (v) => setTerm(v as MarketingPeriod), [
                      { value: '1', label: '1 mês' },
                      { value: '3', label: '3 meses' },
                      { value: '12', label: '1 ano' },
                    ])}
                  </Field>
                </div>
                {quote ? (
                  <div className="marketing-result">
                    <strong>{centsBR(quote.totalCents)}</strong>
                    <p>
                      Equivalente mensal: {centsBR(quote.equivalentMonthlyCents)} · Economia:{' '}
                      {centsBR(quote.savingCents)} ({quote.savingPct}%)
                    </p>
                  </div>
                ) : (
                  <p>Confira as faixas de adicionais.</p>
                )}
              </Card>
            </>
          )}
          {tab === 'content' && (
            <>
              <Card title="Chamada principal">
                <Field label="Frase superior">
                  {input(config.hero.eyebrow, (v) =>
                    edit((s) => {
                      s.hero.eyebrow = v;
                    }),
                  )}
                </Field>
                <Field label="Título principal">
                  {area(config.hero.title, (v) =>
                    edit((s) => {
                      s.hero.title = v;
                    }),
                  )}
                </Field>
                <Field label="Descrição">
                  {area(config.hero.description, (v) =>
                    edit((s) => {
                      s.hero.description = v;
                    }),
                  )}
                </Field>
                <Field label="Botão principal">
                  {input(config.hero.primaryLabel, (v) =>
                    edit((s) => {
                      s.hero.primaryLabel = v;
                    }),
                  )}
                </Field>
                <Field label="Botão secundário">
                  {input(config.hero.secondaryLabel, (v) =>
                    edit((s) => {
                      s.hero.secondaryLabel = v;
                    }),
                  )}
                </Field>
              </Card>
              <Card title="Títulos e visibilidade das seções">
                {fields.map((k) => (
                  <div key={k} className="marketing-band">
                    <label className="marketing-check">
                      {checkbox(config.sections[k] ?? false, (v) =>
                        edit((s) => {
                          s.sections[k] = v;
                        }),
                      )}
                      <span>{k}</span>
                    </label>
                    {k !== 'hero' && k !== 'testimonials' && (
                      <Field label="Título da seção">
                        {input(config.sectionTitles[k] ?? '', (v) =>
                          edit((s) => {
                            s.sectionTitles[k] = v;
                          }),
                        )}
                      </Field>
                    )}
                  </div>
                ))}
              </Card>
              <Card title="Recursos apresentados">
                {config.features.map((f, i) => (
                  <div className="marketing-edit" key={f.id}>
                    <label className="marketing-check">
                      {checkbox(f.visible, (v) =>
                        edit((s) => {
                          s.features[i]!.visible = v;
                        }),
                      )}
                      Visível
                    </label>
                    <Field label="Título">
                      {input(f.title, (v) =>
                        edit((s) => {
                          s.features[i]!.title = v;
                        }),
                      )}
                    </Field>
                    <Field label="Descrição">
                      {area(f.description, (v) =>
                        edit((s) => {
                          s.features[i]!.description = v;
                        }),
                      )}
                    </Field>
                    <button
                      className="btn secondary"
                      onClick={() =>
                        edit((s) => {
                          s.features.splice(i, 1);
                        })
                      }
                    >
                      Remover recurso
                    </button>
                    <button
                      className="btn secondary"
                      disabled={i === 0}
                      onClick={() =>
                        edit((s) => {
                          [s.features[i - 1], s.features[i]] = [s.features[i]!, s.features[i - 1]!];
                        })
                      }
                    >
                      Subir
                    </button>
                  </div>
                ))}
                <button
                  className="btn"
                  onClick={() =>
                    edit((s) => {
                      s.features.push({
                        id: crypto.randomUUID(),
                        title: 'Novo recurso',
                        description: 'Descreva o benefício.',
                        icon: 'info',
                        visible: true,
                      });
                    })
                  }
                >
                  Adicionar recurso
                </button>
              </Card>
            </>
          )}
          {tab === 'content' && (
            <Card title="Depoimentos reais (opcional)">
              <p>Publique apenas depoimentos verdadeiros, com autorização da pessoa.</p>
              {config.testimonials.map((t, i) => (
                <div className="marketing-edit" key={t.id}>
                  <Field label="Autor">
                    {input(t.author, (v) =>
                      edit((s) => {
                        s.testimonials[i]!.author = v;
                      }),
                    )}
                  </Field>
                  <Field label="Identificação">
                    {input(t.role, (v) =>
                      edit((s) => {
                        s.testimonials[i]!.role = v;
                      }),
                    )}
                  </Field>
                  <Field label="Depoimento">
                    {area(t.quote, (v) =>
                      edit((s) => {
                        s.testimonials[i]!.quote = v;
                      }),
                    )}
                  </Field>
                  <label className="marketing-check">
                    {checkbox(t.visible, (v) =>
                      edit((s) => {
                        s.testimonials[i]!.visible = v;
                      }),
                    )}
                    Visível
                  </label>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      edit((s) => {
                        s.testimonials.splice(i, 1);
                      })
                    }
                  >
                    Remover depoimento
                  </button>
                </div>
              ))}
              <button
                className="btn secondary"
                onClick={() =>
                  edit((s) => {
                    s.testimonials.push({
                      id: crypto.randomUUID(),
                      author: '',
                      role: '',
                      quote: '',
                      visible: false,
                    });
                  })
                }
              >
                Adicionar depoimento
              </button>
            </Card>
          )}
          {tab === 'faq' && (
            <Card title="Central de dúvidas">
              <p>
                As respostas publicadas ficam visíveis na landing e podem ser encontradas pela busca.
              </p>
              {config.faq.map((f, i) => (
                <div className="marketing-edit" key={f.id}>
                  <label className="marketing-check">
                    {checkbox(f.visible, (v) =>
                      edit((s) => {
                        s.faq[i]!.visible = v;
                      }),
                    )}
                    Visível
                  </label>
                  <Field label="Categoria">
                    {input(f.category, (v) =>
                      edit((s) => {
                        s.faq[i]!.category = v;
                      }),
                    )}
                  </Field>
                  <Field label="Pergunta">
                    {input(f.question, (v) =>
                      edit((s) => {
                        s.faq[i]!.question = v;
                      }),
                    )}
                  </Field>
                  <Field label="Resposta">
                    {area(f.answer, (v) =>
                      edit((s) => {
                        s.faq[i]!.answer = v;
                      }),
                    )}
                  </Field>
                  <button
                    className="btn secondary"
                    disabled={i === 0}
                    onClick={() =>
                      edit((s) => {
                        [s.faq[i - 1], s.faq[i]] = [s.faq[i]!, s.faq[i - 1]!];
                      })
                    }
                  >
                    Subir
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      edit((s) => {
                        s.faq.splice(i, 1);
                      })
                    }
                  >
                    Excluir dúvida
                  </button>
                </div>
              ))}
              <button
                className="btn"
                onClick={() =>
                  edit((s) => {
                    s.faq.push({
                      id: crypto.randomUUID(),
                      category: 'Geral',
                      question: 'Nova pergunta',
                      answer: 'Resposta da pergunta.',
                      visible: true,
                    });
                  })
                }
              >
                Adicionar pergunta
              </button>
            </Card>
          )}
          {tab === 'media' && (
            <Card title="Galeria de fotos e vídeos">
              <p>
                Imagens JPEG, PNG ou WebP até 4 MiB, vídeos MP4/WebM até 25 MiB ou links do YouTube. O upload utiliza o
                Storage já conectado ao projeto.
              </p>
              <Field label="Enviar arquivo">
                <input
                  type="file"
                  disabled={busy}
                  accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    e.target.value = '';
                    setNotice('');
                    setBusy(true);
                    setErr('');
                    try {
                      const signed = await api<{ signedUrl: string; url: string }>('/marketing/admin', {
                        action: 'upload_sign',
                        p: { mime: file.type, size: file.size },
                      });
                      const res = await fetch(signed.signedUrl, {
                        signal: AbortSignal.any([privateSignal(),AbortSignal.timeout(90000)]),
                        credentials: 'omit',
                        redirect: 'error',
                        method: 'PUT',
                        headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
                        body: file,
                      });
                      if ([400, 401, 403].includes(res.status))
                        throw Error(
                          'Autorização de envio recusada ou expirada. Selecione o arquivo novamente.',
                        );
                      if (res.status === 413) throw Error('O arquivo excede o limite do Storage.');
                      if (!res.ok)
                        throw Error(
                          'O Storage não confirmou o envio. Confira o arquivo e tente novamente.',
                        );
                      edit((s) =>
                        s.media.push({
                          id: crypto.randomUUID(),
                          type: file.type.startsWith('image/') ? 'image' : 'video',
                          url: signed.url,
                          title: file.name,
                          description: '',
                          alt: '',
                          visible: true,
                          order: s.media.length,
                        }),
                      );
                      setNotice('Upload concluído. Salve o rascunho para manter a mídia.');
                    } catch (e) {
                      setErr(
                        e instanceof TypeError
                          ? 'Falha de conexão no envio. Confira a rede e a origem do Storage autorizada no site.'
                          : e instanceof DOMException
                            ? 'O envio demorou demais. Tente novamente.'
                            : feedback(e, 'Não foi possível enviar o arquivo.'),
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </Field>
              <button
                className="btn secondary"
                onClick={() =>
                  edit((s) => {
                    s.media.push({
                      id: crypto.randomUUID(),
                      type: 'youtube',
                      url: '',
                      title: 'Demonstração',
                      description: '',
                      alt: '',
                      visible: false,
                      order: s.media.length,
                    });
                  })
                }
              >
                Adicionar link do YouTube
              </button>
              {config.media.map((m, i) => (
                <div className="marketing-edit" key={m.id}>
                  <div className="marketing-media-header">
                    <div className="marketing-media-thumbnail">
                      {m.type === 'image' && safeMediaUrl(m.url) ? (
                        <img src={m.url} alt={m.alt || m.title || 'Prévia do arquivo'} loading="lazy" />
                      ) : m.type === 'video' && safeMediaUrl(m.url) ? (
                        <video src={m.url} preload="none" muted />
                      ) : (
                        <span>{m.type === 'youtube' ? 'YouTube' : 'Sem prévia'}</span>
                      )}
                    </div>
                    <div>
                      <strong>{m.title || 'Mídia sem título'}</strong>
                      <span>{m.visible ? 'Visível ao publicar' : 'Oculta da landing'}</span>
                    </div>
                  </div>
                  <Field label="Tipo">
                    {select(
                      m.type,
                      (v) =>
                        edit((s) => {
                          s.media[i]!.type = v as MarketingMedia['type'];
                        }),
                      [
                        { value: 'image', label: 'Imagem' },
                        { value: 'video', label: 'Vídeo' },
                        { value: 'youtube', label: 'YouTube' },
                      ],
                    )}
                  </Field>
                  <Field label="URL">
                    {input(m.url, (v) =>
                      edit((s) => {
                        s.media[i]!.url = v;
                      }),
                    )}
                  </Field>
                  <Field label="Título">
                    {input(m.title, (v) =>
                      edit((s) => {
                        s.media[i]!.title = v;
                      }),
                    )}
                  </Field>
                  <Field label="Descrição">
                    {area(m.description, (v) =>
                      edit((s) => {
                        s.media[i]!.description = v;
                      }),
                    )}
                  </Field>
                  <Field label="Texto alternativo">
                    {input(m.alt, (v) =>
                      edit((s) => {
                        s.media[i]!.alt = v;
                      }),
                    )}
                  </Field>
                  <label className="marketing-check">
                    {checkbox(m.visible, (v) =>
                      edit((s) => {
                        s.media[i]!.visible = v;
                      }),
                    )}
                    Visível
                  </label>
                  <button
                    className="btn secondary"
                    disabled={i === 0}
                    onClick={() =>
                      edit((s) => {
                        [s.media[i - 1], s.media[i]] = [s.media[i]!, s.media[i - 1]!];
                        s.media.forEach((x, j) => (x.order = j));
                      })
                    }
                  >
                    Mover para cima
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      edit((s) => {
                        s.media.splice(i, 1);
                      })
                    }
                  >
                    Remover da página
                  </button>
                </div>
              ))}
            </Card>
          )}
          {tab === 'contact' && (
            <>
              <Card title="Contato e teste de 3 dias">
                <Field label="WhatsApp comercial com DDI">
                  {input(config.contact.whatsapp, (v) =>
                    edit((s) => {
                      s.contact.whatsapp = v;
                    }),
                  )}
                </Field>
                <Field label="Forma de contato">
                  {select(
                    config.contact.mode,
                    (v) =>
                      edit((s) => {
                        s.contact.mode = v as 'direct' | 'form';
                      }),
                    [
                      { value: 'form', label: 'Formulário breve + WhatsApp' },
                      { value: 'direct', label: 'Abrir WhatsApp diretamente' },
                    ],
                  )}
                </Field>
                <Field label="Mensagem para teste (use {staff}, {period}, {total})">
                  {area(config.contact.testMessage, (v) =>
                    edit((s) => {
                      s.contact.testMessage = v;
                    }),
                  )}
                </Field>
                <Field label="Mensagem para contratação">
                  {area(config.contact.buyMessage, (v) =>
                    edit((s) => {
                      s.contact.buyMessage = v;
                    }),
                  )}
                </Field>
                <p>
                  O teste dura 3 dias e começa quando você liberar o acesso. Não são realizadas cobranças
                  reais neste painel.
                </p>
              </Card>
              <Card title="Checkout opcional via Stripe">
                <label className="marketing-check">
                  {checkbox(config.stripe.enabled, (v) =>
                    edit((s) => {
                      s.stripe.enabled = v;
                    }),
                  )}
                  Ativar links de compra que correspondam exatamente aos preços publicados
                </label>
                {config.stripe.links.map((l, i) => (
                  <div className="marketing-edit" key={i}>
                    <Field label="Profissionais">
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={l.staff}
                        onChange={(e) =>
                          edit((s) => {
                            s.stripe.links[i]!.staff = Number(e.target.value);
                          })
                        }
                      />
                    </Field>
                    <Field label="Período">
                      {select(
                        l.period,
                        (v) =>
                          edit((s) => {
                            s.stripe.links[i]!.period = v as MarketingPeriod;
                          }),
                        [
                          { value: '1', label: '1 mês' },
                          { value: '3', label: '3 meses' },
                          { value: '12', label: '1 ano' },
                        ],
                      )}
                    </Field>
                    <Field label="Total configurado no link (R$)">
                      {money(l.totalCents, (v) =>
                        edit((s) => {
                          s.stripe.links[i]!.totalCents = v;
                        }),
                      )}
                    </Field>
                    <Field label="Link Stripe">
                      {input(l.url, (v) =>
                        edit((s) => {
                          s.stripe.links[i]!.url = v;
                        }),
                      )}
                    </Field>
                    <Field label="Texto do botão">
                      {input(l.label, (v) =>
                        edit((s) => {
                          s.stripe.links[i]!.label = v;
                        }),
                      )}
                    </Field>
                    <button
                      className="btn secondary"
                      onClick={() =>
                        edit((s) => {
                          s.stripe.links.splice(i, 1);
                        })
                      }
                    >
                      Excluir link
                    </button>
                  </div>
                ))}
                <button
                  className="btn secondary"
                  onClick={() =>
                    edit((s) => {
                      s.stripe.links.push({
                        staff: 1,
                        period: '1',
                        totalCents: s.pricing.soloCents,
                        url: '',
                        label: 'Comprar acesso',
                      });
                    })
                  }
                >
                  Adicionar link de pagamento
                </button>
                <p>
                  Sem link compatível, o visitante será encaminhado ao WhatsApp. A liberação é manual.
                </p>
              </Card>
            </>
          )}
          {tab === 'seo' && (
            <div className="marketing-columns">
              <Card title="Identidade pública">
                <Field label="Nome da marca">
                  {input(config.brand.name, (v) =>
                    edit((s) => {
                      s.brand.name = v;
                    }),
                  )}
                </Field>
                <Field label="Logo (URL HTTPS)">
                  {input(config.brand.logoUrl, (v) =>
                    edit((s) => {
                      s.brand.logoUrl = v;
                    }),
                  )}
                </Field>
                <Field label="Favicon (URL HTTPS)">
                  {input(config.brand.faviconUrl, (v) =>
                    edit((s) => {
                      s.brand.faviconUrl = v;
                    }),
                  )}
                </Field>
                <Field label="Cor de destaque">
                  {input(config.brand.accent, (v) =>
                    edit((s) => {
                      s.brand.accent = v;
                    }),
                  )}
                </Field>
              </Card>
              <Card title="Pesquisa e compartilhamento">
                <Field label="Título para Google">
                  {input(config.seo.title, (v) =>
                    edit((s) => {
                      s.seo.title = v;
                    }),
                  )}
                </Field>
                <Field label="Descrição para Google">
                  {area(config.seo.description, (v) =>
                    edit((s) => {
                      s.seo.description = v;
                    }),
                  )}
                </Field>
                <Field label="Imagem de compartilhamento (URL HTTPS)">
                  {input(config.seo.imageUrl, (v) =>
                    edit((s) => {
                      s.seo.imageUrl = v;
                    }),
                  )}
                </Field>
                <Field label="Domínio canônico, apenas depois de conectar DNS/Vercel">
                  {input(
                    config.seo.canonicalOrigin,
                    (v) =>
                      edit((s) => {
                        s.seo.canonicalOrigin = v;
                      }),
                    'https://seudominio.com',
                  )}
                </Field>
                <p>O domínio real deve ser conectado à Vercel. Este campo não configura DNS.</p>
              </Card>
            </div>
          )}
          {tab === 'leads' && (
            <Card title="Central de interessados">
              <div className="marketing-lead-head">
                <button className="btn secondary" onClick={() => void loadLeads()}>
                  Atualizar interessados
                </button>
                <input
                  placeholder="Pesquisar nome, barbearia ou telefone"
                  aria-label="Pesquisar interessados"
                  value={leadFilter}
                  onChange={(e) => setLeadFilter(e.target.value)}
                />
              </div>
              {leads
                .filter((l) =>
                  [l.name, l.business, l.phone]
                    .join(' ')
                    .toLowerCase()
                    .includes(leadFilter.toLowerCase()),
                )
                .map((l) => (
                  <div key={l.id} className="marketing-edit">
                    <strong>
                      {l.name} — {l.business}
                    </strong>
                    <p>
                      {staffLabel(l.staff)} · {String(l.period) === '1' ? '1 mês' : l.period + ' meses'}{' '}
                      · {centsBR(l.total_cents)} · {l.intent === 'test' ? 'Teste' : 'Contratação'} ·{' '}
                      {new Date(l.created_at).toLocaleString('pt-BR')}
                    </p>
                    <a
                      className="btn secondary"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={'https://wa.me/' + l.phone.replace(/\D/g, '')}
                    >
                      Abrir WhatsApp
                    </a>
                    <Field label="Situação">
                      {select(
                        l.status,
                        (v) => {
                          setLeads((a) => a.map((x) => (x.id === l.id ? { ...x, status: v } : x)));
                          void run('lead_update', { id: l.id, status: v, note: l.note });
                        },
                        [
                          { value: 'new', label: 'Interesse registrado' },
                          { value: 'contacted', label: 'Contato realizado' },
                          { value: 'trial', label: 'Teste liberado' },
                          { value: 'customer', label: 'Cliente convertido' },
                          { value: 'lost', label: 'Perdido' },
                          { value: 'archived', label: 'Arquivado' },
                        ],
                      )}
                    </Field>
                    <Field label="Anotação interna">
                      {area(l.note || '', (v) =>
                        setLeads((a) => a.map((x) => (x.id === l.id ? { ...x, note: v } : x))),
                      )}
                    </Field>
                    <button
                      className="btn secondary"
                      onClick={() =>
                        void run('lead_update', { id: l.id, status: l.status, note: l.note })
                      }
                    >
                      Salvar anotação
                    </button>
                    <button
                      className="btn secondary"
                      onClick={() => {
                        if (window.confirm('Excluir este lead permanentemente?'))
                          void run('lead_delete', { id: l.id }, () => void loadLeads());
                      }}
                    >
                      Excluir
                    </button>
                  </div>
                ))}
              {!leads.length && <p>Não há interessados registrados.</p>}
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
