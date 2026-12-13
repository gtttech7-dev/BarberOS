import {useState} from 'react';
import {Panel,Button,Alert} from '../../components/ui';
import {Action,Form,Table,QueryState,cmd,useQuery,rows,str,col,day,dateTime,options,type Field,type Row} from './common';
const kinds=[{value:'closed',label:'Fechamento total ou por algumas horas'},{value:'special',label:'Horário especial de funcionamento'},{value:'professionals',label:'Indisponibilidade de profissionais'}];
const labelKind=(r:Row)=>kinds.find(k=>k.value===r.kind)?.label??'Exceção';
export function OperatingExceptions({id,tz}:{id:string;tz:string}){
 const today=day(tz),q=useQuery<Row>('oper','exception_list',{unit_id:id}),catalog=useQuery<Row>('oper','catalog',{unit_id:id});
 const [edit,setEdit]=useState<Row|null>(null),[filter,setFilter]=useState('future'),[warning,setWarning]=useState<Row[]>([]);
 const [serial,setSerial]=useState(0),[confirmed,setConfirmed]=useState('');
 const professionals=rows(catalog.data,'professionals');
 const fields:Field[]=[{key:'reason',label:'Nome ou motivo',required:true,maxLength:120},{key:'kind',label:'Tipo',options:kinds,required:true,default:'closed'},{key:'start_date',label:'Data inicial',type:'date',required:true,default:today},{key:'end_date',label:'Data final (inclusive)',type:'date',required:true,default:today},{key:'timed',label:'Somente algumas horas por dia',type:'checkbox',default:false,visible:v=>v.kind!=='special'},{key:'start_time',label:'Início / abertura',type:'time',required:true,visible:v=>v.kind==='special'||!!v.timed},{key:'end_time',label:'Fim / fechamento',type:'time',required:true,visible:v=>v.kind==='special'||!!v.timed},{key:'professional_ids',label:'Profissionais afetados',options:options(professionals),multiple:true,required:true,visible:v=>v.kind==='professionals'},{key:'annual',label:'Repetir anualmente',type:'checkbox'},{key:'published',label:'Publicar comunicado no site',type:'checkbox'},{key:'public_message',label:'Mensagem pública (vazio usa mensagem padrão)',type:'textarea',maxLength:500}];
 const initial=edit?{...edit,timed:!!edit.start_time,start_time:str(edit,'start_time').slice(0,5),end_time:str(edit,'end_time').slice(0,5)}:{};
 async function save(p:Row){
  setWarning([]);
  const {timed,...values}=p;
  const payload={...values,unit_id:id,id:edit?.id,start_time:p.kind==='special'||timed?p.start_time:null,end_time:p.kind==='special'||timed?p.end_time:null,professional_ids:p.kind==='professionals'?p.professional_ids:[]};
  const preview=await cmd<Row>('oper','exception_preview',payload);const conflicts=rows(preview,'conflicts');setWarning(conflicts);
  const confirmationKey=JSON.stringify([payload,conflicts.map(r=>str(r,'id')).sort()]);
  if(conflicts.length&&confirmed!==confirmationKey){setConfirmed(confirmationKey);throw Error('Confira os atendimentos afetados abaixo. Clique novamente em Salvar para confirmar sem cancelar nenhum atendimento.');}
  const result=await cmd<Row>('oper','exception_save',{...payload,confirmed_conflicts:conflicts.map(r=>str(r,'id')).sort()});
  setWarning(rows(result,'conflicts'));
  if(result.confirmation_required)throw Error('Os atendimentos afetados mudaram. Confira e confirme novamente.');
  setConfirmed('');setEdit(null);setSerial(n=>n+1);q.reload();
 }
 const list=rows(q.data,'exceptions').filter(r=>filter==='all'||(filter==='future'?!r.cancelled_at&&(r.annual||str(r,'end_date')>=today):!!r.cancelled_at||(!r.annual&&str(r,'end_date')<today)));
 return <><Panel title="Exceções de funcionamento"><p>As regras são aplicadas somente à unidade selecionada. Horários especiais substituem o expediente padrão, mas preservam jornadas e intervalos individuais já cadastrados.</p><QueryState {...catalog}/><QueryState {...q}/></Panel>
 {q.data&&catalog.data&&<Form key={`${id}-${edit?.id??'new'}-${serial}`} title={edit?'Editar exceção':'Nova exceção'} fields={fields} initial={initial} submit={save}/>}
 {edit&&<Button className="secondary" onClick={()=>{setEdit(null);setSerial(n=>n+1);setWarning([]);setConfirmed('')}}>Cancelar edição</Button>}
 {warning.length>0&&<Panel title="Atendimentos afetados"><Alert>Os atendimentos abaixo continuam registrados. Reagende ou cancele manualmente na agenda, se necessário.</Alert><Table data={warning} columns={[{label:'Início',render:r=>dateTime(r.starts_at,tz)},{label:'Fim',render:r=>dateTime(r.ends_at,tz)},{label:'Profissional',render:r=>str(professionals.find(x=>x.id===r.professional_id)??{},'name')||'Profissional não listado'},col('Situação','status')]}/></Panel>}
 <Panel title="Calendário de exceções"><label>Período<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="future">Atuais e futuras</option><option value="past">Passadas e canceladas</option><option value="all">Todas</option></select></label><Table data={list} columns={[col('Motivo','reason'),{label:'Tipo',render:labelKind},col('De','start_date'),col('Até','end_date'),{label:'Horário',render:r=>r.start_time?`${str(r,'start_time').slice(0,5)} – ${str(r,'end_time').slice(0,5)}`:'Dia inteiro'},{label:'Situação',render:r=>r.cancelled_at?'Cancelada':r.annual?'Anual':str(r,'end_date')<today?'Encerrada':'Programada'},{label:'Comunicado',render:r=>r.published?'Publicado':'Oculto'}]} actions={r=>!r.cancelled_at&&<><Button className="secondary" onClick={()=>{setEdit(r);setWarning([]);setConfirmed('')}}>Editar</Button><Action label="Cancelar exceção" confirm="Liberar os horários desta exceção?" run={()=>cmd('oper','exception_cancel',{unit_id:id,id:r.id})} after={()=>{setEdit(null);setSerial(n=>n+1);q.reload()}}/>{!r.annual&&str(r,'start_date')>today&&<Action label="Excluir" confirm="Excluir esta exceção futura sem histórico?" run={()=>cmd('oper','exception_delete',{unit_id:id,id:r.id})} after={q.reload}/>}</>}/></Panel></>;
}
