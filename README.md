# BarberOS V1.0 RC15 — Commercial Readiness, Smart Cache & Performance Update

> Revisão de cache ampliado: leia `docs/RC15/REVISAO_CACHE_2GB.md` antes de instalar ou publicar. As evidências originais são históricas.

Versão `1.0.0-rc.15-candidate`, reconciliada com o commit de produção `05aad95fc5abdf20cc4d64855ae8171dce3546e1`. Atualização consolidada com cache interno criptografado, correções da agenda/datas/despesas/estoque e sete recursos comerciais. Produção preservada; publicação depende da aprovação final e dos itens de homologação registrados.

## Começar pela demo

O roteiro curto está em [COMECE_AQUI_RC15.txt](COMECE_AQUI_RC15.txt).

Use Node.js 22.16+ dentro da linha 22. Na pasta extraída:

```powershell
npm.cmd ci
npm.cmd run demo:rc15
```

Aguarde `LOCAL_FIXTURE_READY`, abra `http://127.0.0.1:5173` e entre com `owner-a@example.invalid` / `TesteRC15!2026`. São credenciais e dados fictícios. A demo local executa SQL e BFF reais com Auth simulado, sem alterar o Supabase hospedado. Os dados da execução são descartados ao encerrar.

## Documentação vigente

Comece por [Revisão da candidata RC15](REVISAO_RC15.md). Os relatórios completos listados abaixo acompanham o **ZIP de entrega**. A branch RC15 está preparada localmente. A revisão automática bloqueou o envio ao GitHub, inclusive da seleção restrita de código; por isso o PR ainda não foi criado e depende de autorização específica para o conteúdo e repositório. A branch principal e a produção continuam na RC14.

- [Instalação, atualização e rollback](docs/RC15/INSTALACAO_ATUALIZACAO_ROLLBACK.md).
- [Relatório consolidado e situação da entrega](docs/RC15/ENTREGA_RC15.md).
- [Resultados e limites dos testes](docs/RC15/RESULTADOS_TESTES.md).
- [Armazenamento por módulo e segurança](docs/RC15/ARMAZENAMENTO_E_SEGURANCA.md).
- [Benchmark controlado antes/depois](docs/RC15/BENCHMARK_LOCAL.md).
- [Observação real de cinco e trinta minutos](docs/RC15/REPOUSO_REAL.md).
- [Financeiro, estoque e relatórios](docs/RC15_COMERCIAL_FINANCEIRO.md).
- [Banco e transporte de testes](tests/isolated-db/README.md).

No banco atual, aplique somente as quatro migrations `20261211...` da RC15 após a autorização final. A migration RC14 consolidada já está instalada. **As listas antigas de SQL pendente abaixo são apenas histórico.** Não reaplique versões anteriores.

<details><summary>Documentação anterior, preservada como histórico</summary>

# BarberOS RC12.3 — correções pontuais

Versão 1.0.0-rc.12.3, baseada exclusivamente no ZIP RC12.2 enviado em 04/12/2026. Leia docs/REVISAO_RC123.md. Preserve instalação e backup, extraia em pasta nova, copie `.env.local` localmente e utilize Node 22.16+ (<23). Execute `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build` e `npm.cmd audit`. Homologue 058 e 059 conforme `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`. Não repita 001–057. Execute `npm.cmd run verify:env` e `npm.cmd run dev`.

As instruções seguintes são históricas; não siga listas anteriores de migrations pendentes.

---

# BarberOS V1.0 RC12.2 — polimento comercial

Versão 1.0.0-rc.12.2, baseada no ZIP RC12.1 (3). Homologação parcial. Leia docs/REVISAO_RC122.md e SQL_PENDENTES/00_LEIA_PRIMEIRO.txt.

1. Preserve instalação anterior e backup; extraia em nova pasta e copie .env.local localmente. Node 22.16+ (<23).
2. Execute npm.cmd ci, npm.cmd run lint, npm.cmd run typecheck, npm.cmd test, npm.cmd run build e npm.cmd audit.
3. 001–050 e 053 não devem ser repetidas no banco atual. Homologue 051, 052, 054–057 em ambiente descartável antes de aplicar as ausentes na ordem do guia.
4. Execute npm.cmd run verify:env e npm.cmd run dev. Acesse http://127.0.0.1:5173.

Novos fluxos: exportações, equipe, remuneração semanal/mensal e comissão combinada, jornada inicial, visibilidade, site público e arquivamento. As instruções abaixo são históricas.

<details><summary>README anterior (histórico)</summary>

# BarberOS V1.0 RC12 — correções financeiras e ranking

Versão `1.0.0-rc.12`, sobre o ZIP RC11 de 30/11/2026. **Candidata parcial de homologação, não pronta para comercialização.** Leia `docs/REVISAO_RC12.md`.

## Atualizar no Windows

1. Preserve a RC11 e faça backup. Extraia em nova pasta, copie `.env.local` localmente, sem incluir segredos no ZIP. Node.js 22.16+ (linha 22).
2. Execute `npm.cmd ci`, `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` e `npm.cmd audit`. O lockfile está incluído. Neste ambiente npm não conseguiu instalar por DNS.
3. O banco atual apresenta os principais objetos 001–048. **Não reaplique.** Homologue 049 e 050 em ambiente separado e só então aplique em ordem, uma vez, conforme `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`. Não foi realizado DDL/DML nesta atualização.
4. `npm.cmd run verify:env` e `npm.cmd run dev`; http://127.0.0.1:5173. A configuração da Vercel e as instruções de backup da RC11 continuam válidas.

## Operação RC12

- Financeiro → Despesas / Pendências: contas a pagar separadas de contas a receber, antecedência por unidade (padrão 7 dias), geração ao abrir a consulta/central de notificações como proprietário. Não há cron com sistema fechado. Use as categorias financeiras e forma de pagamento opcional. Verifique ocorrências históricas sem vínculo antes da primeira geração.
- Pagamento da equipe: total e confirmação discriminada; mantém modelo mensal e saldo acumulado de comissão. Não há novos períodos salariais.
- Relatórios e ranking: pódio e lista, quatro indicadores; valores monetários somente para proprietário ou autorização específica de `ranking.finance` na equipe. Fotos privadas continuam pendentes. O histórico é carregado sob demanda.

<details><summary>Documentação RC11 e anteriores (histórica; não seguir instruções antigas de migration)</summary>

# BarberOS V1.0 RC11 — candidata parcial à homologação

Versão `1.0.0-rc.11`, evolução direta do ZIP RC10 enviado em 30/11/2026. **Não pronta para comercialização.** Leia `docs/REVISAO_RC11.md` para a matriz de pendências e evidências reais.

## Instalar no Windows

1. Preserve a instalação anterior e faça backup do banco e do Storage. Use Node.js 22.16+ dentro da linha 22. Extraia em uma pasta nova. Copie `.env.local` localmente, usando o projeto de homologação, nunca o FixFlowOS; não copie `node_modules`. O lockfile é fornecido.
2. No PowerShell, na pasta que contém `package.json`:

```powershell
node -v
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd audit
npm.cmd run verify:env
```

3. O projeto conectado possui 045 instalada. **Não repita 001–045.** As três novas migrations 046–048 estão em `SQL_PENDENTES`; valide em ambiente separado antes de instalar no banco em uso. Não foram aplicadas remotamente.
4. Após validação:

```powershell
npm.cmd run dev
```

Abra http://127.0.0.1:5173. O comando inicia API e frontend. Preserve `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ADMIN_KEY`, `BOOKING_SECRET` e `APP_ORIGIN`. Chave administrativa e segredo de reservas ficam exclusivamente no servidor. Nunca use prefixo VITE_ nem envie `.env.local` para terceiros. Não mude BOOKING_SECRET arbitrariamente.

## Operação RC11

- Agenda: abas Calendário, Atendimentos e Bloqueios. O Kanban inclui Agendado. Use o intervalo de datas/filtros existentes e atualização manual. Antigos links redirecionam.
- Relatórios: geral, ranking de atendimentos concluídos e histórico sob demanda (045 instalada; novo histórico paginado requer 048). Configurações centraliza conta, privacidade, notificações, aparência e site público. Recebimentos está dentro de Financeiro.
- Site público: categorias expansíveis, destaques editáveis e cor de acento; serviços sem profissional continuam visíveis sem seleção. Editor do proprietário depende da 046. Prévia desktop/mobile é do rascunho salvo. Fotos públicas podem ser recortadas em 16:9 ou quadrado e enviadas ao Storage existente; galeria pode ser reordenada pelas linhas de URLs. O mapa por endereço aparece direto, com link externo; não depende de chave no código, mas a incorporação por endereço não tem garantia de disponibilidade. Não foi contratada API paga.
- Vendas: janela de confirmação, proteção contra clique repetido e identificador idempotente existente. Venda avulsa e pendência manual dependem da 047. Não cadastre novamente dívida de venda já existente; utilize os recebimentos existentes. Cancelamento manual é permitido apenas antes de qualquer recebimento. Não há comissão automática nem baixa de estoque de venda avulsa.
- Financeiro: comparação percentual de recebimentos quando há base positiva; despesas pagas sem vencimento usam a data de pagamento como referência interna. Correção de referência salarial mensal zerada é explícita, exige proprietário e ausência de pagamento, e depende da 048. Não há novos períodos salariais nem novas regras combinadas nesta entrega.
- Estoque: estimativa a partir da lista retornada (até 300 registros), custo cadastrado atual e venda potencial; uso interno não integra potencial de venda. Não representa lucro realizado ou custo médio ponderado.

## Publicação, backup e privacidade

Consulte `docs/OPERACAO_SEGURA_RC11.md`. Não houve deploy. O modo local permanece limitado ao loopback. Não há Web Push real nesta candidata; as notificações internas existentes foram preservadas. Não configure chaves Push fictícias. MFA, autorização avançada de gerentes, remuneração completa e outras pendências estão no relatório. O manual PDF antigo permanece histórico; consulte o manual Markdown e esta atualização.

<details>
<summary>Documentação RC10 e versões anteriores (histórico; não seguir instruções antigas de migration)</summary>

# BarberOS V1.0 RC10

Versão `1.0.0-rc.10`, sobre a RC9 enviada em 29/11/2026. Site público enriquecido, seleção múltipla, categorias por unidade e Histórico. **Candidata a homologação, não release comercial.** Consulte `docs/REVISAO_RC10.md`.

**Banco:** 043 e 044 aplicadas e verificadas no BarberOS. 045 pendente de homologação isolada e aplicação; não repita 001–044. Leia `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt` antes de executar a RC10.

## Abrir no Windows

Extraia o ZIP em uma pasta nova. Abra o PowerShell na pasta `BarberOS_V1.0_RC10`, ao lado de `package.json`. Use Node.js 22.16 ou superior dentro da linha 22. Para usar a sua instalação existente, copie o `.env.local` da sua RC9 para essa pasta. Em uma instalação nova, preencha uma cópia de `.env.example` com as configurações do BarberOS. O lockfile entregue corresponde a esta versão.

```powershell
node -v
npm.cmd ci
npm.cmd run dev
```

Abra `http://127.0.0.1:5173`. O comando inicia a interface e a API local. Mantenha o mesmo `BOOKING_SECRET` ao atualizar uma instalação existente. O processo do servidor lê `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ADMIN_KEY`, `APP_ORIGIN` e `BOOKING_SECRET`. Use a origem exata da interface em `APP_ORIGIN`.

## Usar a RC10

- **Painel da unidade.** O primeiro indicador escolhido recebe destaque. O faturamento do mês e os recebimentos têm rótulos próprios. A curva mostra os recebimentos diários. O botão Personalizar escolhe indicadores, ordem, mensagens e atalhos. Próximos horários abre o dia correspondente na agenda.
- **Navegação.** O botão à esquerda no cabeçalho recolhe o menu. Use a busca, os favoritos ou Todos os módulos. No celular, Mais abre o menu completo. A escolha entre barra inferior e menu lateral fica em Configurações → Aparência. O Super Admin também encontra essa opção nas configurações.
- **Financeiro.** Escolha um período para ver o resumo, as séries, as formas de pagamento e os rankings. Passe o ponteiro, toque ou use as setas sobre o gráfico para consultar os valores. Valores por dia abre a tabela. Entradas a classificar consulta as movimentações ao abrir a seção. O atalho Caixa abre a aba da unidade.
- **Atendimentos.** Cada coluna tem contagem e rolagem própria. Toque em um card para abrir os detalhes e as ações disponíveis ao seu cargo.
- **Agendamento.** A rota `/b/:slug` apresenta serviços, profissional e horário, e depois a confirmação. O editor aceita logo, foto principal, galeria, equipe, avaliações manuais, horários, comodidades e localização opcionais. Uma barbearia sem logo aparece com o ícone de tesoura. Serviços sem profissional vinculado aparecem para consulta, sem permitir reservar. Para habilitar, no painel da unidade abra Configurações → Serviços e categorias → Serviços, selecione um profissional e vincule os serviços. O horário público informado no editor é informativo; a agenda continua usando o expediente real. A reserva confirmada mantém seu link de gerenciamento.
- **Documentos.** O login, a privacidade da conta e o rodapé da página pública mantêm acesso aos documentos. O aceite de uma versão vigente continua obrigatório quando exigido.

## Recursos preservados da RC9

- **Vendas:** escolha Nova venda ou Histórico. Selecione produtos e serviços por cartões, ajuste quantidades no carrinho e confirme os valores e o pagamento. Em telas pequenas, o botão Ver carrinho leva ao resumo. O cálculo, a gravação, a validação e o identificador idempotente de cada venda continuam os da RC8.
- **Cadastros:** formulários compartilhados agora organizam identificação, contato, acesso, prazos, valores e preferências. Os campos opcionais são indicados, com remuneração opcional preservada. Formulários especiais (como a criação administrativa em etapas) mantêm sua lógica e recebem o padrão de campos.
- **Clube:** Configurações no cabeçalho abre um modal, somente para o proprietário; os planos, usos e renovações continuam disponíveis conforme as permissões e a ativação do módulo.
- **Fila de espera:** removida da interface, dos atalhos e do painel. O caminho antigo redireciona para Atendimentos. Estados históricos de atendimentos, incluindo Aguardando, permanecem disponíveis para não perder registros existentes.
- **Avaliações:** módulo automático e link de avaliação continuam ocultos. A página pública agora admite somente avaliações preenchidas manualmente no editor. O endereço antigo de avaliação apresenta uma página de indisponibilidade. Os dados e as funções internas permanecem no banco. Não foram alteradas as permissões no servidor.

## Banco e verificação

A RC10 possui três migrations novas. As duas primeiras estão instaladas no projeto BarberOS conectado. A terceira é necessária para categorias, Histórico e cadastro de jornadas em lote. Valide-a primeiro em banco isolado. Não reaplique as anteriores. Consulte `DATABASE.md` para os objetos verificados e `PROGRESS.md` para os testes em ambiente isolado. Para validar o código no seu computador, execute `npm.cmd run check`. Com o `.env.local` preenchido, execute `npm.cmd run verify:env`.

<details>
<summary>Histórico técnico até a RC7</summary>

# BarberOS V1.0 — candidata RC3 (27/11/2026)

**Leia esta atualização antes das instruções históricas abaixo.** O ZIP tem o nome FINAL por solicitação; ainda não é release comercial. Banco conectado está na RC2 + 022. A nova versão depende de cinco migrations, 023–027, ainda não aplicadas remotamente. Não execute as migrations anteriores novamente. Consulte `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt` e use um projeto isolado para homologação antes do banco de uso.

1. Extraia em uma nova pasta, guarde a versão anterior e faça backup. Copie `.env.local` apenas se for usar o banco correspondente; para homologação isolada, configure as chaves do projeto isolado em `.env.local` a partir de `.env.example`. Se existir `package-lock.json` válido da RC2, copie-o e atualize com npm install. Não envie credenciais para terceiros.
2. No PowerShell, Node 22.16+: `npm.cmd install`, `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd audit`, `npm.cmd run verify:env`.
3. Em banco isolado, instale base 001–027 na ordem oficial (se for banco novo), ou aplique somente as pendentes indicadas em atualização de cópia existente. Execute os cinco fluxos em `docs/REVISAO_FINAL.md`. Só avance para o banco de uso depois de validar alterações financeiras, de permissões e concorrência.
4. `npm.cmd run dev`, abra http://127.0.0.1:5173. No Super Admin, preencha identificação legal, documento quando aplicável, endereço, contato de privacidade e suporte. Revise juridicamente os três documentos de `docs/PRIVACIDADE/` antes de criar versões e publicar em Termos e privacidade. Publicação com aceite exige cuidado para não bloquear usuários sem alternativa de suporte.
5. Vercel: depois de build e homologação aprovados, configure Node 22, env do servidor SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_ADMIN_KEY, BOOKING_SECRET e APP_ORIGIN igual à origem HTTPS. Não coloque a chave administrativa em VITE_* nem frontend. Não altere BOOKING_SECRET arbitrariamente. Rotacione qualquer chave que tenha sido divulgada; não foi identificada chave exposta nesta entrega. Configure URL de Auth e domínio reais. Não houve deploy nesta execução.

Manual em `MANUAL_DA_BARBEARIA.pdf` e `.md`; matriz e checklist em `docs/REVISAO_FINAL.md`. 102 testes Node passaram, frontend completo/build/lint e SQL novos ainda não validados. Minutas legais não são declaração de conformidade LGPD.

---

## Histórico anterior (pode estar desatualizado)

# BarberOS — RC2 (25/11/2026)

**Candidata parcial, não pronta para produção.** Leia `docs/REVISAO_RC2.md` (matriz e homologação única) e `ATUALIZACAO_SUPABASE/LEIA_PRIMEIRO.txt` (migrations). As instruções desta seção prevalecem sobre o histórico das versões anteriores.

## Atualizar no Windows sem perder dados

1. Pare o servidor anterior, preserve a pasta e faça backup do banco BarberOS. Extraia em outra pasta, abra PowerShell onde está o package.json. Copie localmente `.env.local` e o `package-lock.json` real da instalação anterior (se existir). Não copie node_modules. Não compartilhe segredos nem use banco FixFlowOS.
2. Use Node 22.16+ da linha 22. Instale e teste **antes** de publicar ou operar o sistema:

```powershell
node -v
npm.cmd install
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd audit
```

3. O seu Supabase conectado já possui 001–013 (informadas pelo usuário) e 014–018 (confirmadas pelo conector). **Não reaplique essas migrations ou bootstrap.** Valide as três pendentes 019–021 em um projeto isolado com contas de teste; depois aplique-as, uma por vez, no banco de homologação que receberá a RC2. Veja o guia TXT e o teste SQL estrutural. Em caso de falha, não prossiga nem apague dados. A numeração de histórico remoto difere do nome local; não use `supabase db push` sem reconciliá-la.
4. Preserve `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ADMIN_KEY`, `BOOKING_SECRET` e `APP_ORIGIN` existentes; consulte `.env.example`. O `APP_ORIGIN` local é `http://127.0.0.1:5173`. Chave admin e BOOKING_SECRET são exclusivos do servidor e nunca VITE_*. O segredo de reserva deve permanecer estável. A chave `sb_secret_` é enviada apenas em apikey; legacy JWT usa o cabeçalho Authorization no servidor.
5. No Supabase Auth, confirme política de senha de 8 caracteres sem composição para contas comuns, proteção contra tentativas excessivas, verificação de mudança de e-mail e cadastros públicos desativados. Ative proteção de senha vazada se o plano permitir. MFA ainda pendente no aplicativo. Não refaça a conta Super Admin.
6. Inicie localmente após as migrations:

```powershell
npm.cmd run verify:env
npm.cmd run dev
```

Abra `http://127.0.0.1:5173`. No Super Admin, entre em Barbearias > Nova barbearia. Para recuperar o proprietário antigo sem unidade e sem assinatura, selecione a organização já existente no fluxo e escolha um plano ativo. O cadastro cria assinatura antes da primeira unidade. Não faça outro cadastro com o mesmo e-mail.

## Vercel — somente após homologação completa

Importe o repositório no projeto Vercel de homologação, framework Vite, raiz no diretório package.json, Node 22, build `npm run build`, output `dist`. Configure as variáveis do `.env.example` em Environment Variables, use `APP_ORIGIN` com a origem HTTPS exata e o mesmo BOOKING_SECRET; nunca publique o .env.local. O `vercel.json` e a API existente permanecem incluídos. Valide o mesmo Supabase de homologação, cookies Secure, CSP, rotas públicas, upload e PWA, antes de qualquer uso comercial. Não foi feito deploy nesta execução.

## Evidências e limites

90 testes automatizados aprovados, backend TypeScript e verificação sintática aprovados, PDF e XLSX validados por leitores. Não foi possível instalar npm por DNS; build/lint/typecheck frontend/audit atuais aguardam execução no seu PC. Nenhuma garantia de homologação financeira. O projeto inclui código ainda não homologado e funcionalidades incompletas explicitadas em `docs/REVISAO_RC2.md`. A RC2 não é uma versão comercial final.

## Histórico das versões (instruções antigas não prevalecem)

# BarberOS — V1.0 RC1 (candidata parcial)

**Não pronta para produção.** Leia `docs/REVISAO_V1.0.md` para status e lacunas. A seção histórica abaixo não substitui estas instruções.

## Atualização sem apagar dados (Windows / PowerShell)

1. Pare o servidor anterior (Ctrl+C), faça backup da pasta e do banco de homologação BarberOS. Extraia o ZIP em uma nova pasta. Copie localmente `.env.local` e o `package-lock.json` real da instalação anterior, se existir. Não copie node_modules, não compartilhe chaves. Nunca use o banco do FixFlowOS.
2. No SQL Editor do projeto **BarberOS de homologação**, aplique apenas migrations ainda não aplicadas, em ordem numérica. Se já aplicou 001–006, execute 007–013; se só aplicou 001–003, execute 004–013. Para projeto novo, execute 001–013 e o bootstrap do primeiro administrador depois. Não reaplique migrations/ bootstrap anteriores. O registro manual de aplicação precisa ser conferido por você. Pare no primeiro erro; não apague tabelas ou dados. As migrations novas não foram executadas em banco real nesta sessão.
3. Configure Auth: mínimo 8, sem composição para contas comuns, rate limits e bloqueio de senhas vazadas quando o plano suportar, manter confirmação segura de mudanças de e-mail e signups públicos desativados. A aplicação mantém política mais forte de alteração de senha do Super Admin. MFA ainda não implementada no painel.
4. Em `.env.local`, mantenha `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_ORIGIN=http://127.0.0.1:5173`, `SUPABASE_ADMIN_KEY` e `BOOKING_SECRET` da instalação anterior. Se ainda não existirem, consulte `.env.example` e a seção histórica. Use a chave secreta do mesmo projeto exclusivamente no servidor. Preserve BOOKING_SECRET entre versões. Não use prefixo VITE_.
5. Abra PowerShell na pasta do package.json. Use Node >=22.16 e <23. Execute:

```powershell
node -v
npm.cmd install
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd audit
npm.cmd audit --omit=dev
npm.cmd run verify:env
npm.cmd run dev
```

Abra http://127.0.0.1:5173. Se a instalação anterior já tinha Super Admin, use a conta existente. Não rode `npm audit fix --force` sem revisar. `verify:env` só valida formato. Preserve o lockfile real atualizado; a versão typescript-eslint 8.74.0 foi mantida. Os logs de execução desta candidata estão em `docs/evidence/v1-rc/`.

## Supabase e testes reais

Use ambiente de homologação separado. Rode `supabase/tests/01_isolation.sql` no SQL Editor ou configure localmente `BARBEROS_TEST_DATABASE_URL` para o banco de teste e execute `npm.cmd run test:rls` com psql instalado. O teste de isolamento anterior não cobre todos os módulos novos; siga também o checklist do relatório. Verifique Security Advisor e não afrouxe as políticas para contornar falhas. Configure os redirects do Auth conforme URL exata. Não envie credenciais ou URLs contendo senha no chat.

## Vercel (preview somente até homologação)

Importe o repositório em projeto de preview, framework Vite, Node 22, install npm ci após gerar lockfile, build `npm run build`, output `dist`. Preserve o `vercel.json` e `api/`. Configure as cinco variáveis no ambiente Preview, com APP_ORIGIN igual à origem HTTPS de preview efetivamente usada. Não disponibilize secrets no cliente; não publique .env.local. Configure Auth redirect de preview. Valide o funcionamento do endpoint de health, cookies e login/booking. Não faça deploy de produção antes de concluir as pendências funcionais e de segurança do relatório.

## Histórico da documentação (não é o status atual)

# BarberOS — Etapas 01–04 (0.4.0)

**Versão incremental para homologação, com pendências funcionais e técnicas.** Leia primeiro `docs/REVISAO_ETAPAS02_04.md`. A Etapa 05 não foi iniciada. As instruções de fundação abaixo são mantidas como histórico; as instruções desta seção prevalecem quando divergirem.

## Atualizar a Rev02 no Windows (seu caso)

1. Faça backup do banco BarberOS de homologação e da pasta Rev02. Pare `npm run dev` com Ctrl+C. Extraia este ZIP em outra pasta. Nunca utilize o banco do FixFlowOS. Copie localmente o `.env.local` e, se disponível, o `package-lock.json` atualizado da Rev02 para a nova pasta. Não envie o `.env.local` ou chaves em chat ou Git.
2. No SQL Editor do **mesmo projeto BarberOS já configurado**, execute somente `20261124000400_administration.sql`, `20261124000500_operations.sql`, `20261124000600_public_booking.sql` em `supabase/migrations/`, nessa ordem, uma vez cada. Se banco novo, aplique as seis migrations e depois bootstrap. NÃO repita o bootstrap se já tem Super Admin. Se falhar, pare e preserve a mensagem de erro. Não execute os testes de fixture no banco com dados reais.
3. Acrescente ao `.env.local` duas variáveis **exclusivas do backend**: `SUPABASE_ADMIN_KEY` (Secret Key `sb_secret_...` ou chave legada `service_role` do mesmo projeto, em Settings > API Keys), e `BOOKING_SECRET` (segredo aleatório estável de pelo menos 32 caracteres). Não use `VITE_`. Gere o segredo localmente com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Não compartilhe o resultado e não rotacione sem planejar a continuidade de reservas. Mantenha `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `APP_ORIGIN=http://127.0.0.1:5173`. O acesso administrativo e público falha fechado sem os novos segredos.
4. Abra PowerShell na pasta que contém `package.json`. Use Node 22.16+ da linha 22 e rode:

```powershell
npm.cmd install
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd audit
npm.cmd audit --omit=dev
npm.cmd run verify:env
npm.cmd run dev
```

O npm não funcionou neste ambiente (DNS), por isso não foi gerado lockfile. A versão `typescript-eslint@8.74.0` aprovada na Rev02 está fixada. Não use `npm audit fix --force`. Guarde o novo lock gerado. O comando `verify:env` não confirma conexão real. Use `http://127.0.0.1:5173`.

5. No Super Admin, crie um plano, crie proprietário, vincule assinatura/plano e só então crie unidade (limites atômicos exigem assinatura). Entre como proprietário, altere a senha inicial se exigida, selecione unidade e cadastre equipe, serviços, atribuições e jornadas. No Super Admin, edite/publique a página da unidade; teste `/b/SEU-SLUG` numa aba anônima. O link de gestão é gerado após confirmação real. Em Vercel use as cinco variáveis de ambiente no servidor e origem HTTPS exata; não publique antes dos testes descritos no relatório. Desabilite signup público, mantenha `private` fora dos schemas expostos. Configure Firewall para autenticação e rotas públicas.

## Histórico: instruções Rev02 de fundação

# BarberOS — Etapa 01 / Fundação — Rev02 (0.1.2)

**Código entregue, não homologado.** Este projeto não é a V1.0 final. Preserve `REQUIREMENTS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `ROADMAP.md`, `PROGRESS.md` e `referencias/`. Próxima etapa somente após autorização. A aplicação não contém módulos futuros simulados, dados comerciais fictícios ou credenciais. A referência FixFlowOS não é dependência.

## 1. Rodar no Windows

Instale Node.js 22 LTS (22.16 ou posterior dentro da versão 22) e npm. Extraia o novo ZIP para uma pasta separada (não sobrescreva o FixFlowOS nem seu banco). Abra PowerShell **dentro da pasta que contém package.json**. Por exemplo, `Set-Location "D:\VIBECODING\BarberOS_Etapa01_Rev02"` (ajuste o caminho); `Test-Path .\package.json` deve retornar True. Use `npm.cmd` no PowerShell se a execução de `npm.ps1` estiver bloqueada; não é necessário alterar a política de execução do Windows.

```powershell
node -v
npm.cmd -v
Get-ChildItem -Force
npm.cmd install
if ($LASTEXITCODE -ne 0) { throw "Instalação falhou; não continue." }
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
notepad .env.local
```

Não use `npm ci` na primeira instalação: o registro npm não estava acessível durante a entrega e não foi possível gerar um lockfile confiável. As versões diretas estão fixadas no `package.json`; `npm install` deverá gerar `package-lock.json`. Se receber EAI_AGAIN, teste `Resolve-DnsName registry.npmjs.org` e `npm.cmd ping`; verifique rede/proxy/DNS sem desativar TLS. Não use `--force` ou `--legacy-peer-deps` para esconder conflitos. Se receber ERESOLVE ou ETARGET, envie o erro sem segredos para revisão. Verifique o resultado, revise dependências e faça commit do lock antes de publicar. Não troque versões/stack por conta própria se houver erro; registre o erro. Depois da primeira instalação bem-sucedida, use `npm ci` nas demais instalações.

Preencha `.env.local` com as variáveis da seção 2, execute:

```powershell
npm.cmd run verify:env
if ($LASTEXITCODE -ne 0) { throw "Configure o ambiente antes de iniciar." }
npm.cmd run dev
```

Abra **http://127.0.0.1:5173** (não `localhost`, a menos que ajuste também `APP_ORIGIN`). `npm run dev` inicia Vite e a API local na porta 8787. Ctrl+C para parar. Se a porta estiver em uso, encerre o processo conflitante. `npm run dev:api` inicia só a API. O endpoint `/api/v1/health` comprova que a API está de pé, não que o banco funciona. Para preview local use dois terminais (`npm run dev:api` e `npm run preview`), ajuste `APP_ORIGIN=http://127.0.0.1:4173` antes de iniciar a API.

## 2. Supabase — projeto separado de homologação

1. Crie um projeto **novo** e separado no Supabase; não reutilize banco do FixFlowOS nem um banco de produção. Não forneça senhas/chaves em chat. Guarde a senha do banco com segurança.
2. **Banco novo:** abra SQL Editor, execute integralmente `supabase/migrations/20261124000100_foundation.sql`, `20261124000200_storage.sql` e `20261124000300_session_security.sql`, uma vez cada, nessa ordem. **Se já aplicou 001 e 002 da Rev01:** faça backup em homologação e aplique somente 003; não recrie tabelas nem repita bootstrap. Se aplicou só 001, aplique 002 e 003. Cada migration usa transação. Em caso de erro, não continue; registre a saída. Se estiver usando CLI em vez do SQL Editor, inicialize/linke o projeto correto e use `supabase db push` conforme `supabase --help` e a versão instalada, sem repetir migrations aplicadas manualmente. Não misture histórico SQL Editor e CLI sem reconciliar a migration history. A CLI não estava disponível no ambiente de geração, portanto os nomes versionados foram preparados manualmente.
3. Em Authentication, habilite e-mail/senha, **desabilite inscrições públicas** (Allow new users to sign up: off), mantenha Secure email change ativado (confirmação segura de titularidade) e configure um SMTP confiável para e-mails de confirmação, sem exigir Gmail. Configure senha mínima 12 caracteres e rate limits; verifique que o token JWT tem `session_id`, com expiração curta (por exemplo 15 minutos). O endpoint de troca de senha faz reautenticação por senha; a política adicional de nonce de troca segura precisa ser validada com o fluxo antes de ativá-la (não reduza uma política existente em produção). O login do servidor não encaminha IP de usuário: o rate limiting do Auth pode agrupar o tráfego do servidor. Acrescente regra de rate limit no Vercel Firewall para POST `/api/v1/auth/login`, `/api/v1/auth/password`, `/api/v1/auth/email` e `/api/v1/auth/session` (limite compatível com revalidação periódica) antes de liberar acesso externo. Não há limiter distribuído independente do Auth/Firewall nesta etapa. MFA e troca inicial obrigatória continuam no provisionamento futuro. Há procedimento administrativo manual de recuperação nesta Rev02, descrito abaixo; teste real obrigatório.
4. Authentication > URL Configuration: defina Site URL e Redirect URLs exatas, incluindo `http://127.0.0.1:5173/login` para homologação local; depois o endereço Vercel do ambiente correspondente. Não use wildcard amplo. Em Data API, deixe apenas os schemas necessários, incluindo `public`; **não exponha `private`**. As migrations concedem SELECT explicitamente a authenticated, aplicam RLS e revogam acesso anon nas tabelas novas.
5. Em Settings / API Keys, copie Project URL e **publishable key** (`sb_publishable_...`), ou a chave legada `anon` se necessário. Preencha `.env.local`:

```dotenv
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUBSTITUIR
APP_ORIGIN=http://127.0.0.1:5173
```

Nunca use `service_role`, `sb_secret_...`, senha de banco ou chave privada no frontend. O backend desta etapa também não precisa de chave privilegiada; as chamadas PostgREST usam token do usuário e RLS. Não adicione prefixo `VITE_` às variáveis. O bucket `barberos-media` é privado, com limite de 5 MiB e imagens JPEG/PNG/WebP; migration 003 acrescenta política restritiva para anon/authenticated mesmo se outra política permissiva existir. Em 04, substituí-la explicitamente por políticas por escopo revisadas. A publicação de mídia será feita no módulo público.

## 3. Bootstrap seguro do primeiro Super Admin

1. Em Authentication > Users > Add user, crie uma conta separada de qualquer proprietário, com e-mail controlado por você e senha forte, e marque Auto Confirm User. Não habilite cadastro público.
2. Copie o UUID do usuário. No SQL Editor do mesmo projeto, abra `supabase/bootstrap_admin.sql`, substitua o UUID zero e o nome, revise e execute. A transação verifica usuário Auth confirmado, serializa bootstrap, impede promoção de uma identidade existente e falha se já houver admin. Atribuição de admin não vem de metadados editáveis. Se a transação falhar, a conta Auth fica sem acesso até correção; não recrie vínculos indiscriminadamente.
3. Entre por `/login`. O usuário deverá ser encaminhado a `/admin`, sem acessar `/app`. A administração completa de proprietários, unidades e funcionários é a Etapa 02; a fundação não cria uma tela fictícia para isso.
4. Para testar o painel privado em **homologação**, crie outro usuário Auth confirmado e execute `supabase/tests/manual_tenant_fixture.sql` substituindo o UUID. A conta de teste é separada; não execute o fixture em produção. Login como essa conta deve abrir `/app`, mostrar uma unidade real no banco de homologação e negar `/admin`.
5. Não há senha padrão nem rota HTTP de bootstrap. Se perder acesso, use o procedimento de recuperação administrativa da seção 4.1 com identidade verificada; nunca promova contas por metadados. Não compartilhe credenciais ou screenshots com segredos.

## 4. Sessões e permissões

A Rev02 substitui o bearer em memória. Login grava dois cookies HttpOnly, host-only, SameSite=Strict, Secure e prefixo __Host- em HTTPS (HTTP exclusivamente em loopback de desenvolvimento). O cookie de acesso tem validade fornecida pelo Auth e o de renovação tem 30 dias, renovados quando o refresh gira. Não é uma sessão infinita: expiração, revogação, bloqueio, limpeza de cookies e políticas do Auth continuam valendo. Nenhum token entra em JSON, localStorage, sessionStorage ou URL gerada pelo app. No navegador ficam somente contexto transitório, preferências e um marcador não sensível de logout pendente. Não armazene dados comerciais em cache; PWA futura deve excluir API e contexto privado do cache.

Na inicialização, a UI aguarda POST `/api/v1/auth/session`; revalida também a cada 60 segundos, foco e reconexão. O servidor valida contexto atual, troca refresh token por um novo par quando o acesso expira e emite dois Set-Cookie distintos. Falhas temporárias não apagam a sessão automaticamente nem exibem dados privados. Web Locks serializa operações de credenciais entre abas quando disponível; fallback serializa na mesma aba e depende da janela nativa de reuso do Supabase. Mantenha rotação e intervalo de reuso padrão do Auth; validar concorrência, inclusive em browsers sem Web Locks. BroadcastChannel sincroniza login/logout nas abas compatíveis. Cada POST exige Origin exato, JSON e rejeita Sec-Fetch-Site cross-site. CSRF não substitui CSP, nem HttpOnly impede que XSS faça requisições; mantenha defesa em profundidade. API protegida aceita somente cookie, não bearer enviado pelo navegador.

Logout tenta revogar sessão local no Auth (renova primeiro se o acesso expirou), elimina ambos os cookies e limpa contexto. Se a API estiver disponível mas o Auth falhar, remove cookies e informa revogação remota não confirmada. Se nem a API responder, a interface bloqueia dados e tenta novamente; marcador de logout pendente ajuda a não restaurar a conta ao reabrir (depende de armazenamento habilitado). Em dispositivo compartilhado e sem conexão, não confie em logout remoto: restaure a conexão e confirme encerramento, ou limpe dados do site. Não há revogação garantida sem comunicação.

Alteração de senha requer senha atual, nova senha 12 caracteres e até 72 bytes UTF-8, e solicita logout global; a migration 003 invalida sessões anteriores no RLS inclusive se logout global falhar. Alteração de e-mail exige senha atual e confirmação segura pelos endereços conforme a configuração Auth. Apenas após a mudança efetiva de `auth.users.email` a migration invalida sessões antigas. Entre novamente com o novo e-mail. Redirect `/login` descarta fragmento/query recebidos de confirmação sem importar tokens. O fluxo não depende de Gmail; SMTP e confirmação precisam ser testados. A migration usa trigger em auth.users para atualizar o limite de criação de sessões aceitas por perfil. É uma alteração sensível: testar criação administrativa, confirmação, reset, login após rehash de senha e comportamento do Auth antes de produção. A alteração de senha por um administrador também invalida sessões antigas no BarberOS, sem alterar IDs ou vínculos.

## 4.1 Recuperação administrativa manual (operador autorizado)

Esta etapa não cria a tela de proprietários/funcionários. A identidade é sempre o UUID do Auth, e-mail não é chave estrangeira. Na Etapa 02, provisionar com Auth Admin createUser (`email_confirm: true`, sem signup), depois criar perfil/vínculo em transação, com idempotência/compensação se houver falha; owner só gerencia membros de sua organização, Super Admin só gerencia contas autorizadas da plataforma. O Auth não compartilha a transação do banco. Validar identidade, limites, papel e escopo antes de usar qualquer cliente privilegiado; não aceitar role/user_id de metadados editáveis. Troca inicial configurável e fluxos integrados/autorizações granulares ficam na 02, não foram antecipados. Conta sem perfil/vínculo ativo não recebe acesso.

Para recuperar acesso sem obrigar Gmail, **somente operador autorizado no projeto BarberOS de homologação** deve verificar identidade do titular por canal independente, confirmar UUID e e-mail no Dashboard, registrar motivo/operador/horário (sem senha), e redefinir senha pelo Auth Admin. O script manual `scripts/admin-recovery.mjs` usa a API oficial para atualizar apenas a senha, verifica UUID, e-mail e confirmação do projeto antes de escrever. Não é uma rota da aplicação. Ele usa **chave legada service_role** exclusivamente no processo local, não no `.env.local`, Vercel ou navegador. Se a chave legada estiver desabilitada, use o procedimento oficial server-side de `auth.admin.updateUserById` com a chave secreta do projeto, por operador autorizado; a variante com chave nova não foi validada neste script. Não habilite chaves legadas somente para contornar essa limitação. Não execute no FixFlowOS, nem em contas que você não está autorizado a administrar. O script não cria, promove ou reativa perfis. Não redefina por e-mail sozinho.

Exemplo PowerShell (preencha dados reais do projeto e UUID confirmados; prompts de segredos não aparecem na tela; a senha temporária deve ser entregue por canal seguro e trocada no primeiro uso):

```powershell
$env:BARBEROS_RECOVERY_PROJECT_URL = Read-Host 'URL HTTPS do projeto BarberOS de homologação'
$env:BARBEROS_RECOVERY_USER_ID = Read-Host 'UUID exato do usuario'
$env:BARBEROS_RECOVERY_EXPECTED_EMAIL = Read-Host 'E-mail atual verificado'
$env:BARBEROS_RECOVERY_CONFIRM = Read-Host 'Digite novamente URL/UUID completos (separados por /)'
try {
  $secret = Read-Host 'service_role legada do projeto dedicado' -AsSecureString
  $pass = Read-Host 'Nova senha temporaria forte' -AsSecureString
  $env:BARBEROS_RECOVERY_SERVICE_ROLE = [System.Net.NetworkCredential]::new('', $secret).Password
  $env:BARBEROS_RECOVERY_PASSWORD = [System.Net.NetworkCredential]::new('', $pass).Password
  node scripts/admin-recovery.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Redefinicao nao confirmada; confira o Dashboard.' }
} finally {
  Get-ChildItem Env:BARBEROS_RECOVERY_* | Remove-Item
  Remove-Variable secret,pass -ErrorAction SilentlyContinue
}
```

Variáveis do processo são sensíveis enquanto existirem; execute em estação confiável e feche a sessão do terminal após uso. Não use transcrição do terminal, não faça prints de segredos. Nunca armazene senha em SQL, Git ou logs. Depois confirme novo login, senha antiga recusada, sessão anterior negada pelo RLS e histórico preservado. O script não substitui verificação humana de identidade, gestão de permissões da Etapa 02 ou validação real de Auth. Em perda de e-mail, confirmar titularidade por canal independente e usar alteração administrativa de e-mail somente com verificação do novo endereço e auditoria; não marcar como confirmado arbitrariamente. Suspensão/reativação permanece separada da recuperação.

## 5. Testes e revisão

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run check
npm.cmd ls --all
npm.cmd audit
```

O `npm test` usa Node Test Runner com TS stripping e simula apenas o transporte HTTP upstream, não Supabase real. Teste de integração de RLS: execute `supabase/tests/01_isolation.sql` como usuário de banco privilegiado em banco **descartável**, via SQL Editor de homologação ou psql (fixture dentro de transação com rollback). Para psql local/CI, defina `BARBEROS_TEST_DATABASE_URL` em ambiente seguro e execute `npm run test:rls`. Nunca use URL de produção; não commit a URL. RLS real e auth sessions precisam passar. Consulte `docs/REVISAO_ETAPA01_REV02.md` e `docs/evidence/rev02/` para resultados efetivos desta revisão; `docs/REVISAO_ETAPA01.md` e as evidências antigas são histórico. Execute também os testes manuais de navegação: admin/tenant, URL direta, login inválido, sessão persistente (F5, fechar/reabrir, aguardar expiração de JWT), duas abas, falha de rede/retorno, logout e cookies removidos, sessão expirada/revogada, conta suspensa, troca senha/e-mail, recuperação administrativa, cookie Secure em HTTPS, modo claro/escuro, compactação, foco, menu móvel (320/375/768/1440 px), teclado e erros sem conexão. Verifique `Security Advisor` após migrations e confira logs sem dados sensíveis.

## 6. Vercel — somente após validação local

Crie repositório privado novo e envie apenas o conteúdo deste projeto, sem `.env.local`, `node_modules`, `dist`, `.git` ou dados de teste. Após `npm install`, inclua `package-lock.json` gerado. Importe na Vercel: Framework Vite, Root Directory = pasta que contém package.json, Node 22.x, build `npm run build`, output `dist`. `vercel.json` define rewrites SPA explícitos para `/login`, `/admin` e `/app` (inclusive subrotas), sem redirecionar `/api/` ou assets para HTML, cabeçalhos de segurança e CSP; função catch-all `api/[...path].ts` usa o mesmo backend da API local. Configure no ambiente de preview/homologação as três variáveis da seção 2 e `APP_ORIGIN=https://SEU-DOMINIO-EXATO.vercel.app` (sem barra final). URLs de preview diferentes exigem origem exata configurada; não amplie CORS. Ajuste redirects do Supabase. Aplique rate limiting no Firewall, faça deploy de preview com HTTPS e origem exata, repita testes reais e confirme `/api/v1/health`, `/api/v1/me`, login, rotas diretas, erros, restauração de sessão e logout. Inspecione Set-Cookie no navegador sem copiar valores. Nunca publique produção sem homologação. Não foi realizado deploy nesta entrega. A CSP deve ser revista antes de permitir mídia externa, analytics ou PWA de etapas futuras.

## 7. Manutenção e continuidade

Faça backups pelo Supabase conforme seu plano e exporte migrations; valide restauração em ambiente separado antes de alterações destrutivas. Mantenha versões e lockfile em Git; rotacione credenciais se expostas. O ZIP não inclui `.git`, arquivo `.env` preenchido, dados de clientes nem código do FixFlowOS. `src/` interface, `shared/` contratos e matriz, `server/` autorização e API, `api/` adaptador Vercel, `supabase/` migrations, bootstrap e testes, `tests/` testes Node, `scripts/` ambiente local. As tabelas e os módulos das etapas 02–08 permanecem nos documentos normativos, não foram removidos nem antecipados.


## Atualização RC4 (27/11/2026) — prioridade sobre instruções antigas

Preservar a base, dados, permissões, identidade, cache e requisitos existentes. A solicitação integral está em `referencias/REVISAO_CORRECOES_RC4.txt`; a matriz e os limites em `docs/REVISAO_RC4.md`. 001–027 já identificadas no BarberOS remoto, 028 aplicada diretamente e verificada; 029–031 aguardam validação isolada, não aplicar em produção. Consulte `ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt`, não repita SQL instalado. RC4 é uma candidata, não versão comercial.


## RC5 — 27/11/2026

ATUALIZAÇÃO RC5 (prevalece sobre instruções antigas): extrair em pasta nova; preservar .env.local fora do ZIP. Node 22.16+. npm.cmd install, npm.cmd test, npm.cmd run lint, npm.cmd run typecheck, npm.cmd run build, npm.cmd audit, npm.cmd run verify:env. Para a RC5 completa, testar/aplicar 033 e 034 em ambiente isolado antes de rodar npm.cmd run dev. No projeto conectado 001–032 presentes, NÃO repetir. Leia ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt. Não executar SQL financeiro no banco em uso sem homologação. Veja docs/REVISAO_RC5.md.


## RC6 — 27/11/2026

## Atualização RC6 — leia antes de executar SQL

Esta seção prevalece sobre instruções históricas anteriores. Extraia em nova pasta, copie .env.local e, se disponível, package-lock.json da instalação correspondente. Execute npm.cmd install, npm.cmd test, npm.cmd run lint, npm.cmd run typecheck, npm.cmd run build e npm.cmd run verify:env. Banco conectado: 001–035 já instaladas. Consulte ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt. 036–039 exigem homologação isolada antes da aplicação ao banco em uso; em banco novo, use a sequência oficial 001–039. Depois, npm.cmd run dev. Não exponha credenciais. RC6 não é produção.


## RC7 — 27/11/2026

## Atualização RC7 — instruções atuais (prevalecem sobre instruções históricas)

Extraia em pasta nova, copie .env.local do ambiente correspondente e, se existir, package-lock.json da instalação anterior. Execute npm.cmd install, npm.cmd test, npm.cmd run lint, npm.cmd run typecheck, npm.cmd run build e npm.cmd run verify:env. Consulte ATUALIZACAO_SUPABASE/00_LEIA_PRIMEIRO.txt: 001–040 não devem ser repetidas no banco conectado; 041 é a única pendente, valide em banco isolado. Inicie com npm.cmd run dev após aplicar no ambiente de homologação. Os novos controles manuais não estarão disponíveis sem 041. Não utilize dinheiro real até homologar. Nenhuma credencial está no pacote.

</details>

</details>

</details>


## RC12.1 — atualização de estabilização

Consulte `docs/REVISAO_RC121.md` e `docs/REQUISITOS_RC121.md` para o estado real, limitações e checklist. Migrations 049/050 já aplicadas no BarberOS conectado; 051–053 pendentes de homologação (guia `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`). Versão 1.0.0-rc.12.1; não liberada para produção. Manual PDF anterior mantido como referência histórica.

</details>

</details>
