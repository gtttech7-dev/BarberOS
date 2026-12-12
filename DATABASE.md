# Atualização RC12.3

058 valida semanas completas por unidade e grava jornada na transação do vínculo. 059 introduz tabela privada de números únicos e RPC de comprovantes com verificação de unidade e permissão, mantendo UUIDs e recebimentos. Numeração na primeira emissão autorizada. Ambas pendentes de homologação. Objetos principais 051–057 verificados; não repetir.

---

# Adendo RC12

049: preferência de antecedência, metadado de forma, tipos financeiros e arquivamento em tenant_categories, RPC financeira e extensão de notificações. 050: ranking e capability ranking.finance. Ambas pendentes; 001–048 preservadas e principais objetos instalados verificados. Veja SQL_PENDENTES.

# RC11 — estado atual do banco

045 verificada instalada no BarberOS (`20261129214219 rc10_categories_history`). 046–048 pendentes, ver SQL_PENDENTES. 046 page_command preserva admin e autoriza owner da unidade. 047 metadados de vendas manuais + RPC e ledger existente. 048 RPC de histórico e correção explícita de referência salarial atual zerada sem salário pago. Nenhuma alteração remota nesta execução. Não reaplicar 001–045.

# Banco de dados na RC8

**O BarberOS está atualizado até a migration 042.** As 41 migrations da RC7 foram preservadas. Os testes do caixa revelaram um erro de referência introduzido na RC6. A única migration desta entrega corrige essa referência.

## Correção 042 no caixa avulso

Com a configuração normal do PostgreSQL, a verificação de cliente em `private.finance_command(text,jsonb)` lançava o erro 42702. A consulta de clientes usava o mesmo nome `c` do registro de sessão de caixa da função. Isso impedia salvar até mesmo uma entrada com o cliente em branco.

A migration `20261128213511_rc8_cash_customer_alias.sql` passa a chamar a tabela de clientes de `cash_customer` naquele trecho. Ela usa a definição instalada, confere a referência esperada e permite uma segunda execução sem modificar a função novamente. As regras de centavos, classificação, permissões, unidade, concorrência e repetição de uma requisição são as da RC7.

Após o teste em PostgreSQL local, a 042 foi aplicada ao projeto Supabase BarberOS em 28/11/2026. O identificador do histórico remoto coincide com o arquivo oficial. Conferimos o corpo final da função contra o resultado esperado, além de proprietário, privilégios, modo de execução e caminho de busca. Os testes com lançamentos de caixa e reservas foram feitos apenas no ambiente isolado. Não há SQL manual pendente no BarberOS conectado.

## Situação da migration 041

Em 28/11/2026, o histórico do conector incluía a 040. A conferência direta do esquema confirmou a instalação manual da 041. Foram verificados:

- As três colunas `request_id` de tipo UUID e as duas colunas `appointment_id` que admitem nulo.
- Os três índices únicos válidos para eventos manuais e as duas restrições de cobertura validadas.
- O encaminhamento de `public.barberos_benefits`, a função de trigger de visitas e as alterações nas rotinas de venda direta, clube e benefícios.
- O corpo de `private.rc7_manual_benefits(text,jsonb)` corresponde ao SQL do ZIP ao desconsiderar os espaços nas extremidades. O papel autenticado tem permissão de execução e o papel anônimo não tem.

A cópia de referência da 041 está em `ATUALIZACAO_SUPABASE/HISTORICO_MANUAL`. A pasta `PENDENTES_EXECUTAR` informa o estado atual do BarberOS. As anotações das versões anteriores abaixo registram o que era conhecido na data de cada entrega.

## Ambiente de validação

As migrations foram instaladas em um PostgreSQL local descartável com papéis e tabelas de suporte ao contrato do Supabase. Os testes no navegador passaram pela API do projeto e pelas funções SQL reais. A autenticação externa e o transporte de PostgREST foram representados por um adaptador local. As contas, reservas e lançamentos de teste pertencem somente a essa base.

<details>
<summary>Histórico técnico até a RC7</summary>

# Atualização de banco RC3 — 27/11/2026

022 (20261127173305_rc3_read_indexes.sql) aplicada anteriormente. Novos arquivos oficiais 20261127180000–20261127180400 correspondem a 023–027: multiunit_enabled, legal_identity/legal_documents/legal_acceptances/privacy_requests, cash_mode, tenant_checkout_v3_requests, dashboard_messages. RLS e revogações são declaradas nas migrations; novas RPCs exigem autorização. Nenhum destes cinco arquivos foi aplicado ou validado em SQL real nesta execução. A atualização anterior confirmou 019–021 instaladas, embora manualmente e ausentes do histórico do conector. Não repetir. Veja ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt.

---

## Histórico anterior (pode estar desatualizado)

# Adendo RC2 — alterações incrementais (25/11/2026)

Não apagar o banco existente. Migrations 001–013 preservadas (008 contém a correção do alias `"day"` para instalações novas). `ATUALIZACAO_SUPABASE/LEIA_PRIMEIRO.txt` registra os timestamps remotos das migrations 014–018 já aplicadas e as 019–021 pendentes. Não reexecutar arquivos aplicados.

| Local | Alteração | Estado remoto |
|---|---|---|
| 014 admin_onboarding | barberos_onboarding_requests, preflight e commit atomicamente após provisionamento Auth; assinatura antes de unidade | aplicada |
| 015 admin_insights | índices, listagem paginada, detalhe, agregações e alertas | aplicada |
| 016 admin_insights_qualify_audit | qualificação de coluna action ambígua | aplicada |
| 017 workspace | agenda/jornadas/ocupações, histórico de clientes, consentimento, revogação, relatório financeiro por unidade | aplicada |
| 018 business | tenant_suppliers, tenant_stock_transfers, tenant_recurring_expenses, tenant_module_settings, tenant_notification_reads, vínculos em produtos/despesas, RPC operacional | aplicada |
| 019 checkout_benefits | tenant_checkouts, regras de comissão por item, snapshots de venda/clube, resgates, cobertura parcial de clube; alterações em comissão e fidelidade | pendente |
| 020 public_media | bucket barberos-public-media, somente material público (PNG/JPEG/WebP até 1MB) | pendente |
| 021 attendance_items | adicionar serviços ao atendimento com snapshots e lock profissional | pendente |

As tabelas novas têm RLS habilitada e acesso direto revogado. Funções públicas são SECURITY INVOKER, privadas com `search_path=''`, verificação de sessão/identidade/unidade/permite operação. O banco continua sendo fonte oficial de horários/estoque/pagamentos. Restrições GiST existentes foram preservadas. Despesas recorrentes têm ocorrência única por regra e vencimento. O checkout não duplica receita de um atendimento e de uma venda. Comissões usam snapshot e estorno no ledger. Testes de concorrência e validações financeiras em banco real ainda pendentes.

Evidências remotas: `docs/evidence/rc2/remote-verification.txt`; teste estrutural após 021: `supabase/tests/02_rc2_structure.sql`. A estrutura histórica abaixo permanece como referência.

# Banco RC1 — migrations adicionais (não homologadas)

001–006 intactas. 007: unidade principal e gestão de unidades por proprietário; senha inicial opcional. 008: tenant_sales, tenant_receipts, caixa, despesas, produtos, estoque e cobertura de atendimentos. 009: regras/snapshot de comissão e eventos de repasse/estorno. 010: PDV e pagamentos mistos. 011: fidelidade, contatos, avaliações por hash. 012: planos e períodos do clube, uso sem nova receita. 013: metas e agregações de relatórios/auditoria. Novas tabelas protegidas por RLS e sem acesso direto de anon/authenticated; RPCs verificam escopo, não são validação real de RLS. Valores em centavos, estoque decimal, índices de unidade e datas. Preserve dados e execute apenas migrations não aplicadas. Ver `docs/REVISAO_V1.0.md` para riscos e testes pendentes.

## Histórico do modelo

# BarberOS — modelo relacional proposto

Modelo conceitual preservado; etapa 01 possui migrations SQL ainda não executadas. Os nomes/colunas abaixo para etapas futuras continuam contratos conceituais. REQUIREMENTS.md permanece integral e prevalece. Implementar apenas tabelas necessárias na etapa autorizada, com migrações aditivas e testes. SQL e tipos finais na implementação.

## Convenções e integridade
UUID PK; `created_at`, `updated_at` em timestamptz; histórico e autor quando aplicável; arquivamento lógico, não cascata de exclusão de fatos financeiros. `organization_id` obrigatório em dados do assinante; `unit_id` obrigatório em fatos operacionais locais. FK composta `(organization_id, unit_id)` e equivalentes para cliente, profissional, serviço e registros correlacionados, não aceitar vínculo cruzado só porque UUID existe. Entidades globais da organização sem unidade fictícia; operações locais sempre explícitas. Índices únicos compostos, constraints CHECK e chaves estrangeiras; normalizar relações, JSONB só para preferências, snapshot complementar ou payload de evento, jamais substituir tabelas relacionais. Valores monetários em bigint centavos BRL, cálculo exato no servidor e transporte seguro sem perda JS; percentuais em basis points/decimal; quantidade numeric exata, proposta escala 3–6 conforme unidade. Horários em UTC/timestamptz; IANA por unidade (default America/Sao_Paulo), jornadas locais, intervalos [início,fim), datas civis para vencimentos. Testar virada de dia, mês, fuso e arredondamento.

## 01 — Identidade e fundação
| Tabela | Campos/chaves essenciais e relações |
|---|---|
| profiles | user_id PK FK auth.users; nome, telefone, estado, troca inicial obrigatória; sem senha |
| platform_admins | user_id PK, status, papéis administrativos; separado de memberships |
| organizations | id, owner_user_id único, nome, estado manual, datas; 1 organização por dono |
| barbershops | id, organization_id, nome, contato, endereço, timezone, status; unique(org,id) |
| memberships | id, org, user_id, role (owner/manager/barber/receptionist), status; unique(org,user_id); proprietário coerente com organization |
| unit_memberships | org, membership_id, unit_id, status; unique(membership_id,unit_id), FKs compostas |
| permissions / role_permissions / membership_permissions | chave de capacidade, defaults por cargo, override allow/deny e escopo; restrições de delegação; precedência explícita, deny prevalece no mesmo escopo |
| preferences / organization_settings / unit_settings | tema, densidade, foco, módulos, regras gerais e locais, versões de configuração |
| audit_events / idempotency_keys / auth_provisioning | ator, alvo, escopo, ação, data, motivo; chave/hash/resposta mínima, expiração; estados pendentes para Auth fora de transação |

## 02 — Plataforma comercial
| Tabela | Campos/chaves e relações |
|---|---|
| plans / plan_versions | nome, descrição, periodicidade mensal/trimestral/anual, valor, limites unidades/funcionários (NULL=ilimitado), promoções, vigência, ativo |
| saas_subscriptions | org, versão/condições contratadas snapshot, preço/desconto, início, teste, vencimento, status contratual independente de suspensão |
| saas_invoices / saas_payments / saas_payment_allocations | fatura por competência/vencimento, valor, pagamento real, método, alocação e saldo; unique por assinatura/período; estornos reversivos |
| platform_expenses / platform_settings / platform_audit | financeiro da plataforma separado, categorias/recorrência, contatos suporte, antecedência de alertas, ações administrativas |
| public_pages / public_page_revisions | org/unit, slug único normalizado, rascunho/publicação, logo/fotos, nome/descrição/endereço/localização/WhatsApp/Instagram/visibilidade de avaliações; publicação atômica etapa 04 |
| support_access_grants | admin, org/unit, motivo, escopo, expiração, revogação e auditoria |

Limites sob lock de organização: contar funcionários distintos por membership (proprietário fora), não somar vínculos por unidade; contar unidades conforme política aprovada. Bloquear criação/reativação concorrente que ultrapasse limite; manter contratos antigos ao editar planos. Auth provisioning reserva capacidade antes de ativar e libera se falhar; reconciliação. Atrasos/teste encerrado geram alertas, não suspensão. Suspensão manual atualiza escopo e é auditada. MRR=valor contratado normalizado (trimestral/3, anual/12), ARR=MRR*12, separados de receita efetivamente recebida; política de desconto/teste em aberto.

## 03 — Agenda, clientes, operação
| Tabela | Campos/chaves e relações |
|---|---|
| service_categories / services / unit_services | org, catálogo, nome/descrição/ícone, preço/duração base, custo/comissão opcional, ativo, público, unidades habilitadas |
| professionals / professional_services | profissional associado a membership (inclusive dono se atende), serviços habilitados, unidade se aplicável, duração individual e overrides; identidade estável entre unidades |
| working_hours / schedule_exceptions / blocked_times | profissional, unidade, dia local, intervalo, tipo jornada/pausa/almoço/folga/férias/bloqueio, início/fim e motivo privado |
| professional_occupancies | professional_id global, org/unit, range tstzrange, origem appointment/attendance/block, referência única, estado ativo; EXCLUDE GiST por profissional e intervalo sobreposto quando ativo |
| appointments / appointment_services / appointment_status_history | cliente ou contato, profissional, unidade, início/fim, origem, status, notas, preço/duração snapshots por serviço, histórico de alterações e atraso; múltiplos serviços |
| customers / booking_contacts / customer_unit_links | cliente org, nome/sobrenome/telefone normalizado indexado não único, origem, estado, unidade(s), preferências; contato por reserva, eventual vínculo manual |
| customer_notes / contact_history | cliente, autor, unidade, observação, preferência de comunicação, registro de contato |
| attendances / attendance_items / attendance_status_history | reserva opcional unique, cliente opcional, profissional, unidade, início/fim previsto/real, origem, status operacional e financeiro independentes, serviços/produtos/consumo/desconto e snapshots |
| waiting_queue / queue_history | unidade, nome, chegada, preferência, serviço(s), posição, status, profissional atribuído, atendimento convertido unique |

Agenda: calcular disponibilidade sobre jornada, exceções, ocupações e duração real somada (grade 15/30 apenas passo de seleção). Proposta: extensão btree_gist e exclusão de intervalos [) por professional_id sem chave de unidade. Reserva, bloqueio, atendimento rápido e conversão da fila compartilham a tabela de ocupações e lock da identidade profissional; evitar duplicar ocupação de reserva convertida, transferir/atualizar vínculo na mesma transação. Validar alterações de jornada e conflito sob mesmo lock. Falha 409 retorna alternativas sem dados privados. Cancelar libera ocupação atomicamente; reagendar troca intervalo e snapshots aplicáveis em transação, rollback mantém anterior. Profissionais diferentes não se bloqueiam. Bloqueios que conflitam com reservas exigem tratamento explícito. Políticas de atraso/horário real excedido pendentes. Consulta de disponibilidade é indicativa; confirmação revalida. Status operacional enum e transições explícitas; atrasado como sinal derivado/manual sem misturar status financeiro. Atendimentos sem reserva, cliente opcional; dívida exige cliente identificado; sem fidelidade anônima. Fila reordena sob lock da unidade.

## 04 — Reservas públicas
| Tabela | Campos e regras |
|---|---|
| booking_tokens | appointment_id, token_hash unique, criado/expira/revogado, escopo; segredo criptograficamente aleatório entregue uma vez, sem token claro em DB/logs |
| public_page_revisions | publicação e revisão com mídia, visibilidade e trilha; dados operacionais consultados ao vivo |
| rate_limit_buckets | chave hash por ação/origem, janela, contador atômico, expiração; login, agendamento, token |

Reserva pública sem conta: API resolve slug/unidade ativa, valida serviços/preços/profissional/horizonte/antecedência, cadastra contato e reserva em transação idempotente, retorna resumo e link após commit. Sem confirmação WhatsApp obrigatória; cliente envia manualmente se desejar. Token autoriza apenas a reserva associada, cancelar/reagendar com regras da unidade, rotacionar/revogar conforme política; expiração proposta após atendimento ou prazo a aprovar. Não devolver PII de terceiros ou dados internos. Contato público não é cliente efetivado automaticamente. Revisões publicadas não podem sobrescrever disponibilidade/preços.

## 05 — Operação financeira e estoque
| Tabela | Campos/chaves e relações |
|---|---|
| financial_entries | org/unit, natureza receita/despesa, origem rastreável (attendance/sale/club/manual/expense), valor, competência, vencimento, estado; unique para fato originador; contas a pagar/receber são posições derivadas ou extensões vinculadas, não receitas duplicadas |
| sales / sale_items / combos / combo_items | venda, itens produto/serviço/avulso/combo, quantidades, snapshots, desconto, eventual attendance_id; vínculo único ao fato financeiro ou referência compartilhada |
| payments / payment_allocations | recebimento/pagamento, método, montante, momento, operador, idempotência, alocações a títulos; soma exata, saldo e status derivados |
| refunds / refund_allocations | referência ao pagamento/itens, montante e motivo, auditoria; bloquear estorno maior que líquido, reversão de caixa, estoque e comissão quando aplicável |
| product_categories / products / suppliers / product_suppliers | org, SKU único no escopo definido, código de barras, unidade de medida, custo/preço, mínimo, fornecedor/contatos, histórico |
| stock_balances / stock_movements / stock_transfers | org/unit/product, quantidade decimal, entrada/saída/consumo/venda/perda/ajuste/devolução/transferência, origem e referência; lock saldo, exceção negativa explícita e auditada; transferir com par de movimentos atômicos |
| cash_sessions / cash_movements | unidade, abertura, operador, saldo inicial, fechamento esperado/contado/diferença, método, movimento e vínculo pagamento; índice para caixa aberto conforme política; só espécie altera caixa físico |
| expense_categories / recurring_expenses | regra de recorrência, início, calendário, valor, fornecedor, unidade, categoria, próxima ocorrência; unique(rule_id, competência), vencimento não implica pagamento |
| commission_rules / commissions / commission_adjustments | profissional/serviço/produto, tipo percentual/fixo/salário, prioridade, snapshot; vínculo ao atendimento e pagamento/alocação, valor auferido, ajuste reversivo |
| commission_payouts / commission_payout_items | repasse individual/lote, operador/data, valores/alocação; impedir repasse duplicado; estorno após repasse cria ajuste/débito rastreável |

Invariantes: um fato financeiro por origem; atendimento concluído e título podem existir sem recebimento; pagamentos mistos têm registros por método, parciais criam saldo a receber, posterior liquida mesmo título; pagamento confirmado não editável. Finalização transacional calcula preço/desconto no servidor, estoque, caixa, lançamento, comissão e auditoria; idem estorno. Comissão sobre montante efetivamente recebido e atendimento concluído, proporcional em parcial, descontar estorno, regra clube a aprovar; evitar contabilizar salário como comissão duplicada. Recebimentos e competência separados, resultado não rotulado lucro líquido indevidamente; arredondar rateios determinísticamente e conferir soma. Recorrência gera título previsto, não recebimento. Relatórios somam conjunto completo de filtros, não páginas. Caixa físico=abertura + entradas espécie - saídas espécie, demais métodos separados. Receita do clube entra uma vez no pagamento/competência conforme modelo aprovado; usos não criam nova receita coberta.

## 06 — Relacionamento
| Tabela | Campos/chaves e relações |
|---|---|
| loyalty_programs / loyalty_visits / loyalty_rewards / loyalty_redemptions | regra versionada de visitas, elegibilidade, validade e recompensa; visita pendente por atendimento elegível unique, confirmação/ajuste/reversão, resgate atômico e histórico |
| customer_membership_plans / customer_memberships | plano do clube distinto SaaS, preço, periodicidade, usos/ilimitado, dias/horários/profissionais, regras de saldo, vigência/status, snapshots |
| customer_membership_payments / customer_membership_usage | título financeiro/pagamento vinculado, benefício e consumo por atendimento, unique para uso, lock de saldo/ciclo, cancelamento/renovação e reversão |
| reviews / review_tokens | atendimento unique, hash de link, nota 1–5 CHECK, comentário, consentimento nome, publicação e moderação auditada; média apenas avaliações reais publicadas |
| contact_history | registro de recuperação manual, filtros inativos por última visita, preferência de comunicação |

Módulos desativados não apagam históricos. Fidelidade não anônima e não duplicável; clube valida elegibilidade e usos na conclusão, não cria receita do atendimento coberto; se complemento pago gera apenas diferença. Política de uso/validade e comissão explícita a aprovar.

## 07 — Complementos
| Tabela | Campos/chaves e relações |
|---|---|
| goals | escopo unidade/profissional, indicador, período, alvo |
| notifications / notification_preferences / push_subscriptions | destinatário, tipo, antecedência, status, consentimento, endpoint protegido, revogação |
| onboarding_progress | org/unit, etapas, concluído/pulado e retomada |
| integration_events / export_jobs (se necessário) | outbox, idempotência, origem, IDs externos, status/retry, payload mínimo; sem WhatsApp automático V1.0; exportação autorizada com escopo, expiração e auditoria |

Relatórios, ranking, dashboard e exportações por views seguras/RPC agregada com filtros, escopo, intervalo e paginação. Recibos não fiscais, identificador estável. Diário somente append por serviço autorizado; funcionário não apaga. Índices sugeridos: org/unit/data e status; professional/start; clientes org/telefone normalizado e última visita; título org/unit/vencimento/status; movimentos org/unit/produto/data; audit por unidade/data; memberships user/status; slug único; hash token único; índices parciais em estados ativos, chaves de idempotência e recorrência. Validar EXPLAIN com volume representativo.

## RLS, grants e testes
RLS em toda tabela exposta, deny by default; `auth.uid()` + vínculo ativo/escopo e permissões atuais; políticas SELECT/INSERT/UPDATE (USING + WITH CHECK)/DELETE distintas. Dados sensíveis em tabelas/views restritas, sem confiar na UI para mascarar campos. Views security_invoker quando suportado, RPC privilegiadas mínimas, search_path fixo e grants revogados de PUBLIC/anon/authenticated exceto estritamente necessários; verificar Data API/grants explicitamente. API secret key bypass exige autorização própria. Anon não acessa tabelas privadas; funções públicas só via API limitada. Storage por escopo e publicação. Testar 2 organizações/3 unidades/4 cargos/admin/anon, IDs adulterados, exports, token expirado/revogado, revogação e suspensão. Testes concorrentes com conexões reais (não só mocks): reserva x reserva/bloqueio, mesmos profissionais entre unidades, limites, pagamentos repetidos, saldo estoque, clube e fidelidade, repasse e estorno. Etapa 08 reexecuta toda matriz. Nenhum DDL executado neste planejamento.

## Apêndice — esquema físico da etapa 01
Migrations `20261124000100_foundation.sql` e `20261124000200_storage.sql`, não aplicadas. `profiles(id FK auth.users)`, `platform_admins(user_id)`, `organizations`, `barbershops`, `memberships` (user_id único e um owner por org), `unit_memberships` (FK composta e status), `permissions`, `role_permissions`, `permission_overrides`, `audit_events`. `private.live_session`, `active_profile`, `is_admin`, `member_id`, `has_unit`, `has_permission` verificam identidade atual; schema privado não exposto, grants explícitos; helpers com search_path vazio. Trigger separa identidades e valida overrides/fuso. RLS permite apenas leitura do contexto próprio; escrita de autorização restrita ao papel privilegiado administrativo via SQL nesta fase. `storage.buckets`: barberos-media privado. Bootstrap separado, somente SQL Editor, sem senha. `supabase/tests/01_isolation.sql` contém casos de quatro cargos, duas organizações, três unidades, override, escalada, sessão revogada, suspensão, anonimato; não executado. `manual_tenant_fixture.sql` apenas para homologação. Não há tabelas de etapas futuras. Configurações, idempotência/provisionamento completo e eventos de domínio serão incrementais conforme ROADMAP.

## Rev02 — segurança de sessões (migration 003)
`20261124000300_session_security.sql` é incremental e deve ser aplicada após 001/002; não reaplicar migrations antigas em banco já migrado. Coluna profiles.sessions_valid_after (default -infinity), trigger `private.invalidate_credential_sessions` em `auth.users` quando email/hashed password realmente mudam; SQL helper `private.live_session` requer sessão existente, criação posterior ou igual ao limite, usuário confirmado/não banido e not_after válido. Vínculo, perfil, unidade e organização ativos continuam obrigatórios. Trigger privilegiado tem search_path vazio, sem EXECUTE para papéis normais; revogar acesso direto e não expor schema private. Atenção à compatibilidade com Auth e rehash de senha; testar login, criação admin e atualização admin/usuário. Não alteramos tabelas auth diretamente na aplicação; trigger apenas atualiza perfil. Políticas de RLS e grants das migrations iniciais permanecem, sem escritas concedidas aos clientes. Policy restritiva em storage.objects bloqueia bucket barberos-media a anon/authenticated até implementação de mídia autorizada; validar Advisor e teste de isolamento em banco descartável. Testes SQL ampliados para reset senha, troca email, nova sessão, expiração, banimento, suspensão de vínculo e storage; não executados no ambiente atual. Sem banco ou CLI acessível.

## Migrations incrementais 004–006
004: planos, assinatura, cobrança/recebimento SaaS, despesas, configuração plataforma, páginas, regras de comissão, limites com lock por organização; troca inicial de senha. 005: serviços, atribuições, horários, bloqueios, clientes, contatos, agenda, snapshots, atendimentos, fila, ocupações com exclusão GiST global por membership. 006: páginas/revisões, tokens hash/expiração/revogação, buckets rate limit e comandos públicos. Novas tabelas RLS habilitado sem grants diretos a anon/authenticated; acesso por funções com escopo explícito. Testes SQL de fixture ampliados, não executados. Não reaplicar migrations anteriores no banco Rev02.


## Atualização RC4 (27/11/2026) — prioridade sobre instruções antigas

Preservar a base, dados, permissões, identidade, cache e requisitos existentes. A solicitação integral está em `referencias/REVISAO_CORRECOES_RC4.txt`; a matriz e os limites em `docs/REVISAO_RC4.md`. 001–027 já identificadas no BarberOS remoto, 028 aplicada diretamente e verificada; 029–031 aguardam validação isolada, não aplicar em produção. Consulte `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt`, não repita SQL instalado. RC4 é uma candidata, não versão comercial.


## RC5 — 27/11/2026

032 `20261127193919_rc5_default_working_hours.sql` aplicada no BarberOS; acrescenta opening_time, closing_time, open_weekdays, effective_hours e ajusta slot_state e projeção calendar. 033 `20261127200000_operational_sales_club.sql` e 034 `20261127200100_inventory_quick_cash.sql` aguardam homologação isolada. 029–031 já instaladas. Não repetir 001–032 no banco conectado.


## RC6 — 27/11/2026

035 (20261127211916_rc6_agenda_display.sql) adiciona display_grid_minutes e atualiza catálogo/configuração de agenda; aplicada no BarberOS. 036 fila transacional; 037 pagamento explícito, fidelidade, registro rápido e metas; 038 snapshots mensais e pagamento da equipe; 039 reversões auditáveis. 036–039 não aplicadas, exigem banco descartável para validar consistência, isolamento, concorrência e idempotência. Preservadas migrations 001–034; 033–034 verificadas no banco conectado por estrutura e funções. Não repetir 001–035.


## RC7 — 27/11/2026

040 (20261127220353_rc7_checkout_history.sql) já aplicada: projeção autorizada de checkouts, mantendo total e recebido original separados de pagamentos posteriores/estornos. Fonte financeira permanece tenant_receipts, sem duplicar receitas. 041 (20261127223000_rc7_manual_benefits.sql), pendente: uso e resgate sem appointment_id, covered_cents zero, request_id único por unidade, travas de unidade e período, histórico e reversão, bloqueio de cobertura legada e desativação das visitas automáticas. Não reexecutar 001–040 no banco conectado. 041 exige validação isolada; as 39 migrations anteriores foram preservadas.

</details>


## RC9 — banco preservado
Nenhuma alteração de banco nesta rodada. Os 42 arquivos de migrations da RC8 recebida permanecem byte a byte iguais. A correção de caixa 042 continua no pacote; não reaplicar migrations instaladas. A retirada de fila e avaliações é exclusivamente de apresentação/rotas; nenhum registro ou autorização foi revogado. O estado remoto não foi consultado novamente na RC9, por não existir necessidade de alteração estrutural.

## RC10 — estado verificado em 29/11/2026
043 `20261129211847_rc10_public_catalog.sql` aplicada no projeto BarberOS: catálogo exibe ativos/publicados; vínculos continuam necessários para reserva e horários públicos padrão usam expediente da unidade. 044 `20261129212114_rc10_public_content.sql` aplicada: allowlist de conteúdo opcional em JSON, sem alterar publicações existentes. 045 `20261129213000_rc10_categories_history.sql` pendente: categorias isoladas por unidade/tipo com RLS e acesso por RPC autorizada, histórico de auditoria/status, jornadas em lote com trava e validação de reservas futuras. Ver ATUALIZACAO_SUPABASE. Nenhum dado de produção alterado por teste. 19 agendamentos, 5 serviços, 4 produtos, 1 página publicada e 1 administrador preservados na conferência; nenhuma tabela pública sem RLS.


## RC12.1 — atualização de estabilização

Consulte `docs/REVISAO_RC121.md` e `docs/REQUISITOS_RC121.md` para o estado real, limitações e checklist. Migrations 049/050 já aplicadas no BarberOS conectado; 051–053 pendentes de homologação (guia `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`). Versão 1.0.0-rc.12.1; não liberada para produção. Manual PDF anterior mantido como referência histórica.


## RC12.2 — 04/12/2026

053 instalada; 054 comissão combinada; 055 jornada inicial; 056 termos salariais; 057 visibilidade. 051/052/054–057 pendentes; não recalcular histórico.
