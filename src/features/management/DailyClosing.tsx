import '../../styles/commercial.css';
import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Panel,Button,Empty} from '../../components/ui';
import {DateInput} from '../../components/ui/DateInput';
import {formatDateBR} from '../../../shared/dates';
import {cashResult} from '../../../shared/rc15-finance';
import {useUnit} from './unit';
import {useQuery,QueryState,Table,obj,rows,num,money,day,dateTime,type Row} from './common';
import {methodLabel} from './FinanceCategories';

export function DailyClosing(){
  const {id,unit}=useUnit();
  const [date,setDate]=useState(()=>day(unit?.timezone));
  const q=useQuery<Row>('finance','daily_close',{unit_id:id,date},!!date);
  const data=q.data, metrics=obj(data?.cash_flow), operations=obj(data?.operations);
  const result=cashResult(metrics), sessions=rows(data,'cash_sessions');
  return <>
    <Panel title="Fechamento do dia" description="Conferência por data da unidade. Os fechamentos oficiais continuam no controle de caixa.">
      <div className="inline-actions"><DateInput label="Data" value={date} onChange={setDate}/><Button className="secondary" onClick={q.reload}>Atualizar conferência</Button><Link className="btn secondary" to="/app/financeiro?tab=cash">Abrir controle de caixa</Link></div>
      <QueryState {...q}/>
      {data&&<><p className="muted">Consultado em {dateTime(data.generated_at,unit?.timezone)} · {formatDateBR(date)}</p><div className="summary-grid">
        <Panel title="Receita gerada"><strong className="big-number">{money(operations.revenue_cents)}</strong><small>Serviços concluídos, produtos, assinaturas e vendas avulsas do dia, líquidos das coberturas registradas.</small></Panel>
        <Panel title="Recebimentos líquidos"><strong className="big-number">{money(metrics.received)}</strong><small>Entradas recebidas, menos estornos realizados nesta data. Pode incluir serviços de outros dias.</small></Panel>
        <Panel title="Ainda a receber deste dia"><strong className="big-number">{money(operations.pending_cents)}</strong><small>Saldo atual das vendas e serviços gerados na data. Pagamentos posteriores já estão abatidos.</small></Panel>
        {metrics.expenses!=null&&<Panel title="Despesas pagas"><strong className="big-number">{money(metrics.expenses)}</strong><small>Inclui salários e saídas avulsas classificadas como despesa.</small></Panel>}
        {metrics.commissions_paid!=null&&<Panel title="Comissões pagas"><strong className="big-number">{money(metrics.commissions_paid)}</strong><small>Repasses do dia, separados das despesas para evitar duplicidade.</small></Panel>}
        {result!==null&&<Panel title="Resultado de caixa"><strong className="big-number">{money(result)}</strong><small>Recebimentos líquidos menos despesas e comissões pagas. Não representa lucro contábil.</small></Panel>}
      </div></>}
    </Panel>
    {data&&<>
      <Panel title="Operação e composição da receita"><div className="summary-grid">
        <Panel title="Atendimentos concluídos"><strong>{num(operations,'completed_count')}</strong><small>Data efetiva de conclusão; na ausência dela, data do agendamento.</small></Panel>
        <Panel title="Vendas realizadas"><strong>{num(operations,'sales_count')}</strong></Panel>
        <Panel title="Serviços"><strong>{money(operations.services_cents)}</strong></Panel>
        <Panel title="Produtos"><strong>{money(operations.products_cents)}</strong></Panel>
        <Panel title="Assinaturas e vendas avulsas"><strong>{money(num(operations,'club_cents')+num(operations,'manual_sales_cents')+num(operations,'manual_revenue_cents'))}</strong></Panel>
        <Panel title="Coberturas registradas"><strong>{money(operations.covered_cents)}</strong><small>Benefícios já abatidos da receita de serviços.</small></Panel>
        <Panel title="Descontos nas vendas"><strong>{money(operations.discount_cents)}</strong><small>Descontos já abatidos da receita.</small></Panel>
        <Panel title="Cancelamentos no dia"><strong>{num(operations,'cancelled_appointments')+num(operations,'cancelled_sales')}</strong><small>Agendamentos com registro de cancelamento e vendas avulsas canceladas.</small></Panel>
        <Panel title="Estornos realizados"><strong>{money(operations.refunded_cents)}</strong><small>Já abatidos dos recebimentos líquidos.</small></Panel>
        {operations.commissions_generated_cents!=null&&<Panel title="Comissões geradas líquidas"><strong>{money(operations.commissions_generated_cents)}</strong><small>Reconhecimentos menos reversões do dia; não significa repasse.</small></Panel>}
      </div></Panel>
      <Panel title="Recebimentos por forma de pagamento"><Table data={rows(data,'methods')} columns={[{label:'Forma',render:r=>methodLabel(r.label)},{label:'Líquido',render:r=>money(r.cents)}]}/></Panel>
      <Panel title="Dinheiro físico e fechamentos oficiais"><p>{data.cash_mode==='complete'?'Controle completo: valores por sessão de caixa. Uma sessão pode atravessar mais de um dia.':'Caixa simplificado: o sistema não controla a contagem física da gaveta.'}</p>
        <div className="summary-grid"><Panel title="Suprimentos do dia"><strong>{money(operations.supply_cents)}</strong></Panel><Panel title="Sangrias do dia"><strong>{money(operations.withdrawal_cents)}</strong></Panel></div>
        {sessions.length?<Table data={sessions} columns={[{label:'Abertura',render:r=>dateTime(r.opened_at,unit?.timezone)},{label:'Situação',render:r=>r.closed_at?'Fechado em '+dateTime(r.closed_at,unit?.timezone):'Aberto'},{label:'Saldo esperado da sessão',render:r=>money(r.expected_cents)},{label:'Saldo contado',render:r=>r.counted_cents==null?'Não informado':money(r.counted_cents)},{label:'Divergência',render:r=>r.counted_cents==null?'Aguardando fechamento':money(num(r,'counted_cents')-num(r,'expected_cents'))}]}/>:<Empty>Nenhuma sessão de caixa identificada para a data.</Empty>}
        <p className="muted">A conferência consulta o histórico oficial e não cria outro fechamento. Alterações posteriores podem mudar os saldos a receber; a contagem de uma sessão já fechada é preservada.</p>
      </Panel>
    </>}
  </>;
}
