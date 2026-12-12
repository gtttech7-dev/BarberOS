# Atualização RC12.3

Site público: abra Configurações → Site público; ações no cabeçalho. Em Fotos e galeria, use miniaturas, ajuste/substitua/remova e salve o rascunho. Em Novo funcionário, use Horários de trabalho, selecione dias e unidades e aplique os horários antes de salvar; seg–sex 08–18 sem intervalo é o padrão editável. No histórico de vendas, abra Comprovante para emitir o PDF com número curto. As novas rotinas exigem as migrations 058 e 059. O manual PDF anterior permanece histórico.

---

# Adendo RC12

Financeiro: consulte Contas a pagar e configure antecedência; despesas recorrentes ativas geram ocorrências pendentes ao proprietário consultar. Revise histórico antes da primeira geração. Pagamento da equipe possui total e confirmação. Relatórios e ranking contém pódio, lista e filtros; valores monetários exigem autorização. Use o guia SQL_PENDENTES antes da atualização.

# Atualização RC11 — guia de navegação

Agenda inclui Calendário, Atendimentos e Bloqueios. Relatórios inclui Histórico e Ranking. Configurações concentra preferências, privacidade e conta. Recebimentos no Financeiro. Editor Site público (owner), venda avulsa, pendências manuais e correção salarial exigem migrations 046–048 homologadas. O PDF anterior é histórico. Consulte README e docs/REVISAO_RC11.md.

# BarberOS | Manual da barbearia

Versão candidata 1.0 RC7 • 27/11/2026

Material de homologação. Os caminhos podem depender do cargo e dos módulos habilitados. Expediente padrão, grade configurável e histórico unificado estão instalados no banco conectado. O controle manual de benefícios depende da homologação e instalação da migration 041. Não use este material como manual comercial definitivo até concluir os testes.

## 1. Comece em poucos minutos

Entre com o e-mail e a senha fornecidos pelo administrador. Se houver documentos legais vigentes que exijam manifestação, leia os documentos e registre o aceite dos termos e a ciência das políticas. Se não concordar, use Recusar e sair; o canal de privacidade continua disponível quando configurado.

Na primeira configuração, cadastre os serviços, horários, profissionais e produtos necessários. Verifique os valores e as permissões. Use a unidade principal. Se você tiver outras unidades, solicite a habilitação ao administrador da plataforma.

## 2. Equipe, serviços e horários

No menu Equipe, abra Funcionários. Informe nome, e-mail, senha inicial e cargo. Revise as permissões antes de salvar. Não compartilhe senhas entre pessoas. Em Configurações, abra Serviços para informar nome, preço em reais e duração; Em Serviços, configure expediente da barbearia e, quando precisar, vínculos e jornadas individuais. O padrão é 08:00–18:00, 7 dias, sem intervalo; ajuste à realidade.

## 3. Agenda e atendimento

Abra Agenda e escolha a data e o profissional. Use Hoje para voltar à data atual. Na grade diária ou semanal, selecione um horário livre ou abra Novo agendamento. Escolha o horário disponível e o profissional. Serviço, nome e telefone são opcionais; sem serviço, a reserva usa a duração padrão de 30 minutos, ajustável. Confira e salve. Os filtros avançados permitem limitar os registros por status ou origem. O sistema deve confirmar a reserva antes de considerá-la registrada.

Para agendamentos online, compartilhe o endereço público publicado pelo administrador. O cliente seleciona serviços, profissional e horário, informa nome e telefone e recebe um link de gerenciamento. Não é preciso criar conta. O WhatsApp é opcional e manual.

Para atendimento presencial, use Atender agora ou adicione a pessoa à Fila de espera quando não houver horário imediato. Escolha o serviço e profissional; inicie o atendimento quando chegar a vez. Registre a conclusão e confira o pagamento. O cadastro do cliente não é obrigatório para atendimento quitado, mas é necessário identificar o responsável por uma dívida.

## 4. Vendas e pagamentos

Abra Vendas. Pesquise serviços ou produtos no catálogo, adicione ao carrinho e ajuste quantidades. Selecione o profissional responsável pelos serviços e produtos quando exigido. Para cobrar um atendimento existente, use a ação de pagamento na conclusão ou em Pendências. Não adicione novamente os mesmos serviços. Confira o saldo em aberto. Se houver desconto autorizado, informe o valor. Escolha cliente quando houver dívida.

No modo integral, selecione a forma de pagamento para preencher o total automaticamente. Escolha parcial ou pendente apenas quando houver saldo devedor; pagamento misto permite dividir valores. Em dinheiro, o campo recebido ajuda a conferir o troco; somente o valor efetivamente devido deve ser lançado como receita. Confirme uma única vez e aguarde a resposta do servidor. Em caso de falha, confira o histórico antes de repetir. Para recebimento posterior, procure o saldo em aberto na aba Pendências do financeiro. Use a opção de comprovante quando disponível; ela não emite nota fiscal.

A venda avulsa de serviços e produtos juntos deve ser conferida no histórico unificado de operações. Teste com dados fictícios antes de utilizar com clientes. Combos predefinidos, estornos parciais e reversões completas ainda não estão disponíveis de forma integral.

## 5. Caixa e estoque

O caixa simplificado registra recebimentos sem abrir uma gaveta fictícia. Use o financeiro para consultar os valores efetivamente recebidos. Se quiser controlar a gaveta, configure o caixa completo e abra a sessão com o saldo inicial. Registre suprimentos e sangrias, confira o dinheiro físico e feche a sessão. PIX e cartões são separados do dinheiro físico. Não lance o mesmo recebimento duas vezes.

Em Estoque, cadastre produtos, categorias, fornecedor, custo, preço e quantidade mínima. Registre entradas e saídas com motivo. As vendas baixam o estoque integrado. Confira movimentações e alertas. Transferências são destinadas a organizações com gestão multiunidade autorizada.

## 6. Comissões, financeiro e relacionamento

Em Comissões, consulte regras, valores gerados e repasses conforme suas permissões. Comissão pendente é diferente de comissão já paga. Em Financeiro, escolha o período e consulte receitas efetivas, despesas, contas a pagar e a receber. Não confunda faturamento com lucro nem com projeção.

Em Fidelidade, configure o programa, confira visitas e confirme recompensas elegíveis. Em Clube de assinaturas, cadastre planos, serviços cobertos, limites e vigência. Registre utilizações manualmente no clube, separadamente de qualquer cobrança. Reversões e regras avançadas ainda exigem validação e complementação nesta candidata. Use Recuperação para identificar clientes inativos que permitiram contato; mensagens são manuais. Avaliações existentes são preservadas. O novo editor de avaliações manuais ainda não está implementado.

## 7. Organize seu painel

Visão geral mostra informações de acordo com o cargo. Use as ações rápidas para abrir agenda, vendas, fila e clientes. No menu, pesquise por nome ou tarefa. A área de Todos os módulos agrupa funções autorizadas. Fixe ou retire atalhos e reordene pelos controles; retirar um atalho não desativa o módulo. Nas preferências do painel, ajuste os indicadores disponíveis. A autorização continua sendo definida pela barbearia, não pelos favoritos.

## 8. Aplicativo e privacidade

Em navegador compatível, use Instalar aplicativo ou Adicionar à tela inicial. No iPhone, use Safari, Compartilhar e Adicionar à Tela de Início. A instalação e as atualizações dependem do navegador e de HTTPS. Sem internet, não confirme operações financeiras ou reservas.

Na área Privacidade, consulte os documentos vigentes e envie solicitações de acesso, correção ou eliminação quando cabível. A eliminação não é automática. O canal externo de privacidade deve constar da política publicada. Para suporte operacional, utilize a opção de suporte pelo WhatsApp configurada pela plataforma. Nunca envie senhas, chaves ou dados de outros clientes.

## 9. Antes de atender clientes reais

Confirme em homologação o login, o aceite legal, o cadastro de equipe, a reserva sem conflito, a venda mista, o caixa, o estoque, os relatórios e o isolamento de dados. Esta edição não contém capturas de tela porque o build e a revisão visual ainda não foram confirmados.


## 10. Novos fluxos RC5 (homologação)

Na Visão geral, o registro rápido foi retirado. Use Financeiro > Caixa para entradas avulsas e Financeiro > Pendências para receber dívidas existentes. Não registre o dinheiro novamente ao classificar. Entradas avulsas usam caixa simplificado.

No Estoque, as abas separam produtos, movimentações e fornecedores. No cadastro selecione finalidade: venda, uso interno ou ambos. Produtos apenas internos não devem aparecer nas vendas. Em Movimentar estoque escolha Consumo interno, informe a quantidade positiva e observação opcional. O servidor deverá aplicar a baixa e aceitar consumo apenas de produtos internos ou de finalidade dupla.

No cadastro de funcionário, Remuneração e comissões é opcional. Escolha sem comissão, percentual ou valor fixo separadamente para serviços e produtos. No PDV, clique no produto para adicionar uma unidade; altere quantidades no carrinho.

O PDV não consome benefícios. Se o cliente usar um plano, registre manualmente a utilização na aba Assinantes. Venda e cobrança de outros itens são operações distintas.

Não use os fluxos novos com dinheiro real antes da homologação isolada e dos testes de interface.


## 11. Fluxos RC6 (homologação)

Em Configurações, abra Agenda e horários e ajuste a visualização para 15, 30 ou 60 minutos. A duração real do serviço não muda. No celular, alterne o profissional da grade.

Na fila, use Concluir, Cancelar ou Agendar. Confira o profissional, serviço, valor e forma de pagamento na conclusão. Se o atendimento já tiver sido pago, não registre novamente. Pagamento pendente exige cliente identificado. Na venda integral, selecione PIX, dinheiro ou cartão: não é necessário digitar o total de novo.

No Clube, use Assinantes > Registrar utilização e confirme. O período precisa estar vigente e quitado; uma confirmação consome uma utilização e um serviço, respeitando os limites e planos ilimitados. Não é necessário cadastrar atendimento nem profissional. Em Fidelidade, selecione o cliente, adicione ou ajuste visitas e resgate na própria página, com motivo opcional. Reversões autorizadas preservam o histórico. Eventos manuais não geram movimentações financeiras. Benefícios antigos vinculados a atendimentos mantêm a restrição de reversão quando houver recebimentos.

Em Financeiro > Despesas, Pagamento da equipe, selecione o mês e o profissional. Informe a parcela de salário e/ou repasse. Vincule uma despesa salarial existente quando ela já estiver registrada; não duplique o lançamento. O sistema registra controle gerencial, não folha de pagamento legal. Salário histórico desconhecido precisa de conferência.

Metas ficam desativadas inicialmente e podem ser habilitadas pelo Super Admin. As configurações estão agrupadas em uma área central. Os novos recursos exigem homologação antes de operação com dinheiro ou clientes reais.


## 12. Conferência da RC7

No histórico de operações do PDV, confira o total original e as parcelas de produtos e serviços. Não some novamente o histórico de produtos. Em Financeiro > Caixa, Recebimentos do caixa inclui todas as origens, com total líquido do período. Entradas avulsas não classificadas e dinheiro físico da gaveta são conceitos separados. Pagamentos posteriores e estornos devem ser consultados no extrato.

Na grade de agenda, 15 minutos correspondem a 60 pixels de altura; toque em um card para conferir os detalhes e ações autorizadas. Nos gráficos, selecione uma data ou toque em um ponto para ver os valores em reais; os totais do período aparecem acima.

Homologue a migration 041 antes de testar os novos botões de clube e fidelidade. Recarregue a página, confira saldos e histórico, confirme que não houve receita adicional. Não use operações reais antes da homologação.


## Atualização RC9 (prevalece sobre o manual anterior)
Em Vendas, use Nova venda e selecione itens do catálogo. O carrinho contém os serviços e produtos selecionados, quantidades ajustáveis, cliente e responsável, desconto permitido, resumo e formas de pagamento. No celular, use Ver carrinho. O Histórico fica em aba própria. Os detalhes de produtos não devem ser somados novamente ao histórico de vendas. Em Clube, Configurações abre a ativação do módulo para o proprietário. Fila de espera e avaliações foram retiradas da interface; use Agenda e Atendimentos. Estados históricos permanecem. O PDF anterior é histórico; este Markdown prevalece.

## RC10 — Site público e organização
No Super Admin, abra o editor público da unidade. Preencha apenas o que desejar: imagem principal, galeria (URL HTTPS por linha ou envio de imagem), equipe (Nome | Especialidade | Descrição | foto opcional), avaliações manuais (Nome | nota 1–5 | comentário | data), horário e comodidades (uma linha por item). Salve o rascunho, confira a prévia, marque publicar ao salvar. O mapa aparece com localização; o Google Maps carrega sob demanda. Não publique dados ou fotos de terceiros sem autorização. O expediente editado no painel é o que governa reservas; o texto público é informativo. Para tornar um serviço reservável, ative sua publicação e vincule-o a um profissional ativo em Configurações → Serviços e categorias → Serviços. Dias são selecionados por toque individual. Após instalar a migration 045, Serviços e Estoque oferecem Gerenciar categorias; remover categoria deixa os itens sem categoria, não apaga itens. Histórico substitui Diário e combina auditoria e status recentes, com pesquisa e filtros. O PDF anterior permanece histórico.


## RC12.1 — atualização de estabilização

Consulte `docs/REVISAO_RC121.md` e `docs/REQUISITOS_RC121.md` para o estado real, limitações e checklist. Migrations 049/050 já aplicadas no BarberOS conectado; 051–053 pendentes de homologação (guia `SQL_PENDENTES/00_LEIA_PRIMEIRO.txt`). Versão 1.0.0-rc.12.1; não liberada para produção. Manual PDF anterior mantido como referência histórica.


## RC12.2 — 04/12/2026

Equipe: remuneração e jornada. Financeiro: vencimentos da equipe. Site: capa, galeria, prévia e link. Arquive em vez de apagar histórico. Novos fluxos dependem de SQL e homologação. PDF anterior histórico.
