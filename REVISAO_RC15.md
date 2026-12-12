# Revisão da candidata RC15

> Revisão de cache ampliado: leia `docs/RC15/REVISAO_CACHE_2GB.md` antes de instalar ou publicar. As evidências originais são históricas.

Esta candidata reúne o código completo da atualização, os testes reproduzíveis e as quatro migrations aditivas. A branch RC15 foi preparada localmente; o envio ao GitHub e a criação do PR foram bloqueados pela revisão automática. O próximo envio depende de autorização específica do responsável para o conteúdo e repositório. A produção e o banco hospedado continuam na versão anterior até a aprovação final solicitada no escopo.

## Como testar

Use Node.js 22.16 ou superior dentro da linha 22. Execute `npm ci` e `npm run check`. Para abrir a demonstração local, execute `npm run demo:rc15` e acesse o endereço exibido no terminal. As contas fictícias e os limites da demonstração estão em `COMECE_AQUI_RC15.txt`. A demo usa interface, BFF e SQL do projeto, com transporte de autenticação simulado e banco descartável; não altera a instalação hospedada.

As rotinas de navegador exigem build prévio (`npm run build`) e um executável Chromium compatível. Os scripts ficam em `tests/browser`; o harness de banco fica em `tests/isolated-db`. O teste principal usa o build de produção e os headers de `vercel.json`. O runner usa os argumentos padrão do Playwright, sem importar argumentos específicos de Lambda.

## Comportamento entregue

- Corrige a falha reproduzida da agenda ao receber timestamp numérico e adiciona recuperação de erros de rota e importação.
- Acrescenta cache privado seletivo em IndexedDB/AES-GCM, autorizado online por tempo curto, com isolamento por conta/contexto, consentimento opcional por dispositivo, limites, invalidação e cancelamento seguro das leituras obsoletas.
- Mantém confirmações comerciais no servidor, RLS, cookies HttpOnly e Supabase como fonte oficial. Não permite agendamento, pagamento ou outra transação offline.
- Consolida contexto/autorização jurídica e exige três manifestações obrigatórias separadas, inicialmente desmarcadas. Marketing e persistência privada continuam opcionais.
- Inclui checklist inicial, modelos editáveis de WhatsApp com envio manual, fechamento diário, previsão, mapa de demanda, ajuda local e quatro atalhos móveis personalizáveis.
- Pagina clientes e histórico de estoque, preserva notas e histórico nas alterações de estado e padroniza datas brasileiras.

## Validação local concluída

| Conjunto | Resultado |
| --- | ---: |
| Testes Node, além de lint/TypeScript/build | 259/259 |
| Cenários SQL no PostgreSQL 19.0 | 49/49 |
| Os mesmos cenários SQL no PostgreSQL 17.5 | 49/49 |
| Rotina principal da interface/BFF | 12/12 |
| Acesso, documentos e troca de contas | 13/13 |
| IndexedDB/WebCrypto | 17/17 |
| Recuperação e Service Worker | 13/13 |
| Datas e acessibilidade | 5/5 |
| Cancelamento de leituras no navegador | 4/4 |
| BFF HTTP | 10/10 |

Não somar essas linhas como se fossem cenários independentes de uma única suíte. Supabase Auth hospedado, SMTP, CDN, Safari e aparelhos físicos não foram homologados por essa execução. Não há declaração de capacidade comercial nem de economia mensal baseada em testes locais.

## Quatro migrations novas

Aplicar somente em uma janela coordenada e aprovada, na ordem:

1. `20261211010000_rc15_security_cache.sql`
2. `20261211020000_rc15_commercial.sql`
3. `20261211030000_rc15_experience.sql`
4. `20261211040000_rc15_customer_pages.sql`

A primeira migration também exige documentos jurídicos para clientes antigos. Preparar identidade/textos verdadeiros, backup restaurável, configuração e código da RC15 antes da janela. Não reaplicar listas históricas de SQL. Rollback do código não apaga migrations aditivas, dados, RLS ou aceites. O guia completo de instalação, atualização e rollback acompanha o ZIP.

## Onde estão os relatórios e as evidências

O ZIP de entrega contém a documentação completa em `docs/RC15`, incluindo matriz de armazenamento por módulo, medições, JSON, capturas e auditoria de leitura. A revisão automática bloqueou o envio de uma captura, de um lote de evidências internas e depois da seleção restrita a código/testes/instruções. Nenhum commit RC15, branch remota RC15 ou PR foi criado. Uma revisão local não encontrou credenciais reais ou registros pessoais de produção nos fontes, testes, migrations e scripts; isso não revogou o bloqueio automático. A entrega pelo ZIP permite que o responsável revise o resultado antes de autorizar o envio.

O ZIP não retira código necessário para instalar, compilar ou testar a aplicação. A documentação histórica foi preservada; as instruções desta candidata têm precedência. O envio solicitado para uma futura autorização será o código e os testes para `gtttech7-dev/BarberOS`, na branch `feature/rc15-commercial-smart-cache`, com PR em rascunho para `main`. Isso não autoriza merge, deploy ou migrations de produção.
