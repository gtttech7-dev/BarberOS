# Adendo RC12

Homologação isolada das 049–050, revisão de conciliação de recorrências históricas, build, typecheck e validação das permissões do ranking. Períodos salariais adicionais, apropriação de comissões por competência, fotos privadas e pendências comerciais RC11 continuam abertas.

# RC11 — próximos bloqueios comerciais

Priorizar instalação/build, testes SQL isolados e integração real, MFA e privilégios, salários e comissões combinadas, WAC/histórico de custos, recorrências, arquivamento/exclusão, imagens privadas, Push real, ranking adicional e revisão de privacidade. Ver matriz RC11.

# Situação RC3 — próximos passos reais

1. Homologar 023–027 em Supabase isolado, build e interface completa; corrigir regressões antes de atualizar o banco de uso.
2. Finalizar lacunas obrigatórias: MFA, combos, desconto no atendimento, estornos parciais/cancelamento/reposição/reversões, cron recorrente, push real, personalização completa, revisão legal e mecanismos de direitos, relatórios e revisão visual. Consulte a matriz atual.
3. Realizar os cinco fluxos de homologação, revisar contratos, políticas e retenção, configurar Vercel e publicar somente após aprovação. Automação do WhatsApp reservada para futuro.

---

## Histórico anterior (pode estar desatualizado)

# Estado da RC2 — 25/11/2026

Etapas 01–08 foram trabalhadas; as funcionalidades não estão integralmente concluídas. A execução atual avançou nas lacunas de RC1 e no novo Super Admin. Não iniciar outra base.

Prioridade restante: instalar dependências e validar frontend; homologar em projeto isolado as migrations 019–021 e integração com sessões/contas de teste; completar lacunas explícitas de `docs/REVISAO_RC2.md` (MFA, push, combos/serviços avulsos, estornos/reversões, recorrência automática, relatórios, paginação e localização), validar concorrência/RLS e fluxos financeiros, refinar interface e testar PWA. Somente depois publicar comercialmente. WhatsApp automatizado permanece fora de escopo por solicitação.

## Histórico do roadmap

# Roadmap atual — RC1

Ordem autorizada seguida até revisão parcial. Todas as etapas continuam previstas, requisitos preservados. Concluir lacunas 01–04, 05, 06, 07 conforme matriz `docs/REVISAO_V1.0.md`, então homologar 08 integralmente. A automação WhatsApp segue posterior à V1.0. Não publicar antes de fechar os bloqueios. O restante deste arquivo é histórico.

# BarberOS V1.0 — roteiro incremental e critérios de aceite

Ordem obrigatória do LEIA_PRIMEIRO.txt. Não avançar sem autorização explícita e revisão da etapa anterior. Cada etapa altera somente seu escopo, preserva funcionalidades, atualiza REQUIREMENTS (sem perda), ARCHITECTURE, DATABASE, ROADMAP, PROGRESS e README. Cada revisão executa comandos disponíveis, registra evidências, corrige regressões e salva commit quando houver repositório; nunca declarar teste não executado como aprovado.

| Etapa | Entrada original | Entregáveis | Critérios de aceite mínimos |
|---|---|---|---|
| 00 Planejamento | 03_MENSAGEM_PLANEJAMENTO.txt | seis MD, análise e decisões | requisitos idênticos ao original, imagem e comandos preservados, arquitetura/banco/API/permissões/risco documentados; nenhum código |
| 01 Fundação | 04_ETAPA_01.txt | React/TS/Vite/Tailwind, layouts, design system, Auth administrativo, org/unidades/memberships, permissões, migrations/RLS, env, bootstrap, scripts e deploy base | login e guardas reais, quatro cargos e admin separado, alteração segura de conta, testes allow/deny com 2 organizações e unidades, isolamento de API/banco, nenhum segredo no cliente, build/lint/typecheck/test quando disponíveis; sem telas futuras falsas |
| 02 Administração | 05_ETAPA_02.txt | Super Admin, proprietários/unidades/funcionários, seletor/consolidação base, plano e assinatura, cobrança/alertas, finanças plataforma, suporte WhatsApp, editor preparatório | criar/editar/revogar, funcionário multiunidade único, proprietário excluído do limite, concorrência respeita limites, preço contratado preservado, atraso não bloqueia, suspensão manual bloqueia, sem vazamento de dados, finanças plataforma separadas; sem publicação/editor final antecipado |
| 03 Operação | 06_ETAPA_03.txt | catálogo, jornadas/durações, disponibilidade, agenda diária/semanal/mensal/linha do tempo/lista/Kanban, clientes por origem, fila, atendimentos | múltiplos serviços e snapshots, horários reais com intervalos, duplo booking simultâneo/entre unidades rejeitado, profissionais diferentes independentes, bloqueios/folgas, filtros/status, atendimento rápido sem cliente, fila converte uma vez, contato público não mescla automaticamente; status financeiro separado, não simular pagamento antes etapa 05 |
| 04 Site público | 07_ETAPA_04.txt | página por slug fiel à imagem, seleção serviço/profissional/data/hora, formulário, confirmação, gestão token, editor e publicação | horários ocupados desabilitados sem PII, reserva persistida antes de WhatsApp manual, sucesso/resumo/copiar, 5 min, cancelar libera horário, reagendar falho preserva reserva, token seguro e rate limit, editor só admin, dados operacionais atualizados, prévia móvel/desktop e responsividade |
| 05 Gestão financeira | 08_ETAPA_05.txt | pagamentos e finalização, PDV, estoque/fornecedores, caixa, despesas recorrentes, contas, comissões/repasses/estornos, indicadores | misto/parcial/pendente/posterior reais, dívida com cliente, idempotência e rollback, receita única por fato, estoque decimal/transferência/consumo, só dinheiro altera caixa físico, vencimento não pago, comissão apenas concluído e pago proporcional, estorno após repasse rastreável, consolidação completa |
| 06 Relacionamento | 09_ETAPA_06.txt | fidelidade, clube, recuperação e avaliações | visita pendente e confirmada autorizada, ajuste/resgate únicos, clube usos/regras/pagamentos manuais e sem receita duplicada, comissão explícita, filtros de inativos e registro WhatsApp manual, link avaliação individual 1–5 com moderação auditada, desativação preserva histórico |
| 07 Complementos | 10_ETAPA_07.txt | relatórios/ranking/metas, PDF/Excel/dados, recibos, diário, avisos, onboarding, preferências, PWA e dashboard final | relatórios agregam todos registros e respeitam escopo, exportação autorizada, recibos não fiscais, logs imutáveis por funcionários, push/som configuráveis quando suportados, onboarding retomável, offline não confirma operação nem guarda dados privados, instalação painel/sem instalação público, eventos futuros sem automação WhatsApp |
| 08 Homologação | 11_ETAPA_08.txt | testes unitários/integração/E2E, segurança, concorrência, regressões, documentação e setup | cobertura integral matriz REQUIREMENTS, lint/typecheck/test/build reais, RLS/segredos/privacidade, multiunidade, pagamentos/estornos, PWA/mobile, backup/restauração e homologação Supabase/Vercel; bloqueios críticos zero para declarar pronto |
| Entrega | 13_ENTREGA.txt | ZIP limpo, matriz de status, README Windows, configurações e testes | migrations/RLS/índices, lockfile, scripts, env example sem segredos, PWA, documentação e comandos reais, sem node_modules/dist/.git/.env/dados privados, indicar não homologados, V1.1 WhatsApp fora |

## Revisão entre etapas
Após cada etapa 01–07, aplicar `12_REVISAO.txt`: comparar todos os requisitos relacionados, testar segurança, banco, UI, permissões, botões, dados reais, regressão e responsividade, corrigir e registrar. Etapa 08 é homologação integral, depois entrega. Nunca iniciar etapa seguinte durante revisão. Caso não haja infraestrutura, entregar passos manuais e classificar não homologado; sem simular integração. Commit sugerido: `docs: plan BarberOS V1.0`, `feat(stage-01): foundation`, `fix(stage-01): review`, etc. Nenhum commit realizado nesta conversa (sem repositório autorizado).

## Dependências e gates
01 identidade/escopo/contratos -> 02 provisionamento/planos -> 03 agenda/contatos -> 04 canal público -> 05 dinheiro/estoque -> 06 benefícios -> 07 agregações/PWA -> 08 homologação. Layout base e contratos podem prever extensões sem criar botões falsos; editor 02 só preparação, 04 publicação; etapa 03 não registra recebimento simulado; etapa 05 integra de verdade; etapa 06 usa fato financeiro e transações da 05; etapa 07 completa indicadores. Decisões críticas de autenticação/escopo antes de 01, limites antes de 02, ocupação antes de 03, editor/token antes de 04, comissão/caixa antes de 05, clube antes de 06. A infraestrutura de homologação é necessária para validar RLS e integrações de verdade. Não reduzir escopo nem trocar stack sem autorização.

## Matriz de rastreabilidade por seção do requisito
| Seção de REQUIREMENTS.md | Etapas de implementação e verificação |
|---|---|
| Objetivo e limites | todas; 08 valida V1.0; V1.1 automação fora |
| Arquitetura e design | 01, refinamentos 02–07, 08 |
| Ambientes, contas e unidades | 01–02, público 04, 08 |
| Permissões | 01–02, cada módulo 03–07, 08 |
| Navegação e dashboard | 01 base, 02–07 indicadores/módulos, 08 |
| Serviços, disponibilidade e agenda | 03–04, 08 |
| Página pública | 02 editor base, 04 completo, 08 |
| Atendimentos e fila | 03, 05 integração financeira, 08 |
| Clientes e relacionamento | 03 contatos/clientes, 04 público, 06 fidelidade/clube/recuperação/avaliações, 08 |
| Pagamentos, comissões e PDV | 05, 06 regra clube, 08 |
| Estoque, fornecedores e caixa | 05, 08 |
| Financeiro e relatórios | 05, 07 metas/ranking/exportação/recibos, 08 |
| Diário, notificações, configuração e PWA | 01 base de auditoria e preferências, 02–06 eventos, 07 completo, 08 |
| Super Admin e comercial | 02, 04 editor final, 08 |
| Integração futura WhatsApp | 03–04 origens/API, 07 outbox/contratos, V1.1 implementação futura |
| Banco, segurança, desempenho | 01 e em todas as etapas, 08 |
| Testes e entrega | todas revisões, 08 e entrega |

Status atual: planejamento aprovado; código da etapa 01 entregue, revisão parcial realizada e homologação bloqueada por dependências/infraestrutura. Etapas 02–08 não iniciadas. Gate de etapa 01 ainda aberto; ver PROGRESS.md e docs/REVISAO_ETAPA01.md.

## Gate adicional Rev02 (somente Fundação)
Sessão persistente, renovação e logout com cookies, revogação de credenciais, recuperação manual e migrations incrementais revisadas. Antes da 02: instalação real/lock, lint/typecheck/build, testes de RLS, Auth/SMTP e recuperação, testes multiaba, navegador/HTTPS e preview Vercel. Não iniciar 02 sem autorização explícita; todo escopo original permanece.

## Atualização 0.4.0
01: usuário relatou validação local; 02–04: código incremental entregue com pendências descritas em docs/REVISAO_ETAPAS02_04.md. Não homologadas nem integralmente concluídas. 05–08: não iniciadas.


## Atualização RC4 (27/11/2026) — prioridade sobre instruções antigas

Preservar a base, dados, permissões, identidade, cache e requisitos existentes. A solicitação integral está em `referencias/REVISAO_CORRECOES_RC4.txt`; a matriz e os limites em `docs/REVISAO_RC4.md`. 001–027 já identificadas no BarberOS remoto, 028 aplicada diretamente e verificada; 029–031 aguardam validação isolada, não aplicar em produção. Consulte `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt`, não repita SQL instalado. RC4 é uma candidata, não versão comercial.


## RC5 — 27/11/2026

RC5: priorizar homologação real de agenda, atendimento/fila, venda/caixa/estoque, clube/comissão e isolamento. Pendências: reversões, combos, materiais, editor de avaliações, categorias, cron, MFA, push, revisão jurídica e UI. Não declarar pronta. Ver matriz RC5.


## RC6 — 27/11/2026

Prioridade após RC6: instalar dependências, validar 036–039 em banco de homologação, executar operações de ponta a ponta, corrigir divergências. Ainda pendentes: MFA, push em segundo plano, recorrências automáticas, estornos parciais e reposição, combos, uso de clube diretamente em todos os contextos, reversões com pagamentos já vinculados, integração salarial recorrente automatizada, revisão jurídica e visual. Não comercializar antes de homologar. CSS integral e automação WhatsApp fora desta atualização.


## RC7 — 27/11/2026

Homologar RC7 com banco isolado: 041, limites e concorrência de benefícios, ausência de alterações financeiras, caixa e vendas mistas, descontos/parciais, agenda mobile, dashboard por cargo. Manter pendências anteriores não resolvidas (MFA, push, recorrência automática, combos, estornos parciais, reposição, revisão legal e visual etc.). Redesign completo somente após confirmação funcional.


## RC9 — situação
Redesign focado entregue em código, sem novas migrations. Homologar React no navegador: cadastro de funcionário, cliente, produto, serviço, plano e assinatura; PDV e caixa desktop/mobile, alterações de quantidade, formas de pagamento, histórico, menu e modal do clube; executar npm ci, lint, typecheck e build. Sem aprovação comercial nova.


## RC12.1 — atualização de estabilização

Consulte `docs/REVISAO_RC121.md` e `docs/REQUISITOS_RC121.md` para o estado real, limitações e checklist. Migrations 049/050 já aplicadas no BarberOS conectado; 051–053 pendentes de homologação (guia `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`). Versão 1.0.0-rc.12.1; não liberada para produção. Manual PDF anterior mantido como referência histórica.


## RC12.2 — 04/12/2026

Congelar novas funções até homologar agenda, remuneração, permissões e financeiro. Exclusão física e controle global de API incompletos.
