# BarberOS — RC13 Preview | Estabilização parcial

**Não publicar em produção.** Base exclusiva: RC12.3 Correções Pontuais fornecida. Nenhum arquivo original removido. Dashboard principal preservado byte a byte. Nenhuma operação de escrita executada no Supabase. Não é uma versão final homologada.

## Entrega implementada no código
- Configurações > Exceções de funcionamento, acesso do proprietário; unidade pelo seletor existente; datas, intervalos, fechamento total ou parcial, profissionais selecionados, recorrência anual, mensagem padrão/personalizada e publicação independente do bloqueio.
- Listagem por período, edição, cancelamento e exclusão futura condicionada à ausência de histórico (validação proposta no banco).
- Prévia dos atendimentos afetados e confirmação em segundo clique; divergência de IDs na gravação exige nova confirmação. Nenhum atendimento apagado ou cancelado automaticamente.
- Comunicado público por data/unidade selecionada, sem exposição de motivo interno ou identificadores de profissionais.
- Proposta SQL com tabela privada, RLS, RPCs com grants restritos, escopo por proprietário/unidade, verificação de profissionais vinculados, bloqueio na função de disponibilidade e trigger de agendamento para impedir bypass por inserções ou reagendamentos diretos. Trava transacional de unidade para coordenar gravação de exceções e reservas. Mantém a restrição GiST anterior para conflito entre reservas.
- Horários especiais substituem o expediente padrão da unidade somente para profissionais sem jornada explícita. Jornadas e intervalos individuais continuam respeitados. Exceções simultâneas são cumulativas; qualquer bloqueio prevalece. Horários por dia se repetem dentro do intervalo de datas; não há janela noturna atravessando meia-noite (divida em duas exceções). Recorrência anual por mês/dia; 29/02 isolado só ocorre em ano bissexto. Calendário em lista filtrável, não grade mensal. Descrição pública e mensagem são um único campo. Não há registro individual imutável de versões anteriores das exceções; há eventos de auditoria propostos. A interface pública consulta a data na navegação, não atualiza automaticamente durante longa permanência na página.
- Nenhuma alteração de cálculos financeiros, permissões existentes, histórico, checkout ou dashboard.

## Resultados executados
| Verificação | Resultado |
|---|---|
| npm test, RC12.3 original | 178/178 |
| npm test, RC13 preview | 195/195 (17 novos testes de API com transporte simulado: escopo, papel, RPC, data/slug, chave do servidor e rate limit) |
| Transpilação sintática TypeScript de 7 arquivos alterados | 0 diagnósticos; NÃO equivale a typecheck completo |
| npm ci --offline | Falhou: dependências não disponíveis em cache |
| Acesso ao registry npm | Falhou: DNS indisponível |
| npm run lint | Não executou ESLint: binário indisponível |
| npm run typecheck | Falhou na resolução de tipos node e vite/client |
| npm run build | Não chegou ao Vite: falha na resolução de tipos |
| npm audit --omit=dev | Falhou: DNS indisponível |
| npm run test:rls | Não executou SQL: BARBEROS_TEST_DATABASE_URL ausente e psql indisponível |
| Consulta remota ao projeto ativo candidato | Timeout; identidade do projeto e esquema não confirmados |
| SQL novo / UI no navegador / concorrência real | NÃO executados |

Os testes originais abrangem lógica operacional, financeira, navegação e APIs simuladas; não demonstram por si sós integridade do banco, segurança integral ou funcionamento no navegador. A revisão completa de todas as telas, cálculos e permissões não foi concluída. Não declarar correções financeiras não efetuadas.

## Banco e migrations
O pacote original relata em SQL_PENDENTES/00_LEIA_PRIMEIRO.txt que em 04/12/2026 duas migrations estavam pendentes: 20261204005800_rc123_staff_week.sql e 20261204005900_rc123_receipts.sql. O estado atual não foi revalidado. Não repetir às cegas. O projeto conectado ativo não se chama BarberOS, e a consulta de catálogo falhou. Nenhum backup foi confirmado. Nenhuma migration nova foi registrada ou aplicada. O SQL do recurso está deliberadamente fora de supabase/migrations e SQL_PENDENTES, em docs/SQL_EM_HOMOLOGACAO/excecoes_funcionamento.sql, como proposta a revisar após confirmar projeto/esquema/backup. Não executar em produção; instalação incompleta do SQL deixa o recurso indisponível e o backend antigo não garante o bloqueio.

## Instalação e homologação
1. Confirme a referência do projeto BarberOS pela configuração existente; não use FixFlowOS. Faça backup restaurável e clone o esquema em ambiente descartável autorizado.
2. Compare histórico e objetos reais das migrations 058/059 e aplique somente as comprovadamente faltantes em homologação. Revise as funções slot_state, effective_hours, appointments, grants e triggers. Valide a proposta SQL, promova-a a migration somente após revisão e teste.
3. Node 22.16, `npm ci`. Configure `.env.local` a partir de `.env.example`, somente com credenciais da homologação; não exponha chave secreta nem altere BOOKING_SECRET existente em produção.
4. Rode `npm run check`, `npm audit` e `npm run test:rls` com BARBEROS_TEST_DATABASE_URL de homologação. Execute `docs/SQL_EM_HOMOLOGACAO/teste_excecoes.sql` por psql no ambiente descartável. O teste SQL está preparado, mas não foi executado.
5. Rode `npm run dev` e teste a interface como proprietário, funcionário, visitante e super admin. Só publicar após validação de todos os fluxos e revisão de segurança. Consulte README original para configuração e deploy. Não instalar o frontend isoladamente em produção.

## Checklist obrigatório ainda pendente
- Fechamento total, horário parcial, um e vários profissionais, isolamento de unidade, mensagem pública e oculta, múltiplos dias, algumas horas, exceção com reservas existentes, tentativa por site e RPC direta, cancelamento/alteração, datas não afetadas. Validar também virada de ano, anos bissextos, conflito entre exceções, atendimento rápido/fila e extensão da duração.
- Teste simultâneo em duas sessões: reserva/reserva; reserva/exceção e reagendamento/exceção. Confirmar ausência de perda de atendimentos e que a janela de confirmação de conflitos funciona com concorrência. Testar com service_role e usuários de duas organizações de teste; confirmar RLS/grants e advisors.
- Conferir todas as telas em desktop/celular e ambos temas; fluxos de checkout, vendas mistas, pagamentos parciais, salários, comissões, estorno, estoque, relatórios e conciliação do caixa com dados fictícios; não editar histórico real.
- Confirmar build, lint, typecheck, auditoria e backup/restauração. Avaliar vulnerabilidades, dependências e desempenho. Verificar integração da RC12.3 com as migrations anteriores e pendentes.

**Avaliação:** protótipo funcional no código com testes de API simulados aprovados; bloqueio SQL, interface e build ainda não verificados. Não está pronto para comercialização ou homologação final.
