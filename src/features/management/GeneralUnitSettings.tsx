import { useAuth } from '../auth/session';
import { useUnit } from './unit';
import { Panel } from '../../components/ui';
import { Form, QueryState, cmd, useQuery, type Row } from './common';
export function GeneralUnitSettings(){
  const {session,refresh}=useAuth();const {id,unit}=useUnit();const organization=session?.context.organization?.id;const owner=session?.context.membership?.role==='owner';
  const q=useQuery<Row[]>('owner_units','list',{organization_id:organization},owner&&!!organization);
  const record=q.data?.find(row=>row.id===id);
  if(!owner)return <Panel title="Informações da barbearia"><p>{unit?.name} · {unit?.timezone}</p></Panel>;
  return <><QueryState {...q}/>{record&&<Form key={id+JSON.stringify(record)} title="Informações da unidade" fields={[{key:'name',label:'Nome da unidade',required:true},{key:'timezone',label:'Fuso horário',options:[{value:'America/Sao_Paulo',label:'Brasília — São Paulo'},{value:'America/Manaus',label:'Amazonas — Manaus'},{value:'America/Cuiaba',label:'Mato Grosso — Cuiabá'},{value:'America/Campo_Grande',label:'Mato Grosso do Sul — Campo Grande'},{value:'America/Rio_Branco',label:'Acre — Rio Branco'},{value:'America/Noronha',label:'Fernando de Noronha'},...(!['America/Sao_Paulo','America/Manaus','America/Cuiaba','America/Campo_Grande','America/Rio_Branco','America/Noronha'].includes(String(record.timezone))?[{value:String(record.timezone),label:String(record.timezone)}]:[])],required:true},{key:'address',label:'Endereço'},{key:'whatsapp',label:'Telefone com DDD'}]} initial={record} submit={values=>cmd('owner_units','save',{...values,organization_id:organization,unit_id:id})} onDone={()=>{q.reload();void refresh()}}/>}</>;
}
