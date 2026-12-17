# BarberOS V1.0 RC16.1

Sistema de gestão de barbearias. RC16.1 é uma candidata à homologação (não uma aprovação comercial).

## Validação local

Requisitos: Node.js 22.16 ou superior da linha 22 e npm. Instale com `npm ci`.

- `npm run check`: lint, tipos, testes Node e build.
- `npm run test:sql`: banco descartável e testes HTTP isolados.
- `npm run test:rc161`: regressões da versão em Chromium com dados sintéticos.
- `npm audit`: verificação de dependências.
- `npm run dev`: desenvolvimento local; configure as variáveis de ambiente no servidor a partir de `.env.example`.

O build gera a API e a aplicação Vite. O site comercial permanece na raiz e as rotas internas utilizam a SPA.

## Atualização

A RC16.1 introduz duas migrations incrementais, para revogação de sessões e validação de descontos. A primeira exige novo login geral. Confira o catálogo e o histórico antes de aplicar. Preserve o histórico real do banco: não reaplique arquivos históricos ou incrementais já executados. Os arquivos de 13/12 já presentes no repositório substituem as quatro versões equivalentes de 11/12 no pacote e preservam a correção jurídica existente. Os arquivos SQL restaurados servem para reconstrução em ambiente descartável, não representam uma autorização para aplicá-los ao banco existente.

Não use dados reais em testes automatizados. Mantenha credenciais exclusivamente nas variáveis de ambiente e documentos operacionais privados fora deste repositório público. Os relatórios internos e o checklist completo são distribuídos separadamente.

O manifesto lista os arquivos de código, configuração e testes desta versão. A publicação e a aprovação comercial devem ser verificadas de forma independente.
