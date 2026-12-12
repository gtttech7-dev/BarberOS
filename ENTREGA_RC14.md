# BarberOS V1.0 RC14 — Performance, Economy & Security Update

**Candidata parcial de homologação — não publicar em produção.** Base RC13 + commit 80d6f7a0eb0e016d1b370d363e6edfd72ad695a7. Nenhuma migration RC14 foi aplicada remotamente.

## Implementação
- Cache RAM central limitado a 100 entradas/4 MiB de JSON estimado/512 KiB por entrada, LRU, expiração, deduplicação, invalidação seletiva e guarda de respostas antigas. Dados privados não persistem. Dados críticos sem TTL.
- IndexedDB exclusivo do catálogo publicado: 60 s, 16 entradas de até 128 KiB, revisão de invalidação e fallback online. Não é operação offline. SW original mantido.
- Sessão equilibrada 5 min, pausa em aba oculta/offline, cooldown de foco e reconexão, Web Locks/BroadcastChannel existentes, invalidação após negativas. Coordenação completa entre abas ainda não homologada.
- Agenda manual, indicação de última consulta e validações transacionais originais.
- RPC de contexto opcional RC14_CONTEXT_RPC=1, RLS e live_session preservadas, Auth verificado, perfil global Super Admin econômico/equilibrado/desempenho. SQL não homologado: supabase/rc14-pendente/001_contexto_consolidado.sql. Não ligar em produção.
- Upload público WebP adaptativo, metas logo 50 KB/capa 200 KB/galeria 100 KB, transparência e novos objetos com cache 7 dias. Metas não garantidas.
- Rate limit nativo HTTP 429 + Retry-After e contagem local; sem bloqueio progressivo customizado nem garantia de controle de Auth direto. Hook de verificação de senha depende de plano Teams/Enterprise: https://supabase.com/docs/guides/auth/auth-hooks/password-verification-hook.
- Deploy automático desabilitado somente na branch feature/rc14-performance-economy-security; ambiente Preview separado não verificado.

## Resultados
Produção consultada somente em leitura: 19.363.507 bytes de banco, 978.048 bytes de Storage, 83 tabelas públicas, 4 organizações, 4 barbearias, 15 usuários Auth, 44 agendamentos, 31 atendimentos, 350 auditorias, 40.713 execuções PostgREST acumuladas, 277.570,21 ms de execução acumulada. Não é egress mensal. GitHub reportou deploy do commit base com sucesso; Vercel não permitiu inspeção independente.

| Indicador | Antes | Depois | Redução |
|---|---:|---:|---:|
| Contexto proprietário, transporte simulado | 7 | 2 | 71,4% |
| Login, token + contexto (projeção) | 8 | 3 | 62,5% |
| Verificações periódicas/hora (uma aba, equilibrado) | 60 | 12 | 80% |
| Chamadas de contexto periódicas/hora, RPC ligada | 420 | 24 | 94,3% teórica |

As demais operações, latência, bytes e tráfego faturado não foram medidos. Projeção 8 h/dia × 22 dias/mês × 2/5/10 usuários: invocações periódicas por loja 4.224/10.560/21.120 vs 21.120/52.800/105.600; chamadas de contexto Supabase 8.448/21.120/42.240 vs 147.840/369.600/739.200. Multiplicar por 1/5/10/20/50/100 lojas; não é teste de carga. Crescimento D(t)=19,36 MB + N × g × t para t=1,6,12,24 meses; g não medido. Cenário ilustrativo 20 lojas × 3 MB/mês: 79,36/379,36/739,36/1459,36 MB. Capacidade real de Free/Pro indeterminada sem egress, CPU/RAM, concorrência e crescimento medidos. Free 500 MB; Pro 8 GB de disco incluído; conferir métricas e limites em https://supabase.com/pricing. Vercel Hobby não comercial; Pro US$20/mês, Supabase Pro a partir de US$25/mês. US$45/mês base ilustrativa, sem excedentes, impostos e assentos. Por 5/10/20/50/100 lojas: US$9/4,50/2,25/0,90/0,45. https://vercel.com/pricing.

## Testes e limites
Baseline 202 testes Node; candidata 218 testes aprovados (16 novos), TypeScript, ESLint e build backend aprovados. npm ci bloqueado por DNS/cache offline; dependências reutilizadas da base Windows, Vite build bloqueado por módulo nativo Rollup Linux ausente. Não executados: auditoria atual de dependências, desktop/mobile, IndexedDB real, SQL/RLS em banco separado, PWA, carga/concorrência reais. Testes de contexto com transporte simulado.
Não implementados: sincronização incremental ampla, paginação de todos os módulos, novos agregados de dashboard, CDN público, bloqueio progressivo atômico direto no Auth, MFA, monitoramento, backup integral. Não usar como versão comercial final.

## Atualização segura
1. Node 22.16+, npm ci, npm run lint, npm run typecheck, npm test, npm run build, npm audit em ambiente compatível. Variáveis privadas apenas em homologação, APP_ORIGIN exata local ou auto no Vercel; preserve BOOKING_SECRET.
2. Backup roles/schema/data + Storage + configurações fora do Git e teste de restauração. Não execute db push indiscriminadamente; histórico de migrations antigas diverge. As duas migrations históricas novas da RC13 já estavam aplicadas; não reaplicar. Guia: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore.
3. Só no banco isolado, homologar supabase/rc14-pendente/001_contexto_consolidado.sql, gerar versão real via CLI, testar RLS, todos os papéis, revogação, legais, troca de senha e edição exclusiva do perfil. Habilitar RC14_CONTEXT_RPC=1 apenas após SQL aprovado. Omitir para caminho anterior. Não conectar Preview à produção. Nenhum SQL RC14 aplicado em produção.
4. Antes de liberar, obter aprovação, validar backup restaurável e todos os testes restantes. Rollback: código 80d6f7a ou branch backup/pre-rc14-2026-12-09, desligar RC14_CONTEXT_RPC. Não remover objetos do banco sem procedimento homologado.

**Estado: candidata parcial, não aprovada para substituir produção.**
