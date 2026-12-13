import '../../styles/commercial.css';
import {useState} from 'react';
import {Panel,Button,Empty,Alert} from '../../components/ui';
import {DateInput} from '../../components/ui/DateInput';
import {formatDateBR,isISODate} from '../../../shared/dates';
import {weekdaysBR,demandRate} from '../../../shared/rc15-finance';
import {useUnit} from './unit';
import {useQuery,QueryState,Table,rows,obj,str,num,money,day,dateTime,type Row} from './common';

function ProfessionalFilter({value,onChange,options}:{value:string;onChange:(value:string)=>void;options:Row[]}){
  return <label>Profissional<select value={value} onChange={e=>onChange(e.target.value)}><option value="">Todos os profissionais</option>{options.map(p=><option key={str(p,'id')} value={str(p,'id')}>{str(p,'name')}</option>)}</select></label>;
}

export function RevenueForecast(){
  const {id,unit}=useUnit();
  const [period,setPeriod]=useState('7'),[professional,setProfessional]=useState('');
  const q=useQuery<Row>('reports','forecast',{unit_id:id,period,professional_id:professional||null});
  const metrics=obj(q.data?.metrics);
  return <><Panel title="Previsão de faturamento" description="Projeção dos agendamentos em aberto ou futuros. Os valores dependem da realização dos serviços e dos benefícios efetivamente aplicados.">
    <div className="inline-actions"><label>Período<select value={period} onChange={e=>setPeriod(e.target.value)}>{[['today','Hoje'],['7','Próximos sete dias'],['15','Próximos quinze dias'],['30','Próximos trinta dias'],['month','Restante do mês']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><ProfessionalFilter value={professional} onChange={setProfessional} options={rows(q.data,'professionals')}/><Button className="secondary" onClick={q.reload}>Atualizar previsão</Button></div>
    <QueryState {...q}/>{q.data&&<><p className="muted">De {formatDateBR(q.data.from)} a {formatDateBR(q.data.to)} · calculado em {dateTime(q.data.generated_at,unit?.timezone)}</p><div className="summary-grid">
      <Panel title="Agendamentos elegíveis"><strong>{num(metrics,'appointments')}</strong><small>Agendados, confirmados na recepção e em andamento, com término ainda futuro.</small></Panel>
      <Panel title="Receita prevista"><strong className="big-number">{money(metrics.projected_cents)}</strong><small>Preços registrados menos coberturas já aplicadas. Não é receita realizada.</small></Panel>
      <Panel title="Já recebido antecipadamente"><strong>{money(metrics.prepaid_cents)}</strong><small>Valores já recebidos para esses agendamentos.</small></Panel>
      <Panel title="Novo recebimento previsto"><strong>{money(metrics.remaining_cents)}</strong><small>Projeção líquida dos adiantamentos, sem contá-los novamente.</small></Panel>
      <Panel title="Receita prevista para hoje"><strong>{money(metrics.today_cents)}</strong></Panel>
    </div>{num(metrics,'benefit_uncertain')>0&&<Alert>{num(metrics,'benefit_uncertain')} agendamento(s) podem receber benefícios ainda não aplicados. A projeção pode diminuir quando o benefício for confirmado.</Alert>}{num(metrics,'missing_services')>0&&<Alert>{num(metrics,'missing_services')} agendamento(s) sem serviços associados foram excluídos do valor previsto. Confira esses cadastros.</Alert>}<p className="muted">Não inclui vendas futuras de produtos ou renovações de planos ainda não registradas. Não pressupõe que um plano ou recompensa será usado; somente coberturas já vinculadas são abatidas. Agendamentos cancelados, faltas e serviços concluídos ficam fora desta previsão.</p></>}
  </Panel>{q.data&&<Panel title="Projeção por dia">{rows(q.data,'days').length?<Table data={rows(q.data,'days')} columns={[{label:'Data',render:r=>formatDateBR(r.date)},{label:'Agendamentos',render:r=>num(r,'appointments')},{label:'Receita prevista',render:r=>money(r.projected_cents)},{label:'Novo recebimento previsto',render:r=>money(r.remaining_cents)}]}/>:<Empty>Nenhum agendamento elegível no período.</Empty>}</Panel>}</>;
}

export function DemandReport(){
  const {id,unit}=useUnit();const today=day(unit?.timezone);
  const [from,setFrom]=useState(today.slice(0,8)+'01'),[to,setTo]=useState(today),[professional,setProfessional]=useState('');
  const valid=isISODate(from)&&isISODate(to)&&from<=to&&(Date.parse(to)-Date.parse(from))/86400000<=366;
  const q=useQuery<Row>('reports','demand',{unit_id:id,from,to,professional_id:professional||null},valid);
  const metrics=obj(q.data?.metrics), cells=rows(q.data,'cells');
  const max=Math.max(1,...cells.map(r=>num(r,'appointments')));
  const hours=Array.from({length:24},(_,h)=>h);
  return <><Panel title="Horários de maior movimento" description="Demanda por início do agendamento no fuso da unidade. Contagens reais, incluindo cancelamentos e faltas identificados separadamente.">
    <div className="inline-actions"><DateInput label="De" value={from} onChange={setFrom}/><DateInput label="Até" value={to} onChange={setTo}/><ProfessionalFilter value={professional} onChange={setProfessional} options={rows(q.data,'professionals')}/><Button className="secondary" disabled={!valid} onClick={q.reload}>Atualizar análise</Button></div>
    {!valid&&<Alert>Selecione datas válidas em um período de até 367 dias.</Alert>}<QueryState {...q}/>{q.data&&<><div className="summary-grid">
      <Panel title="Agendamentos"><strong>{num(metrics,'appointments')}</strong></Panel><Panel title="Concluídos"><strong>{num(metrics,'completed')}</strong></Panel>
      <Panel title="Taxa de faltas"><strong>{demandRate(metrics.no_show,metrics.due_count)}</strong><small>Faltas entre horários que já deveriam ter terminado, incluindo cancelamentos no denominador.</small></Panel>
      <Panel title="Taxa de cancelamentos"><strong>{demandRate(metrics.cancelled,metrics.appointments)}</strong><small>Cancelados entre todos os agendamentos do período.</small></Panel>
    </div><p className="muted">Consultado em {dateTime(q.data.generated_at,unit?.timezone)}. {num(metrics,'appointments')<10?'Histórico pequeno: menos de dez agendamentos; evite tirar conclusões definitivas.':''}</p></>}
  </Panel>{q.data&&<>
    <Panel title="Mapa de demanda por dia e horário"><p className="muted">A intensidade mostra agendamentos por hora de início. Zero significa que nenhum agendamento foi registrado, inclusive em horários em que a unidade pode estar fechada.</p>
      {num(metrics,'appointments')?<div className="rc15-heatmap" role="group" aria-label="Mapa de demanda semanal">{[1,2,3,4,5,6,0].map(weekday=><section key={weekday} className="rc15-heatmap-day"><h3>{weekdaysBR[weekday]}</h3><div className="rc15-heatmap-hours">{hours.map(hour=>{const cell=cells.find(c=>num(c,'weekday')===weekday&&num(c,'hour')===hour);const count=num(cell??{},'appointments'),completed=num(cell??{},'completed');return <div key={hour} className="rc15-heatmap-cell" style={{backgroundColor:`rgba(190, 126, 77, ${count?0.2+count/max*0.6:0.06})`}} title={`${weekdaysBR[weekday]}, ${String(hour).padStart(2,'0')}h: ${count} agendamentos, ${completed} concluídos`}><span>{String(hour).padStart(2,'0')}h</span><strong>{count}</strong><small>{completed} concl.</small></div>})}</div></section>)}</div>:<Empty>Sem agendamentos registrados no período.</Empty>}
    </Panel>
    <Panel title="Demanda e ocupação"><p>Este relatório mede procura e atendimentos. A ocupação percentual exige a jornada disponível de cada profissional, com bloqueios, exceções e alterações históricas. O cadastro atual não preserva toda essa jornada passada; por isso não é exibida uma porcentagem imprecisa.</p><Table data={rows(q.data,'weekdays')} columns={[{label:'Dia da semana',render:r=>weekdaysBR[num(r,'weekday')]??'—'},{label:'Agendamentos',render:r=>num(r,'appointments')},{label:'Concluídos',render:r=>num(r,'completed')},{label:'Faltas',render:r=>num(r,'no_show')},{label:'Cancelamentos',render:r=>num(r,'cancelled')}]}/></Panel>
  </>}</>;
}
