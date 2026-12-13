# Banco isolado e transporte HTTP RC15

Este ambiente executa as migrations e as funções SQL reais do projeto em PostgreSQL embarcado por **PGlite 0.6.3**, com as extensões `btree_gist` e `pgcrypto` do mesmo pacote. A versão do motor retornada por `SELECT version()` é PostgreSQL 19.0; a produção auditada usa PostgreSQL 17.12. Também foram executados os mesmos 49 cenários em PGlite 0.3.16/PostgreSQL 17.5, com todas as migrations e extensões reais intactas; todos passaram. A diferença de patch para 17.12 ainda precisa ser considerada na homologação. O procedimento opcional está em `docs/RC15/COMPATIBILIDADE_POSTGRES.md`. Os resultados JSON registram a versão efetivamente executada. O banco existe apenas localmente, usa dados fictícios e é descartado ao encerrar o processo.

O servidor HTTP importa o `handle` de `server/http/router.ts`. Portanto, validações de rota, autorização, emissão de cookies HttpOnly e chamadas RPC passam pelo código da aplicação. As funções SQL são executadas com `SET LOCAL ROLE` e `request.jwt.claims`, inclusive nos testes de RLS e de permissões. O transporte Supabase Auth, os tokens e os schemas mínimos `auth`/`storage` são simulados. Nenhuma credencial real, servidor Supabase ou e-mail de verificação é utilizado.

## Executar

A dependência está fixada em `devDependencies` do projeto. Use o `npm ci` normal na raiz; não existe instalação secundária nem banco remoto a provisionar.

```sh
node tests/isolated-db/build.mjs
node tests/isolated-db/rc15-tests.mjs
node tests/isolated-db/http-smoke.mjs
```

O primeiro comando reconstrói as 62 migrations históricas até a RC14 e executa os três testes SQL históricos. O segundo aplica as migrations RC15 disponíveis sobre a baseline limpa e executa os 49 cenários SQL. O terceiro inicia o servidor como subprocesso e verifica o contrato HTTP, os cookies e os controles de teste.

Para uso pelo navegador:

```sh
node --experimental-strip-types tests/isolated-db/http-harness.mjs
```

O servidor escuta **somente em `127.0.0.1:8787`**. O frontend Vite deve usar `http://127.0.0.1:5173`, cuja configuração já encaminha `/api` à porta 8787. `BARBEROS_TEST_ORIGIN` permite outra origem HTTP em `localhost` ou `127.0.0.1` com porta explícita. Origens externas são rejeitadas. Em ambientes que isolam redes entre execuções, inicie navegador, Vite e harness como subprocessos do mesmo runner.

A inicialização reconstrói a baseline automaticamente se o dump local estiver ausente ou se os arquivos históricos/build tiverem mudado. `BARBEROS_TEST_API_PORT` altera a porta local da API. `BARBEROS_TEST_SOURCE_ROOT` e `BARBEROS_TEST_RELEASE=rc14` permitem carregar outro BFF local no benchmark, mantendo o schema sintético comum; os padrões usam a RC15 atual.

As migrations RC15 são sempre aplicadas novamente em cada banco novo. A pasta `output/` contém somente dados gerados e é ignorada pelo Git:

| Arquivo gerado | Conteúdo |
| --- | --- |
| `baseline.dump` | Schema histórico sintético, sem dados de produção |
| `baseline-manifest.json` | SHA-256 das fontes usadas na baseline |
| `baseline-results.json` | Aplicação de migrations e resultados históricos |
| `rc15-results.json` | Casos, resultados e agregados financeiros fictícios |
| `http-smoke-results.json` | Verificação do transporte HTTP |

## Contas fictícias

Todas usam a senha de teste **`TesteRC15!2026`**. Ela é exclusiva deste harness e não é uma credencial de produção.

| Login | Papel | Organização / unidades |
| --- | --- | --- |
| `owner-a@example.invalid` | Proprietário | Organização A, duas unidades |
| `manager-a@example.invalid` | Gerente | Organização A, unidade principal |
| `barber-a@example.invalid` | Barbeiro | Organização A, duas unidades com permissões diferentes |
| `reception-b@example.invalid` | Recepcionista | Organização B |
| `admin@example.invalid` | Super Admin | Administração da plataforma |
| `owner-b@example.invalid` | Proprietário | Organização B, unidade privada |

Há documentos jurídicos **fictícios** publicados, mas os usuários começam sem aceite para que a tela obrigatória seja exercitada. Esses documentos não são uma proposta jurídica para produção. Há clientes, agendamentos, atendimentos, vendas, recebimentos, estorno, despesas, caixa e movimentos de estoque sintéticos. As datas acompanham o dia da unidade em `America/Sao_Paulo`.

## Controles exclusivos do runner

Os controles são definidos apenas neste arquivo de teste, fora do router de produção. Não são importados pelo build do servidor da aplicação. `POST /__fixture/control` exige `Content-Type: application/json` e o cabeçalho **`x-barberos-fixture: local-test`**. Se houver `Origin`, ele deve coincidir com a origem local configurada.

| `action` | Parâmetros | Efeito somente local |
| --- | --- | --- |
| `reset_metrics` | nenhum | Zera contadores do transporte |
| `revoke_user` | `email` | Exclui sessões fictícias do usuário |
| `clear_acceptances` | nenhum | Remove aceites da fixture |
| `seed_benchmark_customers` | `count` de 1 a 1000 | Adiciona clientes fictícios determinísticos para comparar paginação |
| `set_role` | `email`, `role` | Altera papel para `owner`, `manager`, `barber` ou `receptionist` |
| `set_permission` | `email`, `permission`, `allowed`, `unit_id?` | Cria ou altera override; `allowed: null` remove |
| `set_org_status` | `email`, `status` | Define organização como `active` ou `suspended` |
| `set_member_status` | `email`, `status` | Define vínculo como `active` ou `suspended` |
| `publish_legal_revision` | `kind?` | Publica revisão fictícia de `terms`, `privacy` ou `cookies`, pelas RPCs reais do Super Admin sintético |

`GET /__fixture/health` identifica explicitamente a simulação. `GET /__fixture/metrics` retorna contagens de chamadas Auth, RPC, tabelas e rotas HTTP, sem tokens ou conteúdo de clientes. Também consulta `pg_database_size(current_database())` para medir o tamanho do banco sintético antes e depois da carga; essa sonda do observador fica fora dos contadores da aplicação. Esses números medem somente a execução local, não o consumo faturado de Supabase ou Vercel.

## Cobertura e limites

Os 49 cenários RC15 incluem autorização entre organizações/unidades, proprietário versus funcionário, bloqueio jurídico em RPC e RLS restritiva, versões e manifestações do aceite, configuração inicial do Super Admin, mudança de função, suspensão, revogação de sessão, login progressivo, idempotência de despesas, datas por timezone, pagamentos futuros, fechamento, previsão, demanda, paginação de estoque, privacidade do recibo, checklist e contexto do WhatsApp. Também verificam paginação real de clientes, busca literal, limite por página, separação das notas do detalhe e alteração idempotente de status preservando os campos.

A fixture financeira verifica, entre outros resultados conhecidos, R$ 150,00 de receita gerada no dia, R$ 40,00 pendentes, R$ 25,00 estornados e um caixa oficial de R$ 130,00 esperados contra R$ 129,00 contados. O caso de previsão tem R$ 60,00 previstos, R$ 10,00 já recebidos e R$ 50,00 restantes, com uma linha de serviço ausente identificada. Esses valores derivam exclusivamente dos registros fictícios definidos em `fixture.sql`.

Um recebimento antecipado é inserido como condição histórica sintética, porque o fluxo legado de gravação de recebimentos exige atendimento concluído. Esse cenário testa como a previsão interpreta um registro existente; não comprova a criação de antecipação pela interface atual.

PGlite executa SQL PostgreSQL real, mas usa uma conexão serializada neste harness. A reserva de login, replay e conflito são verificados sequencialmente; o teste não comprova comportamento sob concorrência de múltiplas conexões ou de múltiplas instâncias. A implementação usa bloqueios/advisory locks reais, cuja carga concorrente precisa de ambiente PostgreSQL próprio para medição.

Este ambiente também não comprova Supabase Auth hospedado, SMTP, recuperação de e-mail, Storage hospedado, latência de regiões, observabilidade Vercel, quotas ou restauração de produção. O teste histórico de reconciliação RC7 executa com zero checkouts na baseline; a execução sem erro não equivale a uma reconciliação de vendas reais. O dump gerado é uma baseline sintética, não um backup da produção.

## Comparação com a RC14 e repouso real

`tests/browser/rc15-benchmark.mjs` compara as fontes locais de cada release usando 102 clientes fictícios na unidade principal e o mesmo schema local. Além do tráfego e dos tempos, registra os contadores existentes de leitura do cache persistente e os bytes contabilizados pelo limite da aplicação. Acertos de RAM não consultam o IndexedDB e não entram nessa taxa; nenhuma sondagem significa percentual indisponível, e não 100%. `tests/browser/rc15-idle.mjs` observa 30 minutos reais, com checkpoints a cada 5 minutos, duas abas desktop e um perfil mobile separado por release. Ambos exigem `RC14_ROOT` apontando para as fontes reconciliadas do commit `05aad95fc5abdf20cc4d64855ae8171dce3546e1`. Se o Chromium padrão do Playwright não estiver instalado, `RC15_CHROMIUM_MODULE` pode indicar o módulo local do `@sparticuz/chromium`; o runner remove `--disable-web-security`. O navegador e o BFF/Vite são subprocessos do mesmo runner. As evidências ficam em `docs/RC15/evidence/`. O repouso não usa relógio acelerado e leva 30 minutos além da preparação.

```sh
RC14_ROOT=/caminho/local/rc14-producao node tests/browser/rc15-benchmark.mjs
RC14_ROOT=/caminho/local/rc14-producao node tests/browser/rc15-idle.mjs
```

`audit-grants.mjs` produz um catálogo local de funções e um grafo conservador de chamadas qualificadas. É apoio à revisão de grants; não prova que uma condição de autorização domine todos os caminhos de execução.
