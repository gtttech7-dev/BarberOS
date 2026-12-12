# Requisitos pontuais RC12.3

Remover somente o card público do dashboard e mover ações ao editor; jornada no cadastro por dia/unidade e aplicação em lote; gerenciar capa, logo e galeria sem URL técnica; comprovante persistente curto, dados completos e exportações sem UUID. Preservar sistema, dependências e dados. Validar fluxo real antes de aprovar comercialização.

---

# Adendo RC12

Requisitos integrais em `docs/REQUISITOS_RC12.md`; matriz de implementação e limitações em `docs/REVISAO_RC12.md`. Nenhum requisito anterior removido.

# RC11 — requisitos adicionais

Pedido integral preservado em `docs/REQUISITOS_RC11.md`. Matriz de implementação parcial em `docs/REVISAO_RC11.md`. Requisitos anteriores mantidos.

# Requisitos da RC8

A RC8 mantém as rotas, permissões e operações da RC7 e aplica a identidade grafite e azul elétrico às áreas de gestão, plataforma e reservas.

| Área | Comportamento esperado |
| --- | --- |
| Identidade | Tema escuro grafite e claro de alto contraste, fonte local, bordas discretas e movimento reduzido conforme o sistema do dispositivo. |
| Navegação | Menu flutuante recolhível, busca local com sinônimos, favoritos reordenáveis e atalhos filtrados por cargo, módulos e unidade. Barra inferior padrão no celular e alternativa lateral nas configurações. |
| Painel | Saudação no fuso da unidade, indicador principal configurável, cards menores, atalhos e próximos horários. Apenas métricas autorizadas vindas do resumo da unidade. |
| Super Admin | Cabeçalho próprio, período selecionável, visão de assinaturas, fluxo financeiro, crescimento e histórico. Personalização preservada. |
| Gráficos | Linha suavizada, barras comparativas, distribuição circular e ranking horizontal. Valores consultáveis com ponteiro, toque, teclado ou tabela diária. Um período sem movimento apresenta estado vazio. |
| Agenda e atendimento | Horários no fuso da unidade, grade com coluna de horas e seleção de profissional no celular. Kanban com aproximadamente cinco cards visíveis por coluna, rolagem interna e ações nos detalhes. |
| Reserva pública | Logo opcional, seleção de vários serviços, profissional elegível, disponibilidade real, resumo e confirmação. Avaliações e informações de contato refletem a publicação da unidade. |
| Documentos e acesso | Login com fundo abstrato animado, documentos acessíveis e aceite pelo fluxo existente. |
| Desempenho e privacidade | Módulos por demanda, deduplicação de leituras, cache curto do catálogo público, disponibilidade sem reaproveitamento após a resposta e atualização dirigida às consultas afetadas. Preferências visuais ficam no dispositivo. |

Os testes, suas condições e o estado do banco estão em `PROGRESS.md` e `DATABASE.md`.

<details>
<summary>Histórico técnico até a RC7</summary>

# Complemento de requisitos — RC3 e FINAL

Os requisitos adicionais integrais estão em `referencias/16_REQUISITOS_RC3.txt` e `referencias/17_REQUISITOS_FINAL.txt`. Não foram removidos requisitos antigos. A matriz `docs/REVISAO_FINAL.md` é a referência atual de estado, não as marcações históricas. Em particular, são obrigatórios controle de multiunidade, personalização, PDV simples, termos/privacidade/versionamento, manual e homologação isolada. Automação WhatsApp permanece fora desta versão.

---

## Histórico anterior (pode estar desatualizado)

# BarberOS V1.0 — requisitos do produto

## Objetivo e limites
Construir do zero um SaaS comercial de gestão para barbearias pequenas (geralmente 1–2 profissionais, inicialmente até 5 funcionários por estabelecimento), usando FixFlowOS V7.5 como referência visual, funcional e administrativa, sem copiar sua arquitetura de documentos legada. A V1.0 inclui todos os módulos abaixo; desenvolver incrementalmente. Automação WhatsApp somente em V1.1. Sem sistema de chamados; suporte por WhatsApp. Domínios personalizados ficam para depois. Não exigir gateway de cobrança automática. Idioma pt-BR, moeda BRL, horários 24h, fuso configurável por unidade (padrão brasileiro).

## Arquitetura e design
React, TypeScript, Vite, Tailwind, Lucide, React Router, Supabase Auth/PostgreSQL/Storage, API própria segura, Vercel, PWA. Dependências estáveis compatíveis e lockfile; documentação oficial atual. Banco relacional, migrations, constraints, índices e RLS. Separar layouts, componentes, páginas, serviços, API, autorização, validação, testes e integrações. Preferências não sensíveis podem ficar em armazenamento local; dados comerciais não. Interface empresarial compacta, evolução do FixFlowOS: menu lateral categorizado/recolhível, barra superior, tabelas, filtros, formulários, skeletons, estados vazios, erros claros, modais acessíveis, ações rápidas, modo foco, compacto e preferências individuais. Tema escuro grafite #0D1117, superfícies #161E2A, bordas #293544, azul #2563EB e destaque #438CFF, texto #F1F5F9 e #94A3B8. Claro #F1F5F9, branco #FFFFFF, bordas #DCE3EB, texto #162234/#64748B, mesmo azul. Ajustar contraste. Evitar cards gigantes, gradientes, espaços desperdiçados, aparência genérica. Mobile com navegação adaptada e sem apertar layout desktop.

## Ambientes, contas e unidades
Três ambientes: Super Admin exclusivo da plataforma (/admin); painel privado (/app, /login); página pública (/b/:slug) e gerenciamento seguro de reserva (/reserva/:token). Super Admin cria proprietários e unidades manualmente, define e-mail, senha inicial, contatos, plano, teste, edita/suspende/reativa/arquiva. Não há cadastro público de proprietário ou funcionário. Dono cria funcionários com nome, e-mail, senha inicial, telefone, cargo, permissões, unidades e regras de comissão; entrega credenciais diretamente. Sem confirmação obrigatória de e-mail para criação administrativa, sem login Google obrigatório. Alteração de senha/e-mail com reautenticação, unicidade, proteção contra abuso e revogação de sessões quando necessário; não depender do Gmail para alteração, mas não enfraquecer a segurança ou permitir apropriação de endereço alheio. Recuperação administrativa segura e troca inicial configurável. Senhas nunca em texto puro.
Um proprietário tem uma organização e várias unidades; visão inicial consolidada com faturamento, despesas, resultado, agenda, clientes, comissões, comparativos; seletor Todas as unidades ou uma unidade. Cada escrita exige unidade explícita. Funcionário pode atuar em várias unidades da mesma organização com uma conta; contar funcionário único uma vez no plano, proprietário separado. Evitar conflitos de agenda do mesmo profissional entre unidades. Isolar organizações e unidades, inclusive relatórios e exportações.

## Permissões
Quatro cargos: proprietário (acesso completo à organização); gerente (agenda, atendimento, clientes, serviços, estoque, operação, vendas e recebimentos; financeiro sensível restrito por padrão); barbeiro (agenda geral da unidade, própria agenda, agendamentos, atendimentos, clientes, recebimentos autorizados, próprias comissões, serviços, fidelidade, disponibilidade conforme autorização); recepcionista (agenda geral, fila, clientes, reagendamento/cancelamento, recebimentos e vendas autorizados). Custos, lucros, comissões alheias, administração e alterações de permissões restritos por padrão. Dono personaliza permissões granulares dentro de limites seguros; funcionário não eleva próprias permissões. Super Admin separado; acesso a dados privados de clientes não irrestrito, suporte excepcional justificado e auditado. Validação no servidor, não apenas ocultação de UI.

## Navegação e dashboard
Principal: visão geral, agenda, atendimentos, fila. Relacionamento: clientes, fidelidade, clube de assinaturas, recuperação, avaliações. Operação: PDV/vendas, serviços, estoque, fornecedores. Gestão: caixa, financeiro, comissões, equipe/permissões, metas, relatórios, ranking, diário. Sistema: configurações, minha conta, suporte WhatsApp. Módulos opcionais podem ser ocultados/desativados pelo dono sem apagar histórico; não são limitações comerciais. Dashboard do dono: receita hoje/mês, despesas, resultado, agendados, concluídos, espera, cancelamentos/faltas, ticket médio, comissões pendentes, contas a receber, estoque baixo, vencimentos, gráficos e comparativos, serviços/profissionais, horários movimentados, metas, ações rápidas. Funcionário: agenda, próximos atendimentos, volume próprio, fila, próprias comissões e avisos permitidos. Dados reais, nada fictício em produção.

## Serviços, disponibilidade e agenda
Catálogo com nome, descrição, categoria, ícone/imagem opcional, preço, duração padrão 30 min configurável, ativo, profissionais habilitados, comissão e custo opcionais, disponibilidade pública. Cada profissional pode definir duração própria por serviço, jornada, dias, pausas, almoço, folgas, férias, bloqueios e unidade. Múltiplos serviços no mesmo agendamento; somar duração e valor, guardar snapshots históricos. Grade de 15/30 min configurável sem confundir com duração real. Agenda diária/semanal/mensal, linha do tempo por horas, colunas por profissional, agenda geral, lista e Kanban. Filtros unidade/profissional/data/status/serviço/origem. Mostrar livre, ocupado, bloqueado, intervalo, fora do expediente, chegada, em atendimento, concluído, cancelado, falta. Agendamento de um profissional não bloqueia os demais. Banco deve impedir sobreposição por profissional inclusive entre unidades via transação/constraint e validação atômica de disponibilidade; testar concorrência, bloqueios e reagendamento. Painel cria reserva com cliente existente/novo, nome, telefone, unidade, profissional, serviços, data/hora, duração, preço, notas, origem; pode editar, reagendar, cancelar, marcar chegada, atraso, falta, início e conclusão.

## Página pública — imagem anexada é referência principal
Página direta de agendamento (não landing institucional extensa), padronizada, fiel à composição da imagem: fundo grafite, destaque azul em vez de laranja, cabeçalho com logo/nome/endereço/avaliações reais, cards de serviços com preço e duração, seleção de horário clara, resumo e botão de confirmação. Adaptar para desktop e mobile sem sacrificar legibilidade. Mostrar localização, WhatsApp, horário de funcionamento, informações essenciais. Cliente sem conta escolhe um ou mais serviços, barbeiro disponível (ou qualquer disponível se oferecido), data/horário; horários ocupados/indisponíveis visíveis mas desabilitados, sem dados de terceiros. Solicitar nome, sobrenome, telefone WhatsApp, observação opcional. Revisão com serviços, profissional, unidade, data, hora, duração, valor; aviso discreto para chegar 5 minutos antes. Confirmação automática e persistida antes de oferecer botão WhatsApp com mensagem pré-preenchida (cliente envia manualmente). Não depender do envio para efetivar a reserva. Tela de sucesso com resumo, copiar informações, link individual seguro. Cancelar/reagendar sem conta via token aleatório não previsível, armazenado de forma segura, com expiração/revogação, rate limit e sem logs de token. Dono configura antecedência mínima de reserva, cancelamento/reagendamento e horizonte máximo. Cancelamento libera horário; reagendamento atômico mantém reserva anterior se novo horário falhar. Sem aprovação manual. Editor da página somente Super Admin (logo, fotos, nome, descrição curta, endereço, localização, WhatsApp, Instagram, slug, visibilidade de avaliações e campos públicos, prévia mobile/desktop, salvar/publicar). Serviços/preços/profissionais/horários atualizados pelo dono refletem automaticamente. Não construir editor genérico.

## Atendimentos e fila
Atendimentos separados da agenda: agendado, chegou, aguardando, em atendimento, concluído, cancelado, falta; status financeiro independente. Kanban aguardando/em atendimento/concluído e lista/horários. Guardar profissional, unidade, cliente, serviços, início/fim previsto e real, produtos vendidos/consumidos, desconto, valor, pagamento, comissão, origem, notas. Atendimento rápido obrigatório sem reserva e cliente opcional: profissional, serviços, produtos/desconto, recebimento e conclusão; sem cliente fictício nem fidelidade anônima. Fila de espera: nome, chegada, tempo de espera, serviço, profissional preferido ou qualquer disponível, posição, status; adicionar, reordenar com autorização, atribuir, iniciar, desistência, remover e converter sem conflito.

## Clientes e relacionamento
Separar Cadastrados, Via site (contatos ainda não efetivados) e Inativos. Nome/sobrenome/telefone em cada reserva, sugerir vínculo interno pelo telefone, nunca mesclar automaticamente pessoas diferentes ou revelar dados privados publicamente. Efetivar/vincular contato, corrigir, arquivar conforme permissão. Perfil com origem, unidade, profissional preferido, visitas, serviços, última visita, próximos horários, cancelamentos, faltas, total gasto, ticket médio, dívidas, fidelidade, clube, observações e WhatsApp. Busca e exportação autorizada.
Fidelidade opcional: dono escolhe quantidade de visitas, desconto fixo/percentual, serviço grátis ou recompensa, elegibilidade, validade e resgate. Atendimento elegível concluído gera visita pendente de confirmação; confirmação posterior autorizada, ajustes manuais com motivo, histórico/relatório; impedir duplicação, registrar resgate e reversões. Cartão visual de progresso.
Clube opcional (diferente do SaaS): plano criado pela barbearia com nome, preço, periodicidade, quantidade de serviços/usos, dias e horários permitidos, profissionais elegíveis, validade, pagamento, renovação, cancelamento, regras de saldo; semanal/quinzenal/mensal/avulso/personalizado/ilimitado. Cadastro e pagamentos manuais, status ativo/pendente/vencido/cancelado/encerrado; vencimento, utilizações, saldo e histórico. Identificar benefício ao concluir atendimento, impedir exceder limites, não duplicar receita já coberta pela mensalidade; regra explícita de comissão de clube. Desativação sem perda do histórico.
Recuperação: filtros 15/30/60/90 dias e personalizado; última visita/serviço, profissional, histórico de contato, botão WhatsApp manual e registro de contato; respeitar preferências de comunicação. Avaliações: link individual após atendimento, nota 1–5, comentário opcional, nome autorizado, uma por atendimento, moderação auditada, média de avaliações reais publicadas, sem inventar avaliações.

## Pagamentos, comissões e PDV
Finalização com serviços/produtos, desconto autorizado, total, recebido, saldo; PIX, dinheiro, crédito, débito, transferência, outros, misto, parcial, pendente/fiado. Conta a receber identificada quando houver dívida. Recebimento posterior. Operação transacional/idempotente integra atendimento, financeiro, caixa, estoque, comissão, cliente e auditoria. Estorno/correção autorizados, não editar pagamento confirmado diretamente. Comissão somente sobre atendimento concluído e valor efetivamente pago; parcial proporcional conforme regra, sem comissão sobre saldo não recebido. Configurar percentual por profissional/serviço, valor fixo, produtos, salário fixo quando aplicável e prioridade; snapshots históricos; repasses individuais/lote, valores pendentes/pagos, reversão em estorno inclusive já repassado. Regra explícita para clube pago e utilização. Funcionário vê própria comissão; dono vê equipe.
PDV com produtos, serviços, combos, itens avulsos autorizados, busca, carrinho, quantidade, preços, descontos, cliente opcional, recebimentos mistos, histórico, estorno e comprovante. Baixar estoque automaticamente; não duplicar receita se serviço já registrado no atendimento.

## Estoque, fornecedores e caixa
Produtos: nome, categoria, SKU, código de barras opcional, fornecedor, custo, preço, quantidade, unidade de medida, mínimo, notas, ativo. Entradas, saídas, ajustes, vendas, devoluções, consumo interno, perdas, transferências entre unidades. Separar consumo/venda, permitir frações para ml/g; alertas de estoque baixo; não permitir saldo negativo sem fluxo explícito autorizado; restringir custos/margens. Fornecedores: nome, telefone, WhatsApp, e-mail, endereço, produtos, notas, histórico de compras, busca/filtro.
Caixa: abertura, saldo inicial, entradas/saídas, sangria, suprimento, recebimento, estorno, fechamento, conferência, responsáveis e histórico. Dinheiro físico só inclui espécie; PIX/cartão nos totais separados. Fechamento com esperado, contado, diferença, totais por método, notas. Opção de exigir caixa aberto.

## Financeiro e relatórios
Receitas/despesas, a receber/a pagar, pendências/parciais, fluxo de caixa, custos, comissões, resultado, indicadores, consolidação por organização/unidade. Despesas fixas/variáveis/avulsas/recorrentes (aluguel, água, luz, internet, salários, comissões, produtos, equipamentos, marketing etc.), descrição/categoria/unidade/valor/vencimento/pagamento/recorrência/status/fornecedor/notas. Vencimento não é pagamento; distinguir previsto/realizado/recebido. Não chamar resultado parcial de lucro líquido. Origem rastreável; uma receita por fato financeiro, sem duplicidade entre agenda/atendimento/PDV/caixa/financeiro/clube. Valores em centavos ou decimal exato. Metas por unidade/profissional: faturamento, atendimentos, vendas, novos clientes. Relatórios por dia/semana/mês/ano/período: agenda, serviços, recorrência, cancelamentos, faltas, ocupação, horários de pico, ticket médio, clientes, comissões, vendas, estoque, fidelidade, clube e financeiro. Rankings por volume, serviços, vendas, avaliações/desempenho com permissões. Exportar PDF e Excel; exportação autorizada dos dados. Recibos simples para imprimir/baixar PDF/compartilhar manualmente WhatsApp, com loja, data, itens, valor, método, identificador; não documentos fiscais. Opção discreta.

## Diário, notificações, configuração e PWA
Auditoria cronológica com ator, data/hora, unidade, tipo, descrição, filtros; agendamentos/status/pagamentos/estornos/estoque/caixa/equipe/permissões/fidelidade/clube/alterações importantes. Não permitir apagar logs por funcionários; sem segredos. Notificações configuráveis: novos agendamentos, cancelamentos, reagendamentos, próximos horários, atrasos, estoque baixo, fidelidade, cobranças; som, antecedência, push quando suportado e autorizado; sem prometer suporte universal. Onboarding com progresso: informações, horários, serviços, profissionais, disponibilidade, formas de pagamento, comissão opcional, revisão do site; pular módulos opcionais. Configurações gerais, unidade, agenda, serviços, equipe, caixa, financeiro, comissão, fidelidade, clube, notificações, aparência, módulos, privacidade/exportação. PWA instalável para painel, manifest, ícones, service worker, instruções Android/iOS, fallback offline. Site público sem instalação. Nunca confirmar operações offline, evitar cache de dados privados, limpar sessão/cache privado ao sair.

## Super Admin e comercial
Dashboard: proprietários, unidades ativas/suspensas, testes, assinaturas, vencimentos, receita recorrente normalizada, recebimentos reais, despesas, resultado e crescimento. Gestão de contas/unidades: criar, editar, redefinir acesso, suspender/reativar, arquivar, contatos, slug, vínculos, limites e histórico; exclusões permanentes com confirmação, backup e retenção. Editor público descrito acima. Planos configuráveis, todos com mesmas funcionalidades, limites apenas de unidades e funcionários únicos da organização, proprietário fora da contagem. Mensal/trimestral/anual, preço, descrição, promoções, status, limites inclusive ilimitado quando definido, condições contratadas preservadas; validar limites atomicamente. Assinaturas: contratação, início, teste, vencimento, preço contratado, desconto, pagamentos, mudança de plano, renovação/cancelamento, suspensão manual. NUNCA bloquear automaticamente por atraso ou fim de teste; alertar antes/no dia/depois, antecedência configurável; central de cobrança com filtros, valores e WhatsApp manual pré-preenchido. Suspensão manual validada no servidor, preservar dados. Financeiro da plataforma separado: receitas, recebimentos, pendências, despesas de infra/hospedagem/marketing/ferramentas etc., MRR/ARR normalizados por periodicidade, inadimplência e crescimento. Suporte por WhatsApp configurável, sem tickets.

## Integração futura WhatsApp
Preparar camada comum de serviços/API para consultar unidades, serviços, profissionais, horários, criar/cancelar/reagendar/consultar reserva autorizada; origem do agendamento, IDs externos, eventos, idempotência e webhooks autenticados futuramente. Não criar chatbot, disparos automáticos, integração não oficial ou módulo vazio no painel da barbearia. Central administrativa futura apenas no Super Admin; sem botão falso. Utilizar regras idênticas para todas as origens.

## Banco, segurança, desempenho
Modelar plataforma (admins, owners, plans, saas_subscriptions/invoices/payments, expenses, settings, audit), organizações/unidades (organizations, barbershops, profiles, memberships, unit_memberships, permissions, preferences, settings, public_pages), agenda (services, professional_services, working_hours, exceptions, blocked_times, appointments, appointment_services/status_history, booking_tokens, waiting_queue), clientes (customers, booking_contacts, notes, contact_history, reviews), operação (attendances, items, sales, payments, allocations, refunds), gestão (products, categories, suppliers, stock_movements, cash_sessions/movements, financial_entries, recurring_expenses, commission_rules/commissions/payouts), relacionamento (loyalty_programs/visits/rewards, customer_membership_plans/memberships/payments/usage), notifications/goals/audit/integration_events. Ajustar nomes e evitar redundância; FKs, integridade organização/unidade, índices, timezone, valores exatos. RLS em tabelas expostas, grants mínimos, autorização servidor e validação de identidade/vínculos atuais; não confiar em IDs/cargos/valores do navegador ou metadados editáveis. Chaves privadas só no servidor. Proteção XSS/CSRF conforme arquitetura, rate limit login e reservas, tokens seguros, armazenamento de imagens com políticas, dados públicos mínimos, privacidade/LGPD, exportação/correção/exclusão respeitando retenção. Revisar funções privilegiadas. Paginação e filtros no servidor, agregações completas, lazy loading, imagens otimizadas, erros claros, evitar carregar todo banco ou dependências supérfluas.

## Testes e entrega
Testar criação de conta, unidades e funcionários, alteração segura de e-mail/senha, quatro cargos, isolamento organização/unidade, limites únicos e concorrência, disponibilidade individual e múltiplos serviços, conflito simultâneo e entre unidades, cancelamento/reagendamento público, atendimento rápido/fila, misto/parcial/posterior, idempotência, comissão e estorno, estoque/caixa físico, fidelidade e resgate, clube/receita sem duplicação, despesas recorrentes, consolidação, alertas sem suspensão automática, suspensão manual, editor, responsividade, PWA, rotas, auditoria e acesso indevido. Testes reais, não inventar resultados. Entregar código, API, migrations/RLS/índices, .env.example sem segredos, .gitignore, package.json e lockfile, Vite/Vercel, manifest/service worker/ícones, testes, README Windows, setup Supabase/Storage/Auth/Super Admin seguro, deploy Vercel, backup/manutenção, comandos dev/build/lint/typecheck/test/env. Dados demo separados. Se não houver acesso à infraestrutura, entregar configuração manual e declarar pendências. Não considerar pronto apenas pelo build. Sem botões falsos, integrações simuladas, requisitos removidos silenciosamente ou dados fictícios reais. Preservar funcionalidades anteriores, documentação e commits por etapa. V1.0 somente após homologação.


# Complemento autorizado — correções e entrega V1.0 (24/11/2026)

# BarberOS — Correções gerais, implementação das etapas restantes e entrega V1.0

Autorizo a continuação do desenvolvimento do BarberOS.

Quero que você implemente todas as correções descritas abaixo e, em seguida, desenvolva integralmente as etapas restantes do projeto.

Consulte obrigatoriamente o REQUIREMENTS.md, os documentos de arquitetura, o PROGRESS.md e os arquivos de instruções originais.

Não reinicie o projeto do zero.

Não remova funcionalidades existentes.

Não interrompa o desenvolvimento entre as etapas para solicitar minha autorização.

# PARTE 1 — CORREÇÕES E MELHORIAS

## 1. Senhas e autenticação

Simplifique os requisitos de senha dos proprietários e funcionários.

- Reduzir o mínimo de 12 para 8 caracteres.
- Não exigir letras maiúsculas.
- Não exigir letras minúsculas.
- Não exigir números.
- Não exigir caracteres especiais.
- Permitir que o usuário escolha sua própria combinação de caracteres.
- Permitir senhas maiores, preenchimento automático e gerenciadores de senhas.
- Manter proteção contra tentativas excessivas de login.
- Bloquear senhas conhecidas como comprometidas, quando houver suporte.

Adicionar o ícone de olho para mostrar e ocultar a senha em todos os campos correspondentes:

- Login.
- Criação de proprietário.
- Criação de funcionário.
- Alteração de senha.
- Redefinição de senha.
- Confirmação de senha.

A senha deverá permanecer oculta por padrão.

Não obrigar o proprietário ou funcionário a trocar a senha no primeiro acesso. A troca deverá ser opcional.

Preservar a persistência segura da sessão, renovação de tokens e encerramento de sessão.

Manter proteções adicionais para o Super Admin e disponibilizar autenticação multifator quando suportada.

## 2. Máscaras e formatação automática

Crie componentes reutilizáveis de formulário que apliquem automaticamente os formatos brasileiros.

Formatos obrigatórios:

- CPF: 000.000.000-00.
- CNPJ: 00.000.000/0000-00.
- Celular: (00) 00000-0000.
- Telefone fixo: (00) 0000-0000.
- CEP: 00000-000.
- Data: DD/MM/AAAA.
- Horário: HH:mm.
- Dinheiro: R$ 150,00.
- Porcentagem: 50%.

O usuário não deverá precisar digitar manualmente símbolos, pontos, traços e separadores.

Permitir colar informações com ou sem formatação.

Utilizar teclados adequados nos dispositivos móveis.

Validar os dados no frontend e no backend.

Não tornar CPF ou CNPJ obrigatórios sem necessidade.

Aplicar essas melhorias em todas as telas existentes e nas próximas funcionalidades.

## 3. Valores monetários

Todos os preços e valores financeiros deverão ser apresentados em reais.

Exemplos:

- R$ 30,00.
- R$ 150,50.
- R$ 1.250,00.
- R$ 15.000,00.

Se o usuário quiser cadastrar um corte de R$ 50,00, deverá digitar 50, e não 5000.

O símbolo R$ deverá aparecer nos campos monetários.

Aplicar essa regra em:

- Serviços.
- Produtos.
- Planos.
- Assinaturas.
- Comissões.
- Descontos.
- Pagamentos.
- Caixa.
- PDV.
- Financeiro.
- Super Admin.

Internamente, utilizar centavos inteiros ou tipos decimais exatos para preservar a precisão financeira.

A conversão deverá ser automática e invisível para o usuário.

## 4. Localização brasileira

Padronizar todo o sistema para português brasileiro.

- Datas no formato DD/MM/AAAA.
- Horários no formato de 24 horas.
- Moeda em reais.
- Separador decimal por vírgula.
- Separador de milhares por ponto.
- Calendários em português.
- Meses e dias da semana em português.
- Mensagens de validação e erros em português.

Utilizar inicialmente o fuso horário America/Sao_Paulo, permitindo configuração por estabelecimento.

Preservar formatos internos apropriados para armazenamento e processamento no banco de dados.

## 5. Criação de unidades pelo proprietário

O Super Admin será responsável por criar inicialmente a conta do proprietário e sua primeira barbearia.

Depois disso, o próprio proprietário poderá cadastrar novas unidades, respeitando os limites do plano contratado.

Adicionar uma área de gerenciamento de unidades.

Permitir:

- Criar unidades.
- Editar informações.
- Configurar horários.
- Vincular funcionários.
- Configurar serviços.
- Consultar indicadores.
- Definir unidade principal.
- Arquivar unidades com segurança.

Validar os limites de unidades e funcionários diretamente no backend.

O proprietário não será contabilizado como funcionário.

Funcionários compartilhados entre unidades deverão ser contabilizados apenas uma vez.

Caso o limite do plano seja atingido, informar que o proprietário precisa entrar em contato com o suporte para ampliar seu plano.

A personalização visual dos sites públicos continuará sob responsabilidade do Super Admin.

## 6. Seleção automática da unidade

Não obrigar o proprietário a selecionar uma unidade sempre que acessar o sistema.

A primeira unidade cadastrada deverá ser considerada automaticamente a unidade principal.

Ao entrar no sistema, abrir diretamente essa unidade.

Permitir:

- Alterar a unidade principal.
- Alternar entre unidades.
- Acessar uma visão consolidada de todos os estabelecimentos.

Caso exista apenas uma unidade, ocultar seletores desnecessários.

Caso existam várias unidades, utilizar um seletor discreto na barra superior.

Funcionários deverão acessar automaticamente uma unidade autorizada.

As operações comerciais deverão continuar vinculadas corretamente à unidade responsável.

## 7. Redesenhar a interface de permissões

A interface atual de permissões está muito técnica e difícil de entender.

Analise o print anexado.

Não apresentar identificadores internos como:

- cash.open
- cash.close
- cash.adjust
- availability.own
- customers.create
- appointments.update

Esses identificadores poderão continuar existindo internamente, mas deverão ser traduzidos para nomes compreensíveis.

Ao cadastrar um funcionário, o proprietário deverá inicialmente selecionar seu cargo:

- Gerente.
- Barbeiro.
- Recepcionista.

Cada cargo deverá carregar automaticamente as permissões recomendadas.

O proprietário não deverá precisar configurar manualmente dezenas de permissões para criar um funcionário.

A personalização avançada deverá ser opcional.

Organizar as permissões em categorias.

### Agenda

- Visualizar agenda geral.
- Visualizar própria agenda.
- Criar agendamentos.
- Reagendar.
- Cancelar agendamentos.
- Alterar disponibilidade.

### Atendimentos

- Criar atendimento.
- Iniciar atendimento.
- Finalizar atendimento.
- Registrar pagamentos.
- Conceder descontos.

### Clientes

- Visualizar clientes.
- Cadastrar clientes.
- Editar clientes.
- Consultar histórico.

### Caixa e vendas

- Abrir caixa.
- Fechar caixa.
- Realizar vendas.
- Registrar recebimentos.
- Realizar sangria.
- Realizar suprimento.
- Realizar ajustes de caixa.
- Estornar pagamentos.

### Estoque

- Consultar produtos.
- Cadastrar produtos.
- Registrar entradas.
- Registrar saídas.
- Alterar preços.
- Visualizar custos.

### Financeiro

- Visualizar faturamento.
- Visualizar despesas.
- Visualizar resultado financeiro.
- Registrar despesas.
- Consultar contas a receber.

### Equipe e comissões

- Visualizar próprias comissões.
- Visualizar comissões da equipe.
- Consultar equipe.
- Gerenciar informações autorizadas.

Criar categorias equivalentes para todos os demais módulos.

Utilizar checkboxes ou switches intuitivos.

Adicionar:

- Categorias recolhíveis.
- Busca por permissões.
- Descrições explicativas.
- Seleção de todas as permissões autorizadas de uma categoria.
- Contador de permissões habilitadas.
- Botão para restaurar as permissões padrão do cargo.

Preservar todas as verificações de autorização no backend e no banco.

Não permitir elevação indevida de privilégios.

## 8. Gráficos financeiros

Quero uma área financeira profissional, visualmente organizada e com gráficos realmente úteis.

Implementar:

- Evolução do faturamento.
- Comparação entre receitas e despesas.
- Evolução do resultado financeiro.
- Distribuição das formas de pagamento.
- Faturamento por profissional.
- Faturamento por serviço.
- Faturamento por unidade.
- Despesas por categoria.
- Evolução das comissões.
- Contas a receber.
- Comparação com períodos anteriores.

Adicionar filtros:

- Hoje.
- Ontem.
- Últimos 7 dias.
- Últimos 30 dias.
- Este mês.
- Mês anterior.
- Este ano.
- Período personalizado.

Os gráficos deverão funcionar nos temas claro e escuro.

Utilizar dados reais do banco de dados.

Diferenciar receitas, recebimentos, despesas, valores pendentes e resultado financeiro.

Não criar gráficos fictícios.

Respeitar as permissões de cada funcionário.

## 9. Otimização do banco de dados e das APIs

Quero reduzir o consumo de recursos do Supabase e melhorar a velocidade do sistema.

Não quero que o BarberOS consulte repetidamente o banco sempre que o usuário trocar de página, abrir um formulário ou pesquisar alguma informação.

Implemente uma estratégia profissional de cache, utilizando TanStack Query ou tecnologia equivalente compatível com o projeto atual.

Implementar:

- Cache de consultas em memória.
- Reaproveitamento de informações recentes.
- Deduplicação de requisições simultâneas.
- Atualização seletiva em segundo plano.
- Invalidação seletiva do cache.
- Paginação.
- Debounce em pesquisas.
- Carregamento sob demanda.
- Consultas otimizadas.
- Índices no PostgreSQL.
- Agregações financeiras no servidor.
- Prevenção de consultas N+1.

Quando os dados autorizados já estiverem carregados e possuírem volume pequeno, realizar pesquisas e filtros localmente.

Exemplo:

Se o profissional acabou de abrir uma lista de clientes e pesquisar um nome, não consultar novamente o banco a cada caractere digitado quando os registros necessários já estiverem disponíveis em memória.

Para grandes volumes, utilizar pesquisas paginadas e indexadas no servidor.

Evitar recarregar módulos inteiros após pequenas alterações.

## 10. Cache persistente no dispositivo

Utilizar armazenamento local controlado para informações que não precisam ser consultadas constantemente.

Podem ser armazenados de forma persistente:

- Preferências visuais.
- Configurações não sensíveis.
- Catálogo público de serviços.
- Informações comerciais públicas.
- Imagens públicas.
- Arquivos estáticos.
- Informações expressamente classificadas como não sensíveis.

Utilizar IndexedDB quando houver necessidade de armazenamento estruturado.

Informações privadas de clientes, registros financeiros, agendas internas, permissões e demais dados comerciais sensíveis deverão permanecer preferencialmente em cache temporário de memória.

Nunca armazenar senhas, tokens administrativos ou chaves privadas de maneira insegura.

O banco de dados continuará sendo a fonte oficial das informações.

## 11. Atualização e segurança do cache

Definir políticas de cache específicas por tipo de informação.

Dados pouco alterados poderão utilizar cache de maior duração.

Dados operacionais deverão utilizar cache curto e invalidação após alterações relevantes.

Pagamentos, estoque, comissões, disponibilidade de horários, permissões e limites comerciais deverão continuar sendo validados pelo servidor.

Separar o cache por:

- Usuário.
- Organização.
- Unidade.
- Permissões.
- Tipo de informação.

Limpar dados privados em caso de logout, troca de conta, perda de autorização ou suspensão de acesso.

Impedir que uma barbearia visualize informações armazenadas de outra.

Não utilizar cache desatualizado para confirmar operações sensíveis.

Utilizar funcionalidades em tempo real somente quando houver benefício concreto.

Evitar consultas periódicas e assinaturas desnecessárias.

Garantir que o uso do cache realmente reduza requisições, sem introduzir inconsistências.

## 12. Desempenho e usabilidade geral

O sistema deverá funcionar bem em computadores simples, celulares intermediários e conexões lentas.

Implementar:

- Lazy loading.
- Divisão de código.
- Otimização de imagens.
- Carregamento progressivo.
- Componentes reutilizáveis.
- Consultas eficientes.
- Estados de carregamento.
- Tratamento de erros.

Evitar:

- Bibliotecas pesadas desnecessárias.
- Recarregamento completo de páginas.
- Formulários excessivamente complicados.
- Textos técnicos para usuários comuns.
- Botões sem funcionamento.
- Seletores redundantes.
- Informações duplicadas.
- Espaços exagerados na interface.

Preservar a identidade visual grafite e azul, os temas claro e escuro e a referência do FixFlowOS.

# PARTE 2 — IMPLEMENTAÇÃO DAS ETAPAS RESTANTES

Após incorporar os ajustes acima, continue imediatamente o desenvolvimento.

Antes de avançar, consulte o PROGRESS.md e confirme quais funcionalidades das etapas anteriores realmente foram implementadas.

Caso existam funcionalidades obrigatórias incompletas nas etapas 01, 02, 03 ou 04, finalize-as durante esta execução.

Não considere uma funcionalidade concluída apenas porque existe uma página correspondente.

## ETAPA 05 — Gestão financeira completa

Consulte o arquivo 08_ETAPA_05.txt e implemente integralmente seus requisitos.

Desenvolva:

### Pagamentos

- PIX.
- Dinheiro.
- Cartão de crédito.
- Cartão de débito.
- Transferência.
- Pagamentos mistos.
- Pagamentos parciais.
- Pagamentos pendentes.
- Contas a receber.
- Recebimentos posteriores.
- Estornos e correções auditáveis.

### PDV

- Venda de serviços.
- Venda de produtos.
- Carrinho.
- Busca de produtos.
- Descontos autorizados.
- Seleção opcional de cliente.
- Histórico de vendas.
- Comprovantes.

### Caixa

- Abertura.
- Fechamento.
- Saldo inicial.
- Sangria.
- Suprimento.
- Entradas.
- Saídas.
- Conferência.
- Histórico.
- Separação entre dinheiro físico e pagamentos eletrônicos.

### Estoque

- Cadastro de produtos.
- Categorias.
- Fornecedores.
- Entradas e saídas.
- Custo e preço de venda.
- Estoque mínimo.
- Alertas.
- Consumo interno.
- Quantidades fracionárias.
- Transferências entre unidades.
- Movimentações auditáveis.

### Financeiro

- Receitas.
- Despesas.
- Contas a pagar.
- Contas a receber.
- Despesas recorrentes.
- Fluxo de caixa.
- Indicadores financeiros.
- Gráficos.
- Filtros.
- Comparações.
- Visão consolidada de todas as unidades.
- Visão individual de cada unidade.

### Comissões

- Comissão percentual.
- Comissão fixa.
- Comissão por serviço.
- Comissão por produto.
- Regras individuais.
- Histórico.
- Valores pendentes.
- Valores repassados.
- Registro de repasses.
- Ajustes após estornos.

A comissão deverá ser reconhecida somente quando o atendimento estiver concluído e o pagamento correspondente tiver sido registrado.

Pagamentos parciais deverão gerar comissões conforme a regra definida sobre o valor efetivamente recebido.

Garantir integração entre pagamentos, atendimentos, caixa, estoque, PDV, financeiro e comissões.

Não permitir duplicação de receitas.

## ETAPA 06 — Relacionamento com clientes

Consulte o arquivo 09_ETAPA_06.txt e implemente integralmente seus requisitos.

### Fidelidade

- Programas configuráveis.
- Quantidade de visitas.
- Recompensas.
- Descontos.
- Serviços gratuitos.
- Confirmação de visitas.
- Ajustes manuais.
- Resgate de benefícios.
- Histórico.

Ao concluir um atendimento elegível, gerar uma visita pendente de confirmação.

Registrar as confirmações e ajustes no diário da barbearia.

### Clube de assinaturas

O proprietário deverá poder ativar ou desativar esse módulo.

Permitir criar planos personalizados com:

- Nome.
- Valor.
- Forma de pagamento.
- Periodicidade.
- Quantidade de cortes.
- Quantidade de serviços.
- Serviços incluídos.
- Dias permitidos.
- Horários permitidos.
- Regras de utilização.
- Vencimentos.
- Renovações.
- Cancelamentos.

Permitir planos semanais, quinzenais, mensais, ilimitados e pacotes personalizados.

Controlar:

- Assinantes.
- Pagamentos.
- Mensalidades atrasadas.
- Serviços utilizados.
- Serviços restantes.
- Histórico.
- Renovações.
- Comissões conforme regras configuradas.

Não duplicar receitas quando um atendimento estiver coberto por uma assinatura já paga.

### Recuperação de clientes

- Identificar clientes inativos.
- Filtros de 15, 30, 60 e 90 dias.
- Período personalizado.
- Histórico de atendimento.
- Última visita.
- Botão de contato pelo WhatsApp.
- Registro manual de contato.

Não implementar mensagens automáticas nesta versão.

Respeitar preferências de contato e privacidade.

### Avaliações

- Avaliação vinculada a atendimento real.
- Nota de 1 a 5.
- Comentários.
- Histórico.
- Indicadores.
- Moderação autorizada.
- Exibição de avaliações reais na página pública.

Não permitir avaliações duplicadas ou fictícias.

## ETAPA 07 — Funcionalidades complementares

Consulte o arquivo 10_ETAPA_07.txt e implemente integralmente seus requisitos.

Desenvolver:

- Relatórios completos.
- Exportação em PDF.
- Exportação em Excel.
- Metas por profissional.
- Metas por unidade.
- Ranking de profissionais.
- Ranking de serviços.
- Indicadores de desempenho.
- Diário da barbearia.
- Auditoria de operações.
- Central de notificações.
- Avisos sonoros configuráveis.
- Notificações push quando suportadas.
- Preferências individuais.
- Assistente de configuração inicial.
- Ocultação de módulos não utilizados.
- Configurações da barbearia.
- Exportação autorizada de dados.
- Comprovantes de pagamentos e vendas.
- Suporte pelo WhatsApp.

### PWA

Implementar e finalizar a instalação do BarberOS como aplicativo web.

Incluir:

- Manifest.
- Ícones.
- Service worker.
- Botão de instalação quando suportado.
- Orientações de instalação no Android e iOS.
- Interface mobile apropriada.
- Estados de indisponibilidade de conexão.
- Cache seguro de arquivos estáticos.

Não exigir publicação na Play Store.

Não exigir instalação para clientes que utilizam o site público de agendamento.

Não confirmar operações financeiras ou reservas sem comunicação bem-sucedida com o servidor.

### WhatsApp

Preservar a preparação arquitetural para uma futura automação de atendimentos e agendamentos pelo WhatsApp.

A automação deverá utilizar futuramente os mesmos serviços de agenda do painel e do site público.

Não implementar chatbot, inteligência artificial de atendimento ou mensagens automáticas nesta versão.

Não disponibilizar módulos vazios de automação no painel das barbearias.

## ETAPA 08 — Revisão, segurança e homologação

Consulte o arquivo 11_ETAPA_08.txt e o arquivo 12_REVISAO.txt.

Após concluir todas as funcionalidades, realize uma revisão geral do projeto.

Verifique:

- Cumprimento integral dos requisitos.
- Autenticação.
- Persistência de sessão.
- Permissões.
- Isolamento entre organizações.
- Isolamento entre unidades.
- Limites dos planos.
- Segurança das APIs.
- Políticas RLS.
- Migrations SQL.
- Integridade do banco.
- Agendamentos simultâneos.
- Conflitos de horários.
- Pagamentos duplicados.
- Comissões.
- Estornos.
- Estoque.
- Caixa.
- Financeiro.
- Fidelidade.
- Clube de assinaturas.
- PWA.
- Responsividade.
- Temas claro e escuro.
- Formatação brasileira.
- Cache.
- Desempenho.
- Consistência visual.

Revise também o Super Admin, garantindo que:

- Os planos possam ser mensais, trimestrais e anuais.
- Todos os planos tenham acesso às mesmas funcionalidades.
- Os limites comerciais sejam definidos pela quantidade de unidades e funcionários.
- O administrador receba alertas de cobranças.
- Não exista suspensão automática por atraso.
- As suspensões sejam realizadas manualmente.
- O editor de páginas públicas seja simples e funcional.
- O financeiro da plataforma permaneça separado do financeiro das barbearias.

Execute todos os testes automatizados possíveis.

Execute, quando disponíveis:

- Instalação de dependências.
- Testes unitários.
- Testes de integração.
- Testes de segurança.
- TypeScript.
- ESLint.
- Build de produção.
- Testes de interface.

Corrija os problemas identificados antes da entrega.

Não invente resultados de testes.

Caso o ambiente impeça alguma validação, registre exatamente qual comando não pôde ser executado, o motivo e como devo validá-lo posteriormente.

Não confunda testes simulados com homologação real do Supabase.

# PARTE 3 — FORMA DE EXECUÇÃO

Quero acelerar o desenvolvimento.

Não quero receber uma entrega separada após cada etapa.

Execute a sequência:

1. Correções gerais solicitadas.
2. Finalização de eventuais pendências das etapas anteriores.
3. Etapa 05.
4. Etapa 06.
5. Etapa 07.
6. Etapa 08.
7. Entrega completa.

Faça as revisões técnicas internamente entre as etapas.

Não solicite minha intervenção para decisões técnicas menores.

Não repita planejamentos que já foram aprovados.

Não interrompa o desenvolvimento para pedir autorização entre as etapas.

Caso uma limitação do ambiente impeça algum teste externo, continue implementando os módulos independentes e documente a pendência.

Não comprometa a segurança ou a integridade do sistema apenas para avançar rapidamente.

Caso não consiga concluir tudo nesta execução, preserve um projeto consistente, atualize o PROGRESS.md e informe exatamente onde o desenvolvimento foi interrompido. Não apresente funcionalidades incompletas como concluídas.

# PARTE 4 — DOCUMENTAÇÃO E INFRAESTRUTURA

Atualize:

- REQUIREMENTS.md.
- ARCHITECTURE.md.
- DATABASE.md.
- ROADMAP.md.
- PROGRESS.md.
- README.md.

Preserve os requisitos originais e incorpore as novas solicitações deste documento.

Entregue:

- Código-fonte completo.
- Frontend.
- Backend.
- Migrations SQL.
- Políticas RLS.
- Configurações do Supabase.
- Configurações da Vercel.
- Testes.
- Documentação.
- .env.example.
- package.json.
- Lockfile real, caso a instalação seja possível.
- Arquivos necessários da PWA.

Não inclua:

- node_modules.
- Arquivos .env reais.
- Chaves privadas.
- Credenciais administrativas.
- Dados pessoais reais.
- Dependências ou arquivos desnecessários.

Não utilize o banco de dados do FixFlowOS.

Preserve as migrations anteriores já aplicadas. Crie novas migrations para alterações de banco, evitando exigir que eu apague ou recrie todo o projeto Supabase.

Crie no README um guia explicando como atualizar uma instalação anterior sem perder os dados.

Caso não consiga configurar diretamente o Supabase ou a Vercel, deixe tudo preparado e documentado para configuração manual.

# PARTE 5 — ENTREGA FINAL

Ao finalizar, entregue um único arquivo:

BarberOS_V1.0.zip

O ZIP deverá conter o projeto completo, desde a fundação até todas as funcionalidades restantes.

Apresente um relatório objetivo contendo:

- Funcionalidades implementadas.
- Correções realizadas.
- Migrations adicionadas.
- Testes realmente executados.
- Resultados dos testes.
- Problemas encontrados.
- Pendências reais.
- Instruções para atualizar a instalação atual.
- Instruções para executar localmente.
- Instruções para configurar o Supabase.
- Instruções para publicar na Vercel.
- Checklist único de homologação prática.

Caso ainda existam pendências, identifique a entrega como candidata à V1.0, sem afirmar que está pronta para produção.

Não quero apenas um planejamento, protótipo ou relatório.

Quero a implementação efetiva do sistema e a entrega dos arquivos.

A única grande funcionalidade que deverá permanecer planejada para uma atualização futura é a automação do WhatsApp, conforme os requisitos originais.

O BarberOS deverá ser completo internamente, mas extremamente simples, rápido e intuitivo para o usuário final.

Comece a implementação imediatamente.

---

# Adendo obrigatório — solicitação original RC2 (25/11/2026)

# BARBEROS — FINALIZAÇÃO DA V1.0 RC2, CORREÇÕES E REFORMULAÇÃO VISUAL

Quero continuar o desenvolvimento a partir da última versão entregue, BarberOS V1.0 RC1.

Não reinicie o projeto do zero.

Já realizei a instalação local, configurei o Supabase, executei as 13 migrations e consegui acessar o Super Admin.

Entretanto, identifiquei problemas durante os testes e não estou satisfeito com alguns aspectos da interface.

Quero que nesta próxima entrega você corrija esses problemas, implemente as melhorias solicitadas e conclua todas as funcionalidades restantes previstas nos requisitos originais.

Não quero continuar recebendo pequenas versões intermediárias. Quero receber uma versão consolidada, próxima da versão comercial, para realizar uma homologação prática completa.

Consulte obrigatoriamente:

- REQUIREMENTS.md.
- ARCHITECTURE.md.
- DATABASE.md.
- ROADMAP.md.
- PROGRESS.md.
- README.md.
- docs/REVISAO_V1.0.md.
- Código-fonte atual.
- Requisitos e referências visuais originais.
- FixFlowOS V7.5 como referência visual e organizacional.
- Imagem original da página pública de agendamento.

# PARTE 1 — CORREÇÕES DOS ERROS ENCONTRADOS

## 1. Erro na criação de barbearias, proprietários e unidades

Inicialmente, ao tentar criar uma barbearia ou proprietário, o sistema apresentava:

"Configure SUPABASE_ADMIN_KEY exclusivamente no servidor."

Realizei as verificações solicitadas.

O comando npm.cmd run verify:env retornou:

"Formato das variáveis básicas OK (não valida conectividade)."

"Variáveis adicionais presentes; valide as permissões no Supabase."

Também confirmei que:

- SUPABASE_ADMIN_KEY está presente.
- A chave utiliza o formato sb_secret_.
- O arquivo .env.local está sendo carregado.
- O servidor foi completamente reiniciado.
- O Super Admin consegue realizar login.
- Os endpoints de health estão funcionando.

Posteriormente, ao tentar criar uma unidade, o navegador retornou:

POST /api/v1/commands/admin

HTTP 422 — Unprocessable Entity.

Na interface aparece:

"A operação foi recusada. Confira os dados, limites e disponibilidade."

Analise o print anexado.

Não presuma a causa do problema. Investigue o fluxo completo.

Verifique:

- Validação dos campos.
- Campos obrigatórios e opcionais.
- Formatação do WhatsApp.
- Slug público.
- Disponibilidade do slug.
- Organização selecionada.
- Existência de assinatura válida.
- Limites de unidades.
- Limites de funcionários.
- Permissões administrativas.
- Funções RPC.
- Constraints do PostgreSQL.
- Políticas RLS.
- Carregamento das variáveis de ambiente.
- Compatibilidade com as chaves administrativas do Supabase.
- Criação administrativa de usuários.
- Tratamento de erros do banco.
- Compatibilidade entre frontend, backend e migrations.

Corrija a causa real.

Não remova validações ou desative mecanismos de segurança apenas para fazer o cadastro funcionar.

Melhore principalmente as mensagens de erro.

Em vez de apresentar mensagens genéricas, informe quando possível:

- O plano atingiu seu limite de unidades.
- O proprietário ainda não possui uma assinatura configurada.
- O endereço público escolhido já está em uso.
- O telefone informado está incorreto.
- Existe uma conta com esse e-mail.
- Determinado campo obrigatório não foi preenchido.
- A configuração administrativa está incompleta.

Informações técnicas detalhadas deverão permanecer nos logs seguros do backend.

Nunca registrar senhas, tokens ou chaves privadas nos logs.

Crie testes para reproduzir esses problemas e verificar o fluxo completo de criação de uma barbearia.

## 2. Correção do TypeScript

Durante o build local, foi encontrado o erro:

TS2741: Property 'children' is missing.

O problema estava no componente Panel, no arquivo:

src/components/ui/index.tsx

Corrigi manualmente a propriedade para:

children?: ReactNode

Depois dessa alteração, o build foi concluído com sucesso.

Preserve essa correção na próxima versão.

Não volte a tornar children obrigatório sem revisar todos os usos do componente.

## 3. Correção da migration 008

Durante a instalação do banco de dados, a migration:

20261124000800_finance_core.sql

Apresentou um erro de sintaxe próximo ao alias day.

O código continha expressões semelhantes a:

(received_at at time zone tz)::date day

A migration foi corrigida separadamente para permitir sua execução.

Revise o arquivo original e preserve essa correção no pacote final.

Verifique também outras funções SQL que possam possuir problemas semelhantes.

Não entregue novamente a versão original com erro de sintaxe.

# PARTE 2 — REFORMULAÇÃO COMPLETA DO SUPER ADMIN

## 4. Unificar proprietários, barbearias e unidades

Atualmente, existem páginas separadas para gerenciar proprietários, organizações, barbearias e unidades.

Isso está confuso e torna o cadastro de novos clientes desnecessariamente complicado.

Quero reunir essas funcionalidades em uma única área chamada:

Barbearias

Essa deverá ser a principal central de gerenciamento dos meus clientes.

Não quero precisar:

1. Criar um proprietário em uma página.
2. Criar uma organização em outra página.
3. Criar uma unidade em outra página.
4. Voltar para outra área para configurar a assinatura.

Quero conseguir fazer tudo dentro de um único fluxo organizado.

Preserve os relacionamentos internos do banco de dados.

A simplificação deverá acontecer na experiência do usuário, sem comprometer a arquitetura multiempresa.

### Listagem principal

Exibir:

- Nome comercial da barbearia.
- Logotipo, quando disponível.
- Nome do proprietário.
- Telefone.
- Plano contratado.
- Quantidade de unidades.
- Quantidade de funcionários.
- Próximo vencimento.
- Situação da assinatura.
- Status do estabelecimento.

Disponibilizar:

- Busca.
- Filtros.
- Ordenação.
- Paginação.
- Visualização em cards ou tabela, quando apropriado.
- Botão de nova barbearia.
- Ações rápidas de gerenciamento.

### Gerenciamento individual

Ao selecionar uma barbearia, abrir uma página completa com abas organizadas.

Abas sugeridas:

**Visão geral**

Resumo de informações comerciais e administrativas.

**Proprietário**

Nome, telefone, e-mail, edição cadastral e recuperação administrativa de acesso.

**Unidades**

Gerenciamento das unidades, endereços, identificação da unidade principal e limites.

**Equipe**

Funcionários vinculados e utilização dos limites contratados.

**Assinatura**

Plano, periodicidade, valor contratado, vencimento, período de teste, renovação e status.

**Pagamentos**

Mensalidades, recebimentos, descontos, atrasos e histórico.

**Site público**

Configuração das informações públicas, imagens e prévia do site.

**Histórico**

Atividades administrativas, alterações, pagamentos, suspensões e reativações.

Não expor dados privados dos clientes da barbearia sem autorização e necessidade administrativa.

## 5. Novo fluxo de cadastro de barbearia

Criar um botão principal chamado:

Nova barbearia

Ao clicar, abrir um formulário moderno e organizado.

Sugestão de etapas:

### Etapa 1 — Proprietário

- Nome.
- E-mail.
- Telefone.
- Senha inicial.
- Mostrar ou ocultar senha.
- CPF opcional, quando necessário.

Permitir selecionar um proprietário existente em vez de criar uma conta duplicada.

### Etapa 2 — Barbearia

- Nome comercial.
- Endereço.
- Cidade.
- Estado.
- CEP.
- WhatsApp.
- Horário de funcionamento.
- Informações opcionais.

Utilizar America/Sao_Paulo como fuso horário inicial.

Não obrigar o usuário a entender ou digitar identificadores técnicos de fuso horário.

Caso seja necessário alterar o fuso, oferecer opções compreensíveis em português.

### Etapa 3 — Plano

- Plano contratado.
- Periodicidade mensal, trimestral ou anual.
- Valor.
- Limite de unidades.
- Limite de funcionários.
- Período de teste.
- Data de início.
- Vencimento.

### Etapa 4 — Site público

- Nome público.
- Slug.
- Logo.
- Imagens.
- Endereço.
- WhatsApp.
- Informações adicionais.

Permitir configurar informações opcionais posteriormente.

Sugerir automaticamente um slug com base no nome da barbearia, permitindo alterações e verificando disponibilidade.

### Etapa 5 — Revisão

Apresentar um resumo de todas as informações antes de confirmar.

Ao finalizar:

- Criar a conta Auth do proprietário.
- Criar seu perfil.
- Criar a organização.
- Vincular o proprietário.
- Criar a primeira unidade.
- Definir a unidade principal.
- Registrar a assinatura.
- Preparar a página pública.
- Registrar o histórico administrativo.

O cadastro deverá possuir mecanismos de idempotência e tratamento adequado de falhas.

Se alguma parte falhar, não deixar usuários órfãos, organizações incompletas ou cadastros duplicados.

A criação da primeira unidade deverá considerar o plano escolhido durante o fluxo.

Não exigir configurações manuais em outras páginas para concluir o cadastro.

## 6. Salvamento automático dos formulários

Quero que, ao preencher um cadastro de barbearia, minhas informações permaneçam salvas caso:

- Eu atualize a página.
- Feche a aba.
- Feche o navegador.
- Navegue acidentalmente para outra página.
- O computador reinicie.
- Ocorra um erro durante o envio.

Implemente um sistema de rascunhos automáticos.

Salvar os campos permitidos no dispositivo, sem gerar consultas ao Supabase a cada alteração.

Preferencialmente, utilize IndexedDB ou outra solução apropriada para armazenar rascunhos estruturados.

Preservar:

- Nome do proprietário.
- E-mail.
- Telefone.
- Nome da barbearia.
- Endereço.
- Plano selecionado.
- Informações comerciais.
- Campos opcionais preenchidos.
- Etapa atual do cadastro.

Dados pessoais deverão ser limitados ao necessário, com expiração e proteção contra acesso por outras contas.

Não armazenar senhas, confirmações de senha, tokens ou chaves privadas no rascunho.

Ao recuperar um rascunho, solicitar novamente a senha, caso necessário.

Adicionar:

- Indicador discreto de salvamento automático.
- Horário do último salvamento.
- Botão para continuar rascunho anterior.
- Botão para descartar rascunho.
- Recuperação automática das etapas preenchidas.

Excluir o rascunho após a conclusão bem-sucedida do cadastro.

Separar os rascunhos por usuário autenticado.

Limpar informações privadas ao sair da conta ou trocar de usuário.

Reaproveitar essa funcionalidade nos demais formulários longos do sistema, quando apropriado.

## 7. Reformulação visual

Não estou satisfeito com a aparência atual do Super Admin.

A interface está muito simples, parece improvisada e não possui a mesma qualidade visual do FixFlowOS.

Quero que você revise profundamente a aparência do painel.

Preserve:

- Grafite e azul.
- Tema claro e escuro.
- Menu lateral.
- Modo compacto.
- Modo de foco.
- Responsividade.
- Identidade visual do BarberOS.

Melhore:

- Tipografia.
- Hierarquia visual.
- Espaçamentos.
- Cards.
- Tabelas.
- Formulários.
- Modais.
- Navegação.
- Ícones.
- Botões.
- Filtros.
- Gráficos.
- Estados vazios.
- Estados de carregamento.

Não quero páginas formadas apenas por formulários posicionados um abaixo do outro.

Quero interfaces com organização profissional, informações bem distribuídas, seções claramente identificadas e ações intuitivas.

Utilize o FixFlowOS como referência de qualidade, sem simplesmente copiar sua interface.

Não utilize dados fictícios para deixar o dashboard aparentemente bonito.

# PARTE 3 — NOVO DASHBOARD DO SUPER ADMIN

## 8. Indicadores da página inicial

Reformular completamente a página inicial do Super Admin.

Quero poder visualizar informações importantes sobre meu negócio.

Indicadores:

- Total de proprietários.
- Total de barbearias.
- Total de unidades.
- Total de funcionários.
- Barbearias ativas.
- Barbearias suspensas.
- Novos assinantes.
- Assinaturas em teste.
- Assinaturas vencidas.
- Assinaturas canceladas.
- Próximos vencimentos.
- Receita efetivamente recebida.
- Receita recorrente mensal.
- Receita recorrente anual.
- Valores pendentes.
- Despesas da plataforma.
- Resultado financeiro.
- Crescimento comercial.
- Inadimplência.

Não misturar o financeiro do BarberOS com o financeiro interno das barbearias.

Não confundir receitas projetadas com valores recebidos.

## 9. Gráficos profissionais

Adicionar gráficos bonitos, modernos e interativos.

Quero gráficos de:

- Evolução das receitas.
- Comparação entre receitas e despesas.
- Evolução do resultado financeiro.
- Crescimento da quantidade de barbearias.
- Novas assinaturas por período.
- Distribuição dos planos contratados.
- Distribuição das assinaturas por status.
- Evolução da receita recorrente.
- Inadimplência.
- Cancelamentos.
- Crescimento mensal.

Utilize gráficos de linha, área, barras e rosca conforme a finalidade de cada indicador.

Adicionar:

- Tooltips.
- Legendas.
- Comparações entre períodos.
- Valores formatados em reais.
- Animações discretas.
- Layout responsivo.
- Compatibilidade com tema claro e escuro.

Todos os gráficos deverão utilizar informações reais.

Caso ainda não existam registros suficientes, apresentar estados vazios adequados.

## 10. Dashboard personalizável

Adicionar um botão:

Personalizar painel

Quero escolher quais informações serão exibidas na minha página inicial.

Permitir:

- Mostrar e ocultar cards.
- Mostrar e ocultar gráficos.
- Reordenar componentes.
- Escolher indicadores favoritos.
- Alterar o tamanho dos componentes quando apropriado.
- Restaurar o layout padrão.

Preferencialmente, permitir reorganização por arrastar e soltar, desde que isso não prejudique a experiência mobile.

Salvar as configurações automaticamente.

Minha personalização deverá permanecer após fechar ou atualizar a página.

Separar preferências por usuário.

Não consultar desnecessariamente informações de componentes que estiverem ocultos.

## 11. Filtros e alertas

Adicionar filtros:

- Hoje.
- Ontem.
- Últimos 7 dias.
- Últimos 30 dias.
- Este mês.
- Mês anterior.
- Este trimestre.
- Este ano.
- Período personalizado.

Adicionar áreas para:

- Cobranças próximas.
- Mensalidades atrasadas.
- Períodos de teste próximos do encerramento.
- Atividades administrativas recentes.

Disponibilizar botões para abrir o WhatsApp do proprietário com mensagens de cobrança previamente preenchidas.

Não realizar envio automático.

Não suspender nenhuma barbearia automaticamente por atraso.

# PARTE 4 — FINALIZAÇÃO DAS ETAPAS ANTERIORES

Antes de desenvolver novos recursos, consulte os documentos de progresso e identifique tudo que ainda está incompleto.

Não considere uma funcionalidade concluída apenas porque existe uma tabela SQL ou uma página correspondente.

Cada funcionalidade deverá estar integrada à interface, ao backend, às permissões e ao banco.

## 12. Administração e Super Admin

Finalize integralmente os requisitos administrativos.

Incluindo:

- Cadastro unificado.
- Gerenciamento de proprietários.
- Gerenciamento de unidades.
- Planos mensais, trimestrais e anuais.
- Limites comerciais.
- Assinaturas.
- Renovações.
- Períodos de teste.
- Cobranças.
- Financeiro da plataforma.
- Suspensões manuais.
- Reativações.
- Editor dos sites públicos.
- Upload de imagens e logotipos.
- Configurações.
- Histórico administrativo.
- Recuperação segura de acesso.
- Proteções adicionais para o Super Admin.
- MFA, conforme os requisitos e a compatibilidade do ambiente.

Todos os planos deverão possuir as mesmas funcionalidades.

Os limites comerciais deverão considerar apenas a quantidade de unidades e funcionários.

## 13. Agenda completa

Finalize a agenda profissional, que é uma das funcionalidades mais importantes do BarberOS.

Implementar:

- Visualização diária.
- Visualização semanal.
- Visualização mensal.
- Grade gráfica de horários.
- Colunas individuais por profissional.
- Agenda pessoal.
- Agenda geral.
- Lista de agendamentos.
- Kanban de atendimentos.
- Filtros.
- Bloqueios de horário.
- Intervalos.
- Folgas.
- Férias.
- Disponibilidade individual.

Os agendamentos deverão ocupar visualmente o período correspondente à duração dos serviços.

Cada profissional deverá possuir sua própria disponibilidade.

Um horário ocupado para determinado barbeiro não significa que os demais estejam indisponíveis.

A interface deverá ser bonita, rápida e fácil de utilizar no celular e computador.

Preserve a prevenção de conflitos diretamente no PostgreSQL.

## 14. Atendimentos e clientes

Finalize:

- Atendimento rápido sem cadastro obrigatório.
- Atendimento com agendamento.
- Fila de espera.
- Registro de chegada.
- Controle de atrasos.
- Cancelamentos.
- Faltas.
- Início e conclusão de atendimento.
- Adição de serviços e produtos.
- Descontos autorizados.
- Histórico completo.

Na área de clientes, separar:

- Clientes cadastrados.
- Clientes originados pelo site.
- Clientes inativos.

Permitir efetivar um cliente vindo do site ou vinculá-lo a um cadastro existente.

Exibir:

- Quantidade de visitas.
- Atendimentos concluídos.
- Cancelamentos.
- Faltas.
- Última visita.
- Serviços realizados.
- Profissional de preferência.
- Total gasto.
- Pagamentos pendentes.
- Fidelidade.
- Assinatura de clube.
- Histórico.

Evitar duplicações de clientes.

## 15. Página pública de agendamento

Finalize a página pública utilizando a imagem originalmente enviada como referência principal.

Quero uma página compacta e bonita, focada no agendamento, e não uma landing page extensa.

Incluir:

- Logo da barbearia.
- Nome.
- Endereço.
- WhatsApp.
- Horários de funcionamento.
- Avaliações reais.
- Cards de serviços.
- Preços.
- Duração.
- Escolha do profissional.
- Escolha da data.
- Horários disponíveis.
- Horários ocupados.
- Resumo da reserva.
- Confirmação.

Não exigir criação de conta.

Solicitar nome, sobrenome e telefone.

Apresentar discretamente:

"Recomendamos chegar com pelo menos 5 minutos de antecedência."

Permitir cancelamento e reagendamento através de link individual seguro.

Após a confirmação, disponibilizar botão para o cliente avisar a barbearia pelo WhatsApp.

O agendamento deverá ficar salvo mesmo que o cliente não envie essa mensagem.

Não implementar automação do WhatsApp nesta versão.

# PARTE 5 — FINALIZAÇÃO DO FINANCEIRO

## 16. Gestão financeira

O relatório da versão anterior informa que o financeiro ainda está incompleto.

Finalize:

- Receitas.
- Despesas.
- Contas a pagar.
- Contas a receber.
- Pagamentos parciais.
- Pagamentos mistos.
- Pagamentos posteriores.
- Estornos.
- Despesas recorrentes.
- Fluxo de caixa.
- Resultado financeiro.
- Histórico.
- Financeiro individual por unidade.
- Financeiro consolidado de todas as unidades.

Adicionar os gráficos solicitados anteriormente:

- Faturamento por período.
- Receitas versus despesas.
- Resultado financeiro.
- Formas de pagamento.
- Faturamento por profissional.
- Faturamento por serviço.
- Faturamento por unidade.
- Despesas por categoria.
- Evolução das comissões.
- Contas a receber.

Todos os dados deverão ser reais e respeitar as permissões.

## 17. PDV

Finalize o PDV.

O carrinho deverá aceitar simultaneamente:

- Serviços.
- Produtos.
- Combos.
- Descontos autorizados.

Permitir cliente opcional, pagamentos mistos, pagamentos parciais, recebimentos posteriores e comprovantes.

Garantir integração com:

- Estoque.
- Atendimento.
- Caixa.
- Financeiro.
- Comissões.

Não duplicar receitas ou pagamentos.

## 18. Caixa e estoque

Concluir todos os recursos de caixa:

- Abertura.
- Fechamento.
- Saldo inicial.
- Sangria.
- Suprimento.
- Entradas.
- Saídas.
- Conferência.
- Histórico.
- Estornos.

Separar dinheiro físico de PIX e cartões.

Concluir estoque:

- Produtos.
- Categorias.
- Fornecedores.
- Custos.
- Preços.
- Estoque mínimo.
- Alertas.
- Entradas.
- Saídas.
- Consumo interno.
- Quantidades fracionárias.
- Transferências entre unidades.
- Histórico de movimentações.

## 19. Comissões

Finalize as regras de comissão:

- Percentual.
- Valor fixo.
- Por profissional.
- Por serviço.
- Por produto.
- Sobre atendimentos cobertos por assinaturas.

A comissão deverá ser reconhecida somente quando o atendimento estiver concluído e o pagamento correspondente tiver sido registrado.

Controlar:

- Comissão gerada.
- Comissão pendente de repasse.
- Comissão já paga.
- Histórico.
- Repasses.
- Ajustes.
- Estornos.

Preservar as regras utilizadas no momento do atendimento.

Não alterar retroativamente comissões históricas ao editar configurações.

# PARTE 6 — RELACIONAMENTO

## 20. Fidelidade

Finalize o sistema de fidelidade.

Permitir configurar:

- Quantidade de visitas.
- Descontos.
- Serviço gratuito.
- Recompensas personalizadas.
- Validade.
- Serviços elegíveis.
- Regras de resgate.

Ao concluir um atendimento elegível, gerar uma visita pendente de confirmação.

Permitir ajustes manuais auditáveis.

Implementar efetivamente o resgate da recompensa no atendimento ou pagamento.

Impedir utilização duplicada do mesmo benefício.

## 21. Clube de assinaturas

Finalize o módulo de assinaturas dos clientes.

Permitir que o proprietário escolha:

- Nome do plano.
- Valor.
- Periodicidade.
- Forma de pagamento.
- Serviços incluídos.
- Quantidade de utilizações.
- Dias permitidos.
- Horários permitidos.
- Validade.
- Regras de renovação.
- Cancelamento.

Permitir planos ilimitados, limitados e pacotes personalizados.

Finalizar:

- Controle de vencimentos.
- Histórico.
- Cobertura parcial dos atendimentos.
- Serviços restantes.
- Renovações.
- Pagamentos.
- Regras específicas de comissão.

Não duplicar receitas de serviços cobertos por mensalidades já pagas.

Permitir desativar completamente esse módulo quando a barbearia não utilizar.

## 22. Recuperação e avaliações

Finalize os recursos de recuperação de clientes inativos.

Filtros de:

- 15 dias.
- 30 dias.
- 60 dias.
- 90 dias.
- Período personalizado.

Permitir contato manual pelo WhatsApp, respeitando as preferências de contato.

Finalize as avaliações:

- Vinculadas a atendimentos reais.
- Nota de 1 a 5.
- Comentários.
- Moderação.
- Histórico.
- Indicadores.
- Exibição pública autorizada.

Não criar avaliações fictícias.

# PARTE 7 — FUNCIONALIDADES COMPLEMENTARES

## 23. Notificações

A versão anterior ainda não possui uma central de notificações completa.

Implementar:

- Novos agendamentos.
- Cancelamentos.
- Reagendamentos.
- Próximos atendimentos.
- Atrasos.
- Estoque baixo.
- Fidelidade pendente.
- Assinaturas próximas do vencimento.
- Cobranças do SaaS.
- Avisos administrativos.

Permitir configurar quais notificações serão recebidas.

Adicionar avisos sonoros opcionais.

Implementar notificações push quando houver suporte técnico e permissão do usuário.

Não simular notificações em segundo plano que não funcionem realmente.

## 24. Relatórios, ranking e metas

Finalize:

- Relatórios operacionais.
- Relatórios financeiros.
- Relatórios de clientes.
- Relatórios de atendimentos.
- Relatórios de estoque.
- Relatórios de comissões.
- Relatórios de fidelidade.
- Relatórios de assinaturas.
- Ranking de profissionais.
- Ranking de serviços.
- Metas individuais.
- Metas por unidade.
- Diário da barbearia.
- Auditoria.

Implementar exportação real:

- PDF.
- Excel XLSX.

Não considerar exportação CSV como substituição definitiva da exportação XLSX solicitada.

## 25. Comprovantes

Implementar comprovantes de pagamentos, atendimentos e vendas.

Permitir:

- Visualizar.
- Imprimir.
- Baixar em PDF.
- Compartilhar manualmente quando suportado.

Não tratar comprovantes comuns como documentos fiscais oficiais.

## 26. Configurações e assistente inicial

Implementar o assistente de configuração inicial ainda pendente.

Deverá ajudar a barbearia a configurar:

- Horários.
- Serviços.
- Profissionais.
- Formas de pagamento.
- Comissões.
- Preferências.

Não obrigar a configurar módulos opcionais.

Permitir continuar posteriormente.

Finalizar a ocultação de módulos não utilizados.

Manter as configurações individuais dos usuários.

Preservar o suporte diretamente pelo WhatsApp, sem criar sistema de tickets.

## 27. PWA

Finalizar e revisar:

- Manifest.
- Ícones.
- Service worker.
- Instalação Android.
- Orientações para iOS.
- Responsividade.
- Estado offline.
- Cache seguro de arquivos estáticos.
- Atualização de versões.

Não confirmar pagamentos ou agendamentos sem comunicação bem-sucedida com o servidor.

Não armazenar respostas privadas da API indiscriminadamente no service worker.

# PARTE 8 — PADRONIZAÇÃO E USABILIDADE

## 28. Localização brasileira integral

Revise todas as páginas e formulários.

Garantir:

- Português brasileiro.
- Datas DD/MM/AAAA.
- Horários de 24 horas.
- Valores em reais.
- Máscaras de CPF.
- Máscaras de CNPJ.
- Máscaras de telefone.
- Máscaras de CEP.
- Formatação monetária.
- Formatação percentual.
- Mensagens de erro compreensíveis.

O usuário deverá digitar 50 para cadastrar um valor de R$ 50,00.

Nunca exigir digitação de valores em centavos.

Internamente, preserve a precisão financeira utilizando centavos inteiros ou representação decimal exata.

## 29. Senhas e permissões

Preserve as solicitações anteriores:

- Mínimo de oito caracteres para proprietários e funcionários.
- Sem exigências obrigatórias de composição.
- Mostrar e ocultar senha.
- Troca inicial opcional.
- Persistência segura da sessão.
- Renovação automática.
- Proteção adicional do Super Admin.
- Bloqueio de senhas comprometidas quando disponível.
- Proteção contra tentativas excessivas.

A interface de permissões deverá continuar organizada por categorias em português.

Não mostrar identificadores técnicos internos.

O cadastro de funcionários deverá carregar automaticamente as permissões recomendadas de cada cargo.

A personalização avançada deverá ser opcional.

## 30. Unidades

Preserve:

- Criação de novas unidades pelo proprietário.
- Limites comerciais.
- Primeira unidade definida automaticamente como principal.
- Abertura automática da unidade principal.
- Seletor de unidades quando necessário.
- Visão consolidada opcional.
- Contagem única de funcionários compartilhados.
- Proprietário fora do limite de funcionários.

# PARTE 9 — CACHE, DESEMPENHO E ECONOMIA

## 31. Otimização das consultas

Quero que o sistema utilize o mínimo necessário de recursos do Supabase.

A versão anterior possui um cache básico em memória.

Aprimore essa implementação.

Utilizar:

- Reaproveitamento de consultas.
- Deduplicação.
- Cache por escopo.
- Invalidação seletiva.
- Debounce.
- Paginação.
- Índices.
- Agregações no servidor.
- Carregamento sob demanda.
- Pesquisas locais quando os dados autorizados já estiverem disponíveis.
- Prevenção de consultas N+1.

Não realizar uma consulta independente para cada card do dashboard quando os indicadores puderem ser agrupados eficientemente.

Não consultar novamente todos os registros a cada mudança de página.

Não buscar no banco a cada caractere digitado.

Evitar polling excessivo e assinaturas em tempo real sem necessidade.

## 32. Armazenamento no dispositivo

Implementar cache persistente controlado para:

- Preferências visuais.
- Personalização do dashboard.
- Rascunhos autorizados.
- Informações públicas.
- Imagens públicas.
- Catálogos públicos.
- Arquivos estáticos.
- Configurações não sensíveis.

Utilize IndexedDB quando apropriado.

Dados privados de clientes, informações financeiras, agendas internas e permissões deverão permanecer preferencialmente em cache temporário de memória.

Não armazenar segredos ou credenciais no cache.

Separar os dados por usuário, organização e unidade.

Limpar os dados privados quando houver logout, troca de conta ou perda de autorização.

O banco continuará sendo a fonte oficial das informações.

Agendamentos, pagamentos, estoque, comissões, permissões e limites comerciais deverão continuar sendo validados pelo servidor.

Não sacrificar a confiabilidade ou a privacidade para economizar consultas.

# PARTE 10 — SEGURANÇA E INTEGRIDADE

## 33. Revisão obrigatória

Revise:

- Autenticação.
- Sessões.
- Cookies.
- CSRF.
- XSS.
- RLS.
- Permissões.
- Isolamento entre organizações.
- Isolamento entre unidades.
- Cadastro administrativo.
- Limites comerciais.
- Rate limiting.
- Agendamentos simultâneos.
- Disponibilidade individual.
- Pagamentos duplicados.
- Estornos.
- Comissões.
- Estoque.
- Auditoria.
- Proteção de informações pessoais.
- Cache.
- Recuperação administrativa.
- Chaves do Supabase.

Nunca expor chaves administrativas no frontend.

Preserve as verificações de segurança existentes.

Não utilizar respostas simuladas como comprovação de funcionamento do banco real.

# PARTE 11 — BANCO DE DADOS E ATUALIZAÇÃO

## 34. Não quero zerar o Supabase novamente

Já configurei o projeto Supabase, executei as migrations até a 013 e criei meu Super Admin.

O login administrativo está funcionando.

Não quero precisar executar novamente todos os arquivos SQL.

Preserve o banco atual.

Crie novas migrations a partir da sequência existente para implementar alterações necessárias.

Entregue uma pasta separada contendo somente os novos arquivos SQL necessários para atualizar minha instalação.

Numere os arquivos na ordem correta de execução.

Inclua um arquivo TXT explicando exatamente:

- Qual migration executar primeiro.
- Quais migrations são novas.
- O que cada migration altera.
- Como verificar se a atualização funcionou.
- Como proceder caso algum arquivo apresente erro.

Preserve as migrations anteriores para instalações novas, incluindo a correção da migration 008.

Não utilize DROP SCHEMA, TRUNCATE geral ou exclusões destrutivas como procedimento normal de atualização.

Não exija a recriação do Super Admin.

Não utilize o banco do FixFlowOS.

Preserve meus dados e minhas configurações.

# PARTE 12 — TESTES E HOMOLOGAÇÃO

## 35. Testes já realizados

Na instalação local anterior, obtive:

- Dependências instaladas.
- 69 testes automatizados aprovados.
- ESLint aprovado.
- npm audit sem vulnerabilidades detectadas.
- Build aprovado após a correção do componente Panel.
- Migrations executadas após correção da migration 008.
- Variáveis de ambiente reconhecidas.
- Login do Super Admin funcionando.

Entretanto, o cadastro de barbearias e unidades apresentou erros.

Portanto, não considere a homologação completa.

## 36. Testes necessários nesta atualização

Execute todos os testes automatizados possíveis.

Priorize testes de integração para:

- Cadastro unificado de barbearia.
- Criação de proprietário.
- Criação da primeira unidade.
- Limites de unidades e funcionários.
- Vinculação de assinatura.
- Tratamento de erros HTTP 422.
- Recuperação de rascunhos.
- Persistência da personalização do dashboard.
- Agendamento público.
- Conflitos de horários.
- Pagamentos.
- Comissões.
- Estoque.
- Caixa.
- Fidelidade.
- Clube de assinaturas.
- Permissões.
- Isolamento.

Execute, quando possível:

- TypeScript.
- ESLint.
- Build.
- Testes automatizados.
- Testes de integração.
- Testes SQL.
- Testes visuais.

Não invente resultados.

Se alguma verificação estiver bloqueada pelo ambiente, documente o comando, o motivo e a pendência.

Não solicite que eu execute testes manuais após cada alteração pequena.

Quero realizar uma única homologação prática da versão consolidada.

# PARTE 13 — ORDEM DE EXECUÇÃO

Execute o trabalho nesta sequência:

1. Investigar e corrigir o erro de criação de barbearias e unidades.
2. Preservar as correções locais de TypeScript e SQL.
3. Unificar proprietários, barbearias e unidades.
4. Implementar o novo fluxo de cadastro.
5. Implementar salvamento automático de rascunhos.
6. Reformular visualmente o Super Admin.
7. Criar o dashboard personalizável com gráficos.
8. Finalizar as etapas 02, 03 e 04.
9. Finalizar integralmente a etapa 05.
10. Finalizar integralmente a etapa 06.
11. Finalizar integralmente a etapa 07.
12. Realizar a revisão geral da etapa 08.
13. Atualizar a documentação.
14. Entregar o projeto consolidado.

Não interrompa o desenvolvimento para solicitar autorização entre essas etapas.

Não repita planejamentos que já foram aprovados.

Não remova requisitos para acelerar a implementação.

Não crie funcionalidades somente visuais.

Caso alguma limitação impeça a conclusão de determinada parte, continue com as funcionalidades independentes e registre precisamente o que falta.

# PARTE 14 — ENTREGA

Entregue um único arquivo:

BarberOS_V1.0_RC2.zip

Contendo:

- Projeto completo.
- Frontend.
- Backend.
- Banco de dados.
- Migrations.
- Testes.
- Configurações.
- Documentação.
- PWA.
- README atualizado.
- .env.example.
- Lockfile válido, quando possível.

Inclua separadamente dentro do pacote uma pasta:

ATUALIZACAO_SUPABASE

Contendo somente as novas migrations numeradas e um guia TXT explicando a ordem de execução.

Não incluir:

- node_modules.
- Arquivos .env reais.
- Credenciais.
- Chaves privadas.
- Dados pessoais reais.
- Senhas administrativas.

Atualize todos os documentos de acompanhamento.

Crie uma matriz de funcionalidades com:

- Requisito.
- Estado real da implementação.
- Testes executados.
- Pendências.
- Evidências.

Quero um relatório final objetivo.

Não quero outro relatório enorme que apenas explique o que será implementado.

Quero a implementação efetiva.

Se a entrega ainda possuir funcionalidades incompletas, declare isso claramente. Não apresente a versão como comercialmente pronta sem a devida homologação.

A única grande funcionalidade que deverá permanecer planejada para uma atualização futura é a automação do WhatsApp.

Minha prioridade é receber um sistema completo, bonito, rápido, seguro e simples de utilizar, sem precisar ficar realizando dezenas de instalações intermediárias.

Comece diretamente pela implementação.

## Atualização RC4 (27/11/2026) — prioridade sobre instruções antigas

Preservar a base, dados, permissões, identidade, cache e requisitos existentes. A solicitação integral está em `referencias/REVISAO_CORRECOES_RC4.txt`; a matriz e os limites em `docs/REVISAO_RC4.md`. 001–027 já identificadas no BarberOS remoto, 028 aplicada diretamente e verificada; 029–031 aguardam validação isolada, não aplicar em produção. Consulte `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt`, não repita SQL instalado. RC4 é uma candidata, não versão comercial.


## RC5 — 27/11/2026

Requisitos integrais recebidos nesta rodada: `docs/REQUISITOS_RC5.md`. Não substituem nem apagam requisitos anteriores. Estado por requisito: `docs/REVISAO_RC5.md`.


## RC6 — 27/11/2026

As solicitações integrais da RC6 estão em docs/REQUISITOS_RC6.md. Preservar identidade atual, agenda configurável 15/30/60, pagamento integral padrão com escolha explícita de método, fila transacional, configurações reunidas, clube e fidelidade com histórico, metas desativadas inicialmente, remuneração mensal sem dupla contabilização. O estado de implementação e lacunas encontra-se em docs/REVISAO_RC6.md; não interpretar presença de código como homologação.


## RC7 — 27/11/2026

A especificação integral está em docs/REQUISITOS_RC7.md e prevalece sobre regras anteriores conflitantes. Clube e fidelidade exclusivamente manuais, sem consumo/visita/resgate por venda, sem exigir atendimento, profissional ou pagamento. Preservar contratações e renovações financeiras separadas. Caixa e gráficos devem incluir recebimentos de serviços e produtos sem duplicação; agenda proporcional e legível. Retirar formulário de registro rápido da Visão geral, preservar funções internas. Sem redesign geral ou automação WhatsApp.

</details>


## RC9 — prioridade sobre regras anteriores conflitantes
Redesign focado no caixa/PDV, cadastros e organização, sem reconstrução funcional. Catálogo, carrinho, pagamentos, resumo e histórico claramente separados; formulários compartilhados com grupos de campos e controles acessíveis nos dois temas. Configuração do clube em local discreto. Remover a fila de espera e avaliações atuais das interfaces, menus, atalhos, personalização e dashboards; manter Agenda e Atendimentos, histórico e regras internas necessárias sem exclusão de dados. Avaliações públicas temporariamente indisponíveis. Preservar demais módulos e regras, autenticação, LGPD, permissões, isolamento, cache, PWA, Supabase e migrations. Testar layout desktop/tablet/mobile, cadastros principais, navegação, build e typecheck; distinguir resultados isolados de integração. Entrega única RC9.

## RC10 — Site público, histórico e cadastros
Requisitos novos em `docs/REQUISITOS_RC10.md` (solicitação integral). A decisão anterior de ocultar avaliações automáticas permanece; avaliações manuais e imagens opcionais voltam apenas ao site público. Diário substituído por Histórico, preservada auditoria. Categorias e jornadas em lote dependem da 045.


## RC12.1 — atualização de estabilização

Consulte `docs/REVISAO_RC121.md` e `docs/REQUISITOS_RC121.md` para o estado real, limitações e checklist. Migrations 049/050 já aplicadas no BarberOS conectado; 051–053 pendentes de homologação (guia `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`). Versão 1.0.0-rc.12.1; não liberada para produção. Manual PDF anterior mantido como referência histórica.


## RC12.2 — 04/12/2026

Requisitos integrais em docs/REQUISITOS_RC122.md e matriz em docs/REVISAO_RC122.md.
