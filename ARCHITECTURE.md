# Atualização RC12.3

Reuso de componentes e API existentes. Jornada normalizada em shared/staff-week.ts no cliente e servidor; SQL valida novamente e grava junto do vínculo. Comprovantes obtidos por RPC autorizada, PDF/XLSX gerados no navegador sem dependências novas, logo opcional com fallback. Editor visual unificado para capa e galeria.

---

# Adendo RC12

Reaproveita funções financeiras originais, mesma chave por ocorrência, autorização de unidade/owner no SQL, ranking com projeção monetária restrita no servidor. Sem novas dependências ou cron. Veja `docs/REVISAO_RC12.md`.

# RC11 — extensão incremental

Reuso da API existente; abas usam query string e montagem sob demanda; editor reutiliza page RPC e valida owner/unit no servidor e PostgreSQL. Canvas local antes do upload. Vendas manuais usam tenant_sales + tenant_receipts, sem ledger paralelo; metadados em tenant_manual_sales. Histórico paginado em RPC protegida. Nenhuma biblioteca nova. SQL não homologado: 046–048.

# Arquitetura da RC8

A RC8 preserva o aplicativo React/Vite, a API TypeScript de mesma origem, os cookies de sessão e as RPCs da RC7.

- **Carregamento.** `src/app/App.tsx` usa rotas com importação dinâmica. O login, a verificação de acesso e o layout comum formam a entrada. A área privada mantém o cabeçalho e o menu durante o carregamento de um módulo.
- **Temas e navegação.** `src/styles/design.css` define superfícies, tipografia, cores semânticas, gráficos, dimensões de toque e movimento reduzido. Inter é servida no próprio pacote. `WorkspacePreferences` separa modo compacto, foco, recolhimento e navegação móvel por usuário, com leitura das preferências legadas. Os favoritos e a ordem do dashboard usam as chaves da RC7. Tema e preferências não autenticam o usuário.
- **Leituras.** `src/lib/query-cache.ts` identifica uma consulta pelo contexto de sessão, domínio, ação e parâmetros. Uma mutação invalida a ação ou os domínios dependentes. Uma atualização manual recarrega a consulta selecionada. Mudança de contexto descarta o cache privado. O catálogo público é reutilizável por até 30 segundos por slug. As consultas de disponibilidade e de movimentos financeiros críticos não têm TTL positivo. A disponibilidade é novamente verificada pelo banco ao confirmar a reserva.
- **Sessão.** Validações simultâneas na mesma aba compartilham uma solicitação. A revalidação periódica pausa com a página oculta e retoma ao voltar. A API continua verificando a sessão, o aceite e o escopo em cada operação protegida.
- **Financeiro.** A visão geral usa a RPC `workspace/finance_summary`. Caixa, cobranças e outros detalhes continuam nas abas operacionais. A lista de entradas a classificar só é consultada ao expandir. O gráfico circular usa valores positivos. Quando existem valores negativos, o ranking mostra os valores com sinal.
- **Gráficos.** `Charts.tsx` calcula escalas a partir das séries recebidas. Agrupamentos de períodos longos somam os dias, com o intervalo no tooltip. A tabela paginada permanece na granularidade diária. Faturamento por competência e recebimentos por dia mantêm legendas distintas.
- **Agenda.** A grade reaproveita a projeção de eventos por data e o formatador do fuso da unidade. O kanban mantém a ordenação cronológica dos estados ativos e a ordem inversa dos encerrados, com desempate por ID.
- **Agendamento público.** Os três passos guardam a seleção no estado da página. Horários são consultados exclusivamente no passo de horário, com data válida e profissional escolhido. O editor, a página publicada e a prévia usam o mesmo componente. O logo opcional é o único arquivo visual público apresentado.

A correção de banco da RC8 desambigua a referência ao cliente na movimentação avulsa. O contrato da API, os cálculos em centavos e a validação da unidade são os existentes. A definição e os testes específicos estão descritos em `DATABASE.md`.

<details>
<summary>Histórico técnico até a RC7</summary>

# Complemento RC3 — 27/11/2026

A SPA mantém React/Vite e API mesma origem. ModuleNavigation e HomeDashboard usam preferências locais por usuário; consulta de autorização continua no servidor. As migrations 023–027 acrescentam flags, documentos legais e aceite, caixa e checkout transacional, dashboard. O endpoint público de documentos projeta exclusivamente conteúdo publicado vigente e identificação pública. RPC privadas validam ator, e ready_actor ganha a barreira de aceite; a API devolve 428 para exigir nova confirmação. A publicação deve ocorrer após revisão e testes. O cache permanece temporário para dados privados e o service worker armazena apenas assets estáticos. A integração nova não está homologada em banco isolado; detalhes de limitações em docs/REVISAO_FINAL.md.

---

## Histórico anterior (pode estar desatualizado)

# Adendo RC2 — arquitetura implementada (25/11/2026)

A arquitetura aprovada permanece React/TypeScript/Vite, API própria, Supabase/PostgreSQL, RLS e cookies HttpOnly. O Super Admin mantém `AdminRC2`, com cadastro em etapas, diretório e detalhe, preferências e rascunhos por usuário (24h, whitelist de campos sem senhas). `onboarding.ts` valida e faz preflight antes do Auth; o nonce vincula o proprietário criado à operação, a RPC grava organização/assinatura/unidade em transação. Chaves opacas `sb_secret_` seguem somente no apikey; logs não incluem payloads/segredos.

- `workspace`: agenda e ocupações sem detalhes de outra unidade, histórico paginado de clientes, consentimento, revogação de link e financeiro consolidado por escopo e permissões. Agregações no servidor.
- `business`: fornecedores, transferências, recorrências, extrato, recepção, módulos e notificações. RLS direta fechada; RPC autorizada por contexto e unidade.
- `checkout`, `benefits`, `attendance_items`: checkout transacional de atendimento concluído + produtos, cálculo no banco, ledger único e comissão por snapshot, resgate/uso de benefícios, serviços extras bloqueados pelo mesmo lock e restrição de agenda. 019/021 ainda não homologadas/aplicadas.
- `page/upload`: admin somente, tipo e assinatura de imagem PNG/JPEG/WebP, 1MB, nome aleatório, bucket público de materiais de divulgação (020 pendente); o bucket privado existente não é alterado.
- Cache em memória por contexto e parâmetros, deduplicação, invalidação seletiva por domínio após mutação, geração de segurança e limpeza em mudança de conta/revogação detectada. Dados sensíveis mantêm validação no servidor e disponibilidade sem TTL. Preferências e rascunhos autorizados somente em armazenamento local; SW não cacheia API/HTML privado.
- Relatórios e comprovantes geram OOXML XLSX e PDF no cliente a partir de dados autorizados; exportações passam por verificação de permissão e auditoria. Sem CSV como substituição.
- Central de notificações consulta eventos reais; som em primeiro plano e preferências. Push em segundo plano não implementado. PWA com cache de estáticos e atualização explícita.

Não há automação de WhatsApp. As lacunas de segurança/funcionalidade e homologação estão em `docs/REVISAO_RC2.md`. A arquitetura histórica abaixo é mantida para referência.

# Arquitetura adicional RC1

A mesma API cookie HttpOnly e RPCs com autorização por usuário/unidade é preservada. `owner_units`, `finance`, `commission`, `pos`, `mixed_payment`, `relationship`, `club`, `reports` são novos domínios; páginas privadas sob `/app`; avaliação pública em `/avaliar/:token`. Vendas e recebimentos de atendimento/clube usam ledger único, sem receita duplicada; caixa físico separado; estoque e recebimentos com travas transacionais. Cache apenas em memória, escopo pelo contexto autenticado e parâmetros, TTL curto, deduplicação e invalidação. SW só estáticos públicos, não APIs nem dados privados; sem confirmação offline. A autorização precisa de homologação SQL real. Ver relatório RC1 para lacunas e decisões (ex.: cobertura integral do clube, dias fixos, CSV, impressão PDF, sem MFA UI).

## Histórico arquitetural

# BarberOS V1.0 — Arquitetura proposta

Estado: planejamento aprovado; código da Etapa 01 entregue sem homologação. REQUIREMENTS.md é a fonte normativa integral. As seções conceituais a seguir continuam válidas; a implementação real e diferenças estão no apêndice e em docs/REVISAO_ETAPA01.md. Nenhuma infraestrutura remota foi implantada.

## 1. Referências examinadas
- Kit: 14 arquivos, instrução inicial, requisitos integrais, imagem e 11 comandos TXT de planejamento/etapas/revisão/entrega (além do guia inicial). Preservados nesta pasta.
- FixFlowOS V7.5: 7.221 entradas inventariadas; 170 arquivos regulares extraídos sem erros, 33 entradas não regulares/diretórios e 7.018 entradas excluídas (.env real, node_modules e dist). Não executar nem importar código, dados, binários ou credenciais da referência. A análise é estática e focada no código próprio, não auditoria linha a linha de dependências.
- `src/App.jsx`, `components/Shell.jsx`, `Ui.jsx`, `Preferences.jsx`, `styles.css`: menus agrupados, guardas, topbar, componentes compartilhados, tema e modos compactos. Manter densidade e hierarquia, não copiar CSS acumulado (gradientes e verde/teal divergem da paleta obrigatória).
- `pages/Dashboard.jsx`, `Finance.jsx`, `Cash.jsx`, `Inventory.jsx`, `Sales.jsx`, `Reports.jsx`, `Team.jsx`, `SuperAdmin.jsx`, `components/SuperAdminPlus.jsx`: inspiração de fluxos e separação de administração, caixa, finanças, relatórios e equipe. Trocar domínio de assistência técnica por agenda, atendimento e serviços de barbearia. Não importar OS, IMEI, checklists técnicos ou Android nativo.
- `server/handler.js`, `policy.js`, `plans.js`, `supabase-db.js`, `supabase/001_document_store.sql`: regras de servidor, controle por cargo, idempotência e commits otimistas; fachada Firestore sobre `ffos_documents` JSONB com RPCs. Não reutilizar esse modelo nem o handler monolítico; o novo domínio exige FKs, constraints, RLS por organização/unidade e transações específicas. `qty` restringe inteiros: estoque novo exige frações. Planos legados incluem semanal/vitalício, não previstos para SaaS BarberOS.
- `src/lib/useData.jsx`, `cache-policy.js`, `local-cache.js`, `public/sw.js`: paginação e invalidação úteis como ideia; cache IndexedDB de coleções comerciais não será replicado. PWA guarda apenas shell/assets públicos. Indicadores não podem depender de páginas carregadas.
- `mds/GUIA_FIXFLOWOS_V7_5.md` e README: candidata a homologação, 124 testes reportados, build/integração Supabase não validados; identidade visual por loja incompleta e agregações limitadas. Não são resultados do BarberOS. Não reexecutamos testes da referência.

## 2. Stack e fronteiras
React + TypeScript estrito + Vite + Tailwind + Lucide + React Router. Supabase Auth, PostgreSQL e Storage. API própria TypeScript sob `/api/v1`, no mesmo domínio, adaptadores Vercel Functions e desenvolvimento local compartilhando handlers. Modular monolith, não microsserviços; migrações incrementais. Selecionar Node LTS compatível e versões estáveis na etapa 01, fixar lockfile; validar documentação/changelog antes de implementar. Sugestões a validar: Zod (contratos), TanStack Query (cache em memória), Vitest, Playwright e pgTAP; evitar bibliotecas redundantes. Vercel SPA fallback depois das rotas API, sem reescrever chamadas API para HTML. Ambientes local/homologação/produção separados, sem dados reais em preview; sem deploy nesta etapa.

Fluxo: navegador -> API mesma origem -> autenticação, autorização atual, validação -> serviço de domínio -> repositório/RPC PostgreSQL -> resposta DTO mínima. Preferir acesso com identidade do usuário e RLS, sem CRUD genérico privilegiado. Secret key somente para criação Auth e operações estritamente autorizadas; como ignora RLS, restringir pontos de uso e testar separadamente. Operações públicas usam endpoints limitados e transações dedicadas; não conceder acesso anônimo às tabelas privadas. Storage separado para mídia publicada e objetos privados; validar tamanho, MIME real, escopo, nomes e URLs assinadas quando necessário. Sem credenciais em VITE_* exceto chave publicável e URL.

## 3. Rotas e experiência
- `/login`, `/app/*`: painel privado; `/admin/*`: layout e guarda exclusivos; sem cadastro público. `/b/:slug`: página de uma unidade publicada; `/reserva/:token`: gerenciamento de reserva sem conta. Links de avaliações individuais (rota definitiva na etapa 06). Rotas privadas não autorizadas exibem 403/estado adequado; não montar telas fictícias antes de sua etapa.
- App: Principal (visão geral, agenda, atendimentos, fila); Relacionamento (clientes, fidelidade, clube, recuperação, avaliações); Operação (PDV, serviços, estoque, fornecedores); Gestão (caixa, financeiro, comissões, equipe/permissões, metas, relatórios, ranking, diário); Sistema (configurações, minha conta, suporte WhatsApp). Seletor Todas as unidades / unidade; escrita exige unidade explícita para fatos operacionais. Preferências/membros/plano são operações de organização ou plataforma, não forçar unidade fictícia. Menu e dados filtrados por permissão e módulo; desativação preserva história, não restringir por plano comercial.
- Admin: visão geral, proprietários/unidades, planos/assinaturas, cobrança, finanças da plataforma, editor de página, configurações/suporte, auditoria. Sem leitura irrestrita de clientes. Apoio excepcional com motivo, escopo, prazo e trilha.
- Design: escuro #0D1117, #161E2A, #293544, #2563EB/#438CFF, #F1F5F9/#94A3B8; claro #F1F5F9, #FFFFFF, #DCE3EB, #162234/#64748B. Tokens semânticos para status, foco e contraste; sidebar recolhível, topbar, tabelas compactas, filtros, formulários, estados vazios/erro/loading, modais acessíveis, ações rápidas, modo foco e compacto. Mobile navegação própria, listas/tabelas adaptadas, sem overflow; teclado e leitor de tela. Dashboard dono consolidado e funcionário com dados permitidos, nenhum KPI fictício.
- Imagem `referencias/02_REFERENCIA_AGENDAMENTO.png`: cabeçalho escuro, logo circular, nome/endereço/nota, cartões de serviço à esquerda (ícone, duração, preço, seleção), data e horários à direita, resumo e CTA inferior. Trocar laranja por azul; sem status bar simulada, dados americanos ou avaliações fictícias. Desktop duas colunas; mobile empilhar quando necessário, resumo fixo sem ocultar conteúdo. Adicionar seleção múltipla, profissional/qualquer se habilitado, dados do cliente e confirmação em fluxo direto; ocupados e bloqueados desabilitados sem PII, mensagem de chegar 5 min antes. Confirmação persistida antes de WhatsApp manual. Editor limitado ao Super Admin; dados operacionais vêm do dono; definir precedência de campos públicos (pendente).

## 4. Permissões (matriz inicial, granular e proposta)
| Capacidade | Proprietário | Gerente | Barbeiro | Recepcionista |
|---|---|---|---|---|
| Agenda geral, clientes, fila | total | sim | sim, operação autorizada | sim |
| Criar/agendar/reagendar/cancelar | sim | sim | sim conforme escopo | sim |
| Iniciar/concluir atendimento | sim | sim | próprios/atribuídos | chegada/fila; conclusão só se autorizada |
| Serviços/disponibilidade | total | gestão operacional | leitura/própria disponibilidade se autorizado | leitura |
| PDV/recebimentos | sim | sim | recebimento autorizado, PDV se concedido | ambos autorizados |
| Estoque/fornecedores | total | operação sem custos por padrão | não por padrão | não por padrão |
| Caixa/ajustes/estornos/desconto | total | permissões distintas | somente capacidades concedidas | somente capacidades concedidas |
| Financeiro sensível/custos/lucros | total | não por padrão | não | não |
| Comissões | todas/repasses | não alheias por padrão | próprias | próprias se aplicável |
| Fidelidade/clube/avaliações/recuperação | total | operacional se concedido | fidelidade autorizada | granular |
| Relatórios/exportação/metas/diário | total | escopo autorizado | próprios/autorizados | autorizados |
| Usuários, permissões, módulos, configurações | total | não por padrão | não | não |

Permissões por ação e campo: view/create/update/cancel, receive/refund, open/close cash, adjust, export, view_cost/view_profit/view_other_commission etc. Escopo organização/unidade/próprio; negar por padrão. Nenhum funcionário altera próprias permissões, papel proprietário ou Super Admin. A interface não é controle de segurança. RLS e API usam vínculos atuais; suspensão manual revoga acesso conforme escopo, atraso apenas alerta. Limites de planos calculados atomicamente na organização. Super Admin separado dos quatro cargos.

## 5. Auth e segurança
Criação administrativa via Auth Admin no servidor, senha inicial entregue fora do sistema, nunca gravada/logada; criação sem confirmação obrigatória, troca inicial configurável. Sem Google obrigatório, sem signup público. Identidade imutável UID; e-mail não é PK. Reautenticação e prova segura de titularidade para mudar e-mail; proposta de verificação por canal independente ou domínio institucional validado, recuperação administrativa com trilha e revogação, sem exigir Gmail, sem apropriar endereço alheio. Não finalizar política até aprovação. Auth e DB não compartilham transação: provisionamento em estado pendente, operação idempotente, compensação/limpeza e reconciliação; nunca liberar acesso antes de vínculo ativo. JWT validado; verificar vínculos, suspensão e sessões conforme sensibilidade. Rate limit distribuído (login, reserva, token, avaliações); mensagens não enumeram contas. Rev02 adota cookies HttpOnly/Secure/SameSite=Strict, host-only e proteção CSRF por Origin exato; não usa bearer em memória no cliente. CSP, escape, schema, limites de corpo, CORS fechado, logs sem segredos/PII excessiva. MFA recomendado para admin, decisão pendente. LGPD: retenção, correção, exportação, anonimização quando compatível com obrigação legal, backups e auditoria. Não exigir consentimento para cache comercial como na referência.

## 6. API (contratos propostos, não endpoints implementados)
| Grupo | Operações principais | Etapa |
|---|---|---|
| `/auth`, `/me`, `/organizations`, `/units`, `/memberships` | login/logout, sessão, preferências básicas, contexto, guardas, bootstrap | 01 |
| `/admin/owners`, `/admin/units`, `/admin/plans`, `/admin/subscriptions`, `/admin/invoices`, `/admin/payments`, `/admin/expenses`, `/admin/support`, `/team` | provisionar, editar, limitar, alertar, suspender/reativar, financeiro e vínculos | 02 |
| `/services`, `/professionals`, `/availability`, `/appointments`, `/attendances`, `/queue`, `/customers` | catálogo, horários, reservas e status, fila, vínculo de contato | 03 |
| `/public/shops/:slug`, `/public/availability`, `/public/bookings`, `/public/reservations`, `/admin/public-pages` | ler publicação, reservar, consultar/cancelar/reagendar por token, editar e publicar | 04 |
| `/payments`, `/refunds`, `/sales`, `/products`, `/suppliers`, `/stock`, `/cash`, `/finance`, `/commissions`, `/payouts` | fluxos transacionais, recorrências, consolidação | 05 |
| `/loyalty`, `/club`, `/recovery`, `/reviews` | visitas, resgates, planos, usos, contatos e avaliações | 06 |
| `/reports`, `/exports`, `/goals`, `/ranking`, `/audit`, `/notifications`, `/settings`, `/onboarding` | agregações, PDF/Excel, diário, preferências, push e suporte | 07 |

GET com paginação por cursor e filtros validados; comandos explícitos POST para transições, cancelamentos, estornos e pagamentos, não PATCH arbitrário de status/valor. DTOs com IDs públicos mínimos; escopo inferido do ator e validado com unidade solicitada. Erros padronizados 400/401/403/404/409/422/429, request_id, sem detalhes internos. Idempotency-Key em mutações críticas: escopo ator/organização/operação e hash da solicitação; repetir resposta ou 409 se payload divergir. Operações financeiras e agenda atômicas. API pública nunca retorna lista de clientes; token em link aleatório, hash no banco; trocar por contexto curto ou envio em corpo, redigir URL em logs, Referrer-Policy no-referrer e sem analytics de terceiros. Eventos outbox por transação; futura integração WhatsApp usa mesma camada de regras, origens e IDs externos; sem chatbot/disparo/botão fictício V1.0.

## 7. Estrutura proposta do repositório
```
BarberOS/
  REQUIREMENTS.md ARCHITECTURE.md DATABASE.md ROADMAP.md PROGRESS.md README.md
  referencias/                 # imagem e instruções originais
  src/
    app/                       # providers, router, bootstrap
    layouts/                   # AdminLayout, AppLayout, PublicLayout
    components/ui/             # design system
    components/shared/
    features/                  # auth, admin, team, agenda, attendances, queue,
                               # customers, pdv, inventory, finance, loyalty,
                               # club, reports, notifications, settings etc.
    pages/                     # composição de rotas
    lib/                       # API client, sessão, formatação, query keys
    styles/                    # tokens e Tailwind
  api/                         # adaptador Vercel
  server/
    http/                      # router, erros, rate limit, validação
    auth/                      # identidade, autorização, contexto
    domains/                   # serviços e casos de uso por domínio
    repositories/              # queries/RPC com escopo
    integrations/              # Auth, Storage, outbox (WhatsApp futuro)
  shared/                      # contratos TS, schemas, códigos de erro
  supabase/migrations/         # incrementais e versionadas
  supabase/tests/              # RLS, constraints, concorrência
  tests/unit/ tests/integration/ tests/e2e/
  scripts/                     # bootstrap, env, dev, manutenção
  public/                      # manifest, ícones, fallback, assets
  .env.example .gitignore package.json package-lock.json
  tsconfig.json vite.config.ts vercel.json
```
Criar pastas e telas conforme etapa, não placeholders de módulos futuros. PWA apenas painel; fallback offline sem dados privados nem operações confirmadas. Push requer consentimento e suporte real; registrar limitações iOS/Android. Agregações no banco, filtros/paginação no servidor, lazy loading, imagens otimizadas. Observabilidade com métricas e logs redigidos; backup/restauração testados em homologação.

## 8. Riscos e decisões pendentes
- P0: isolamento, escalada, segredo, dupla reserva entre unidades, duplicação financeira, uso indevido de token. Bloquear avanço se falhar. Estratégias em DATABASE.md.
- Criação sem confirmação vs mudança segura de e-mail: definir canal de verificação e recuperação sem Gmail; nunca permitir apropriação arbitrária. Sessão persistente implementada na Rev02; MFA e homologação real ainda pendentes.
- 'Cada escrita exige unidade' vs cadastros globais: unidade obrigatória para fatos locais; organização/plataforma para objetos de seu próprio escopo (proposta).
- Editor exclusivo vs dono editar dados operacionais: fonte única por campo, publicação explícita só da parte editorial; mudanças operacionais refletem automaticamente. Definir precedência de nome/endereço/contatos.
- Limites: decidir se vínculos suspensos/arquivados contam, reativação acima do limite e transferência de profissional; não suspender automaticamente por downgrade, bloquear apenas aumento até regularização como proposta.
- Comissão: escolher base líquida de desconto, distribuição de centavos, prioridade serviço/profissional, fixo proporcional, reversão após repasse e regra de clube. Sem comissão sobre valor não recebido, salvo regra de clube explícita conforme requisito.
- Caixa: decidir quem abre/fecha, desconto máximo, um caixa por unidade ou por operador, ajustes negativos; nenhuma permissão herdada automaticamente do FixFlowOS.
- Agenda: regra quando bloqueio conflita com reserva existente, atraso/atendimento além do previsto, seleção qualquer, política de troca de unidade, buffers e cancelamento. Não cancelar reserva silenciosamente.
- Retenção e privacidade: duração do token, retenção de auditoria/contatos, exclusão e backup, política de suporte, opt-in WhatsApp e push.
- Relatórios: critérios de inatividade, ocupação, reconhecimento financeiro, rateio de assinaturas e consolidação temporal, avaliação sem notas publicadas; preços/planos reais não fornecidos.
- Infra: capacidade, região, custo, backups, limites de Vercel/Supabase e envio de push a confirmar em ambiente de homologação. Nenhuma integração real validada.

## 9. Referências oficiais consultadas para o desenho
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/auth/users
- https://www.postgresql.org/docs/15/rangetypes.html
- https://vercel.com/docs/frameworks/frontend/vite
- https://vercel.com/docs/routing/rewrites
Revalidar versões, changelog e configuração de APIs/grants antes da implementação. Não há versões de dependências fixadas ainda.

## 10. Implementação efetiva da fundação
- `src/app`, `layouts`, `components/ui`, `features/auth`, `pages`, `styles` implementam login, painel de acesso, unidade e conta; design system com tema, compacto, foco, menu responsivo. PublicLayout reservado, não publicado.
- `server/http/router.ts` expõe health, login/logout, me, organizações, unidades, admin/context, password/email. `server/auth/context.ts` usa usuário Auth e consultas com RLS, não confia em role do cliente. `server/integrations/supabase.ts` usa REST nativo por fetch com chave publicável. `api/[...path].ts` e `scripts/api-dev.ts` compartilham adaptador.
- Histórico Rev01: token somente em memória, substituído pela Rev02. Reautenticação e revogação solicitadas ao Auth; SMTP, rate limits, sessão real e MFA pendentes de validação. Não há rotas fictícias.
- As migrações e o bootstrap manual estão em supabase/. A etapa de provisionamento por UI é a 02. Escopo global de override de funcionário vale apenas para unidades atribuídas; nunca autoriza consolidação sem filtro.
- Fontes oficiais revistas: https://supabase.com/changelog.md, https://supabase.com/docs/guides/auth/rate-limits, https://supabase.com/docs/reference/javascript/auth-updateuser, https://supabase.com/docs/guides/auth/password-security, https://vercel.com/docs/frameworks/frontend/vite. CLI indisponível, migrations preparadas manualmente.
- O projeto não foi compilado ou implantado; bloqueios de npm e verificação constam em PROGRESS.md e docs/REVISAO_ETAPA01.md. Nenhuma arquitetura futura revogada.

## Revisão Rev02 — autenticação e implantação
A API atua como BFF de mesma origem. POST /auth/login e /auth/session devolvem somente contexto, os tokens ficam em cookies HttpOnly host-only (Secure + __Host- em HTTPS, SameSite=Strict, Max-Age do access e refresh 30 dias). A API rejeita bearer fornecido pelo navegador. POST /auth/session restaura e renova quando necessário; não aceita origem diversa ou requisição cross-site. Rotação serializada no frontend por Web Locks quando suportado, fallback por fila local; validar reuso e concorrência real. UI aguarda verificação antes de renderizar rotas, falha temporária bloqueia conteúdo sem apagar cookies, logout remove cookies e tenta revogar Auth, e aviso em falha. Marcador local não sensível para logout pendente, BroadcastChannel sincroniza abas.
Migration 003 liga mudanças efetivas de senha/e-mail à invalidação das sessões antigas no RLS, checa banimento, confirmação e not_after, reforça bucket privado. A identidade continua UUID; criação administrativa de proprietários/funcionários na 02 usará Auth Admin server-side, `email_confirm: true`, perfil e vínculos transacionais, idempotência e recuperação de falhas; nenhuma rota privilegiada criada nesta revisão. Script local de recuperação verifica projeto/UUID/e-mail e usa service_role legada somente no processo local. Não é parte da API. Troca inicial obrigatória e MFA continuam pendentes de seus fluxos.
Vercel: rotas SPA explícitas e API no-store, adaptador mantém Set-Cookie separados; confirmar deploy e CSP em preview. NPM sem acesso no ambiente; versões fixadas mantidas, compatibilidade estática não equivale à resolução real de peers/lock. Gate de homologação permanece.

## Atualização 0.4.0
API `/api/v1/commands/{admin,oper,page,public}` com ações explícitas; `commands.ts` valida domínio, escopo e credenciais; RPCs `barberos_admin`, `barberos_oper`, `barberos_page` usam JWT de usuário, wrappers invoker e funções privadas com verificação de acesso. `barberos_public` e `barberos_public_rate` somente credencial de servidor. Auth Admin provisiona com metadados administrativos vinculados ao ator/nonce; vínculo transacional e compensação quando rejeição definitiva. Rotas públicas fora do AuthProvider. Chave secreta e BOOKING_SECRET nunca no bundle. Limitações/revisão em docs/REVISAO_ETAPAS02_04.md.


## Atualização RC4 (27/11/2026) — prioridade sobre instruções antigas

Preservar a base, dados, permissões, identidade, cache e requisitos existentes. A solicitação integral está em `referencias/REVISAO_CORRECOES_RC4.txt`; a matriz e os limites em `docs/REVISAO_RC4.md`. 001–027 já identificadas no BarberOS remoto, 028 aplicada diretamente e verificada; 029–031 aguardam validação isolada, não aplicar em produção. Consulte `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt`, não repita SQL instalado. RC4 é uma candidata, não versão comercial.


## RC5 — 27/11/2026

RC5 preserva RPC + escopo/roles. `private.effective_hours` aplica jornada individual se existente, senão expediente da unidade; público permanece exigindo vínculos explícitos de serviço. 033 propõe reserva com duração e checkout/benefícios em transação, 034 separa finalidade de produto e abas de consulta. Normalização de comissões antes de provisão; entrada rápida distingue caixa avulso e dívida. Nenhum desbloqueio de RLS. Detalhes e pendências em docs/REVISAO_RC5.md.


## RC6 — 27/11/2026

RC6 preserva arquitetura e autorização existentes. PaymentChoice e resolvePayments centralizam escolha de forma/estado do pagamento; display_grid_minutes é preferência de visualização independente de grid_minutes. SettingsHub reúne acessos. A fila usa requisições idempotentes e operações transacionais em RPCs; folha gerencial usa despesas e repasses existentes, sem um segundo lançamento de comissão. Reversões mantêm histórico e não equivalem a estorno de dinheiro. Cache privado continua em memória.


## RC7 — 27/11/2026

O caixa lê os recebimentos de todas as origens; o envelope checkout é histórico de operação e não outra receita. Gráficos compartilham apresentação responsiva e dados autorizados, sem valores fictícios. Clube e fidelidade usam RPC de eventos manuais com autenticação, autorização, request_id, travas e reversões; não escrevem novas vendas, pagamentos, comissões ou agendamentos nos eventos manuais. Eventos históricos integrados mantêm suas regras de reversão. Sem persistência de dados privados fora do cache em memória.

</details>


## RC9 — camada visual
`src/styles/forms-pos.css` é importado depois do design RC8 e reaproveita os tokens de tema. `Form` em `common.tsx` organiza os campos já definidos, sem mudar a criação de payloads. `Panel` aceita classe opcional. POS usa a rotina de submissão existente, sem alterar a separação de serviços e produtos; aba Histórico habilita consultas de histórico apenas quando aberta. Rotas legadas de fila/avaliações são tratadas no frontend; o backend e os registros históricos permanecem intocados. Nenhuma biblioteca nova.

## RC10
Mantidos os domínios existentes: page/public para conteúdo e agendamento, oper/finance para categorias e horários, reports para histórico. Novo GET público de manifest por slug sem consulta ao banco; instalação continua condicionada ao navegador. Conteúdo do site vive no JSON do rascunho/publicação; links HTTPS, limites no SQL e React sem HTML arbitrário. O mapa só carrega iframe de Google Maps por clique. Cache do catálogo e prévia invalidado ao alterar serviços, categorias ou jornadas. Nenhuma dependência nova.


## RC12.1 — atualização de estabilização

Consulte `docs/REVISAO_RC121.md` e `docs/REQUISITOS_RC121.md` para o estado real, limitações e checklist. Migrations 049/050 já aplicadas no BarberOS conectado; 051–053 pendentes de homologação (guia `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`). Versão 1.0.0-rc.12.1; não liberada para produção. Manual PDF anterior mantido como referência histórica.


## RC12.2 — 04/12/2026

PDF/XLSX compartilhados; jornada inicial e folha semanal em RPCs separadas, visibilidade por unidade no frontend (não revogação de API).
