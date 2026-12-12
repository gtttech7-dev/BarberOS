# BarberOS RC13 Preview — publicação limpa no Vercel

Esta entrega foi feita a partir do ZIP enviado pelo proprietário (que já contém RC13 Preview, apesar do nome RC12.3). Preserva código funcional, migrations existentes, nomes e caminhos dos 90 documentos selecionados anteriormente. Não execute migrations novamente no banco já utilizado. Guarde o ZIP original para histórico e para seu `.env.local` privado.

## 1. GitHub

Crie ou reutilize um repositório privado. Não exclua o repositório/deploy anterior antes de validar o novo. Extraia o ZIP e envie o **conteúdo da pasta interna**, não a pasta externa nem o ZIP. A raiz do repositório deve conter `package.json`, `package-lock.json`, `.gitignore`, `vercel.json`, `tsconfig.server.json`, `api/handler.js`, `src/`, `server/` e os demais arquivos. Não existe mais `api/[...path].ts`.

No upload web, faça um lote por pasta (docs contém 90 arquivos), e outro para os arquivos soltos. Nunca envie `.env.local`, `node_modules`, `dist`, `server-build` ou `.vercel`. Confira se o arquivo oculto `.gitignore` foi enviado. Se usa Git instalado, a opção abaixo envia todos os arquivos em um único commit, sem limite de 100 arquivos do navegador. Execute na pasta interna, em um repositório novo e vazio; substitua URL pela do seu novo repositório:

```powershell
git init
git branch -M main
git add .
git status
git commit -m "BarberOS RC13 - publicacao Vercel corrigida"
git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
git push -u origin main
```

## 2. Vercel

Importe a branch main, Framework Vite, Root Directory `./`, Node 22.x, Install Command `npm ci`, Build Command `npm run build`, Output Directory `dist`. Use Production nas cinco variáveis abaixo; valores secretos devem ser cadastrados diretamente no painel, nunca no GitHub. Copie as chaves e o segredo existentes do `.env.local` ORIGINAL, fora deste ZIP. Não acrescente `VITE_`.

| Nome | Valor |
|---|---|
| SUPABASE_URL | https://zjlvnsvhwrnixhmuvvau.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | Chave publishable (sb_publishable_) ou anon JWT do mesmo projeto |
| SUPABASE_ADMIN_KEY | Chave secret (sb_secret_) ou service_role JWT do mesmo projeto |
| BOOKING_SECRET | Segredo original com pelo menos 32 caracteres |
| APP_ORIGIN | auto |

`APP_ORIGIN=auto` é uma opção introduzida nesta entrega: utiliza apenas a variável confiável VERCEL_PROJECT_PRODUCTION_URL em produção (VERCEL_URL em preview), nunca o Host ou Origin enviado pelo visitante. Mantenha habilitada a exposição das System Environment Variables do Vercel. Se o domínio usado não for o domínio de produção escolhido pelo Vercel, configure explicitamente `APP_ORIGIN=https://seu-dominio-real.vercel.app` sem aspas ou caminhos. Redeploy após qualquer alteração de variáveis. A proteção de origem, cookies HttpOnly e validação de sessão continuam ativas.

O build agora valida formato das cinco variáveis quando VERCEL=1. Se uma estiver faltando ou no formato incorreto, o build falha com o nome da variável, sem revelar valores. Isso não comprova conectividade ou validade das credenciais no Supabase. A compilação do servidor é feita antes do Vite; `server-build` é gerado pelo build e não deve ser versionado.

## 3. Testes pós-deploy

Substitua DOMINIO pelo domínio real. Não utilize o domínio de um projeto excluído.

1. `https://DOMINIO/api/v1/health` deve retornar 200 com `status: ok` e release `1.0.0-rc.13-preview`.
2. `https://DOMINIO/api/v1/ready` deve retornar 200, `configuration: basic-valid` e `origin` igual ao domínio de acesso. Este teste valida formato da configuração básica; não consulta o banco.
3. `https://DOMINIO/api/v1/legal/public` deve retornar JSON com os dados legais públicos existentes do Supabase.
4. Abra `https://DOMINIO/login` em janela anônima. Sem cookies, `POST /api/v1/auth/session` deve retornar 401 (normal, não autenticado), e o formulário de login deve aparecer. Teste login com a conta existente. Valide isolamento entre organizações, agenda, exceções, vendas, financeiro e logout antes de comercializar.
5. Se a rota de saúde falhar, teste `/api/handler?barberos_route=health`. Se a direta funcionar e a outra não, revise o roteamento no Vercel. Se a sessão retornar 503, abra F12 > Network > session > Response; a nova interface também mostra os códigos CONFIGURATION, UPSTREAM, DATABASE_VERSION ou ADMIN_CONFIG quando disponíveis. Nos Runtime Logs, procure `barberos_api_error` e o request_id (sem chaves ou tokens).

Se os links de confirmação/recuperação de senha utilizarem a URL antiga, atualize Site URL e Redirect URLs no Supabase Auth para o domínio de produção autorizado. Não altere RLS, chaves ou migrations como tentativa de resolver problemas de roteamento. O plano Hobby do Vercel não é destinado a uso comercial; revise o plano antes de vender.

## 4. Validação realizada nesta entrega

- Node 22.16.0: typecheck, ESLint, compilação JavaScript do backend aprovados.
- 202 testes automatizados aprovados (195 anteriores + 7 de configuração/deploy).
- Teste HTTP local da função compilada: health/ready 200, sessão sem cookie 401, origem externa 403, rota inválida 404, chave ausente 503 com diagnóstico.
- Preflight Vercel simulado: configuração de formato válido aceita, chave pública inválida bloqueada.
- O build Vite completo não pôde ser concluído neste ambiente Linux: o ZIP de entrada continha node_modules Windows e a rede não resolve registry.npmjs.org para instalar dependências Linux. O lockfile inclui as dependências nativas Linux; Vercel deve instalá-las com npm ci. Nenhuma dependência foi alterada.
- Não foi realizado deploy real, teste com Supabase real, npm audit atualizado ou homologação comercial nesta entrega. Não há garantia de zero erros em produção.
- Os 90 documentos mantidos têm nomes/caminhos e bytes originais. Evidências antigas de documentação omitidas; alguns links históricos podem não estar presentes. O ZIP original preserva o histórico integral.
