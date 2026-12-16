# Site Comercial integrado ao BarberOS — candidata RC15.2

## O que foi criado

- Landing dinâmica na rota `/` do **mesmo** projeto Vercel e mesmo repositório, sem alterar as rotas `/login`, `/admin`, `/app`, `/b/:slug` e `/reserva/:token`.
- HTML renderizado no servidor com título, descrição, texto de recursos, ofertas, dúvidas, dados estruturados JSON-LD e link canônico, sem depender de JavaScript para ser lido por buscadores.
- Temas Sistema (padrão), Claro e Escuro, com CSS isolado do painel das barbearias.
- Simulador por profissionais e período, regra de adicionais progressivos, desconto percentual ou total fixo por prazo, economia numérica real, contato por WhatsApp.
- Contato padrão configurado para `+55 64 99294-1121`. Teste: **3 dias mediante ativação manual**. Não há envio automático de mensagens.
- Área `Super Admin > Site e vendas` para editar preços, regras, marca, texto, cores, logo, favicon, SEO, seções, ordem das seções, lista de funcionalidades, perguntas e respostas, galeria, depoimentos e mensagens do WhatsApp.
- Central de interessados com consentimento explícito, registro privado, status e anotações; abrir o WhatsApp não prova que uma mensagem foi enviada.
- Upload de PNG/JPEG/WebP (até 4 MB) e MP4/WebM (até 25 MB) usando URL assinada do Supabase Storage; links de YouTube permitidos. O bucket publica apenas arquivos deliberadamente destinados ao marketing.
- Links opcionais de pagamento Stripe, **desativados por padrão**, com conferência de número de profissionais, prazo e valor total; contratação e liberação de acesso continuam manuais.
- Rascunho, prévia restrita, publicação, histórico de versões e restauração de configuração antiga como rascunho.

## Arquitetura

- `shared/marketing.ts`: fonte da configuração inicial, cálculo comercial em centavos, validação e geração dos links.
- `server/features/marketing.ts`: dados públicos, HTML com SEO, controles privados do Super Admin, leads, upload assinado e versões.
- `server/http/router.ts`: rotas públicas `marketing/page`, `marketing/public`, `marketing/sitemap`, `marketing/robots` e rotas POST de `marketing/admin`, `marketing/lead`.
- `src/features/management/MarketingAdmin.tsx`: painel de edição (sem campo de código livre).
- `public/marketing.css` e `public/marketing-client.js`: interface pública sem carregar React ou dependências do Super Admin.
- `supabase/migrations/20261216100000_marketing_site.sql`: tabelas próprias com RLS, bucket e semente inicial. **Não modifica contratos, barbearias ou tabelas financeiras.**

## Pré-requisitos antes de publicar

1. Faça um backup restaurável do banco existente. Confirme que o repositório continua na RC15.1 e que a Vercel usa a mesma main/projeto.
2. Faça o build e os testes do projeto com Node 22.16+ (`npm ci`, `npm run typecheck`, `npm test`, `npm run build`). O ambiente local de preparação atual teve falha no download npm: não considerar build homologado se não passar.
3. Inspecione a nova migration. Aplique apenas a migration **nova** de Site Comercial, não repita migrations antigas. Confira a criação de `marketing_site`, `marketing_leads`, `marketing_revisions` e do bucket `barberos-marketing`.
4. Confira permissões: tabelas com RLS habilitado, sem acesso de `anon` ou `authenticated`. Rotas de administração devem exigir cookie de sessão, contexto de Super Admin e aceite jurídico vigente.
5. Publique o código no mesmo repositório e projeto Vercel após teste em branch de preview. Configure APP_ORIGIN para o domínio de produção correto; preserve todas as variáveis existentes, inclusive as chaves e segredos.
6. Teste a página inicial, login, agenda pública, editor de preços, publicação de conteúdo, upload de mídia, envio de lead fictício autorizado e backend de vendas. Não realize pagamentos reais nem envie mensagens durante o teste automático.
7. Para um domínio próprio, conecte DNS na Vercel e atualize APP_ORIGIN na Vercel; em seguida ajuste URL canônica no painel. Só editar o SEO não conecta o domínio.

## Atenção ao catálogo de contratos antigos

O cadastro `/admin/planos` existente continua atendendo contratos passados. O novo **catálogo comercial público** é administrado em `/admin/site-comercial`. O fluxo de novas contratações **ainda depende de lançamento manual de contrato no painel**; não há emissão automática de fatura, alteração automática dos limites do plano legado ou faturamento Stripe. Essa separação impede que a atualização afete clientes existentes sem autorização. Para automatizar novos contratos futuramente, planeje uma migration compatível e revise as regras de cobrança e de limites de profissional que já existem no banco.

## Testes disponíveis

`node --experimental-strip-types --test tests/unit/marketing.test.ts` — 10 cenários básicos de preços, descontos, SSR, segurança de saída, link WhatsApp, Stripe e leads.

## Status desta candidata

- O pacote local e o código novo foram preparados e testados com testes unitários específicos.
- Build integral e regressão de navegador **ainda não homologados**, devido à falha de download de dependências na sessão local.
- Migração não foi aplicada em produção nesta etapa de preparação.
- Publicação GitHub/Vercel não deve ser anunciada até passar o build de validação.
