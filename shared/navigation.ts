export const defaultShortcuts=['/app','/app/pdv','/app/agenda','/app/clientes'];
export const categories:Record<string,string>={
 '/app':'Operação','/app/pdv':'Operação','/app/agenda':'Operação','/app/clientes':'Operação',
 '/app/financeiro':'Financeiro','/app/comissoes':'Financeiro','/app/estoque':'Estoque',
 '/app/fidelidade':'Relacionamento','/app/clube':'Relacionamento','/app/recuperacao':'Relacionamento',
 '/app/equipe':'Equipe','/app/relatorios':'Relatórios','/app/metas':'Relatórios',
 '/app/servicos':'Configurações','/app/unidades':'Configurações','/app/configuracoes':'Configurações'};
export const aliases:Record<string,string>={'/app/pdv':'vender nova venda registrar venda produto corte serviço pagamento carrinho','/app/agenda':'agendar horario reservar cliente atender agora atendimento bloqueios','/app/clientes':'cadastrar consultar cliente','/app/financeiro':'abrir caixa despesa receita contas pagar receber faturamento','/app/estoque':'adicionar produto fornecedor movimentacao transferencia','/app/equipe':'cadastrar funcionario permissoes','/app/servicos':'cadastrar corte alterar horarios disponibilidade','/app/comissoes':'ver comissoes repasse'};
export function normalizeSearch(v:string){return v.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim()}
export function searchMatches(to:string,label:string,query:string){const hay=normalizeSearch(label+' '+(aliases[to]??'')+' '+(categories[to]??''));return normalizeSearch(query).split(/\s+/).every(word=>hay.includes(word));}
export function visiblePins(pins:string[],allowed:string[]){return [...new Set(pins)].filter(p=>allowed.includes(p))}
export function movePin(pins:string[],item:string,direction:number){const i=pins.indexOf(item),j=i+direction;if(i<0||j<0||j>=pins.length)return pins;const next=[...pins];[next[i],next[j]]=[next[j]!,next[i]!];return next;}
