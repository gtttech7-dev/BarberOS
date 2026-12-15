# BarberOS RC15.1 — candidata corretiva (15/12/2026)

**Estado: entrega parcial de desenvolvimento, não homologada para produção.** Não aplicar a migration nem publicar esta candidata antes de concluir a matriz comercial. A solicitação autorizou a atualização hospedada se possível; a falta de build e de validação financeira completa impede uma publicação responsável. Base exclusiva: `BarberOS_V1.0_RC15_CACHE_2GB_CANDIDATA(1).zip`. Framework, dependências, arquitetura, temas, criptografia, cache e isolamento existentes mantidos; não há integração de WhatsApp oficial nova.

## Alterações e limites

| Falha | Alterações implementadas | Validação restante |
|---|---|---|
| F01 | Reinicialização do formulário de plano após salvar e cancelar, chave de edição/criação separada. | Criação consecutiva e cancelamento em navegador. |
| F02 | Ação distinta de cancelamento de venda de produtos no histórico; migration usa bloqueio da unidade, estorno das parcelas vigentes pelo fluxo original, restauração dos itens, verificação da comissão líquida, motivo obrigatório e auditoria. Mantém fechamento anterior; se caixa atual não permitir devolução, aborta transação. | Casos pagos, parciais, pendentes, estorno prévio, descontos, concorrência, caixa, recibos e relatórios. Cancelamento integral de checkout com atendimento vinculado e seus benefícios não está concluído; a interface informa que somente os produtos são cancelados. A exclusão de itens cancelados de todos os indicadores de custo/quantidade e ranking ainda precisa ser completada. |
| F03 | Mantém serviços compatíveis na troca de profissional, solicita confirmação para remover os incompatíveis, recalcula valor, duração e horário. Também preserva seleção na conclusão da fila. | Fluxo completo em navegador. |
| F04 | Campo de tolerância de falta (0–120 min, padrão 0), bloqueio antecipado no backend e confirmação de início/conclusão mais de 15 min antes. Mantém timestamps previstos e reais existentes. | Conferir transições, fila/atendimento rápido, diferenças entre relatório por data prevista e real, fuso e configuração. |
| F05 | Seleção de cobertura de plano pago no PDV, cálculo da cobertura por serviços/limites/horário, reativação controlada da função integrada existente, vínculo e comissão pelo fluxo SQL existente, exposição da cobertura em recibo. Manual permanece. | O teste aritmético de R$60 + R$15 + R$40 menos R$60 resulta em R$55. Ainda não comprova o lançamento SQL de um benefício. Testar integral/parcial, consumos e reversões, evitar dupla receita, concluir integração na fila e demais atendimentos; cancelamento/reversão de atendimento com benefícios pendente. |
| F06 | Total do dia inclui faltas e cancelamentos; breakdown explícito de pendentes, cancelados e faltas. | Conferir números entre agenda, dashboard e relatórios, inclusive data real. |
| F07 | Carrinho e solicitação pendente preservados somente em memória, separados por conta/organização/unidade; descartados ao sair ou perder autorização definitiva. Em resposta incerta, consulta RPC por ID/ator e reaproveita payload original com idempotência. Contexto jurídico consolidado por padrão em produção; negação jurídica ainda exige verificação. | Logs históricos não comprovaram a causa exata da interrupção. Possível causa encontrada no código: recarga de estado jurídico desmonta a tela. Reproduzir interrupção de Pix+dinheiro, resultado incerto, sessão revogada e mudança jurídica. Rascunho em memória não sobrevive a fechar/atualizar totalmente a aba. |
| F08 | Interseção do expediente da unidade e jornada profissional no SQL de disponibilidade, preservando bloqueios e exceções explícitas. | Testar reservas internas/públicas e jornada com exceções, folgas, férias, início/fim do expediente. |
| F09 | Consultas de horários estritas por identidade/revisão; respostas antigas descartadas, confirmação bloqueada enquanto consultando ou em erro. | Troca rápida de datas, serviços e profissionais no navegador. |

## Testes efetivamente executados

- Baseline Node do ZIP: 268/268. Após alterações: 274/274 (6 novos testes unitários em `tests/unit/rc151-regression.test.ts`); 0 falhas.
- Transpilação sintática com TypeScript global dos 19 arquivos TS/TSX modificados/adicionados: 19/19, zero diagnósticos sintáticos. Não substitui checagem semântica.
- `npm run build`: **não concluído**; dependências não instaladas. `npm ci` offline falhou (`ENOTCACHED`), tentativa online também falhou. TypeScript: TS2688 para `node` e `vite/client`. `verify:deploy` executou antes do erro.
- `npm run test:sql`: **não executou a suíte**; dependência `@electric-sql/pglite` indisponível (`ERR_MODULE_NOT_FOUND`).
- Supabase real: migration semanticamente equivalente à candidata (comentários e NOTIFY final omitidos), executada dentro de BEGIN/ROLLBACK; uma sessão de proprietário apta consultou catalog, checkout_history e status para ID inexistente; as novas funções privadas não concedem EXECUTE a anon. Rollback verificado por nova consulta: as funções e a coluna de tolerância não existem. Antes/depois: 5 unidades, 67 agendamentos, 32 vendas, 70 recebimentos. Nenhuma alteração definitiva. Isso não testou cancelamento real nem uso de benefício.
- Navegador/Playwright, build Vercel, análise completa de tipos, lint completo e matriz SQL comercial: não aprovados por falta de execução. Não declarar homologação comercial.

## Supabase, GitHub e Vercel

A inspeção da produção confirmou as quatro migrations RC15 já instaladas (versões reais 20261213154041, 20261213154142, 20261213154206, 20261213154228). O fix jurídico 20261213152637 está instalado. Não reaplicar os quatro arquivos do ZIP de 11/12, cujos timestamps são diferentes. O histórico do GitHub main conferido é `d0b5c2d2c98f09738b22c05f069fd04f85b75549`. Os arquivos históricos do ZIP não foram alterados. A migration nova fica deliberadamente em `supabase/rc151-pendente/rc151_commercial_repairs.sql`, fora de execução automática. Não houve commit remoto, alteração persistente no banco ou deploy nesta atualização. A consulta direta do domínio Vercel retornou 404 pela integração; publicação anterior permanece sem intervenção. Não foi realizado backup integral restaurável do banco.

## Variáveis de ambiente

Nenhuma variável nova obrigatória. Preserve SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_ADMIN_KEY, BOOKING_SECRET, APP_ORIGIN e as RC15_* previamente configuradas. A RC15_CONTEXT_RPC passa a default 1 em produção Vercel quando ausente (somente com a RPC já instalada); 0 explícito mantém caminho anterior. Não trocar ou divulgar segredos. RC15_CACHE_SECRET e RC15_LOGIN_RATE_LIMIT continuam com a semântica original. `.env.example` permanece com placeholders.

## Arquivos alterados/adicionados em relação ao ZIP fornecido

- `package-lock.json`
- `package.json`
- `server/features/commands.ts`
- `server/http/router.ts`
- `server/integrations/supabase.ts`
- `shared/dashboard.ts`
- `shared/operational.ts`
- `shared/rc151.ts`
- `shared/receipt-document.ts`
- `src/features/auth/session.tsx`
- `src/features/management/Club.tsx`
- `src/features/management/HomeDashboard.tsx`
- `src/features/management/Operations.tsx`
- `src/features/management/POS.tsx`
- `src/features/management/Privacy.tsx`
- `src/features/management/PublicBooking.tsx`
- `src/features/management/QueueFinish.tsx`
- `src/features/management/ReceiptActions.tsx`
- `src/features/management/common.tsx`
- `src/lib/pos-draft.ts`
- `supabase/rc151-pendente/rc151_commercial_repairs.sql`
- `tests/unit/rc151-regression.test.ts`
- `ENTREGA_RC15_1.md` (este relatório)
- `ATUALIZAR_RC15_1.md` (guia de validação e atualização)
- `RELEASE_RC15_1.json` (estado desta candidata)
- `MANIFEST_SHA256.txt` (recalculado)
