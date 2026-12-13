import {useEffect,useState} from 'react';
import {can} from '../../../shared/permissions';
import {Alert,Button,Empty,Panel} from '../../components/ui';
import {Modal} from '../../components/ui/Modal';
import {useAuth} from '../auth/session';
import {useUnit,UnitSelector} from './unit';
import {Action,cmd,col,dateTime,Form,Heading,num,QueryState,rows,str,Table,useQuery,type Field,type Row} from './common';
import {CustomerHistory} from './CustomerHistory';
import {WhatsappComposer} from './WhatsappComposer';

type Section='active'|'inactive'|'public';
const fields:Field[]=[
 {key:'first_name',label:'Nome',required:true,maxLength:80},
 {key:'last_name',label:'Sobrenome',maxLength:120},
 {key:'phone',label:'WhatsApp',required:true},
 {key:'notes',label:'Observações',type:'textarea'},
 {key:'active',label:'Ativo',type:'checkbox',default:true}
];

function EditCustomer({customerId,onClose,onSaved}:{customerId:string;onClose:()=>void;onSaved:()=>void}){
 const {id}=useUnit();
 // Details are an online-only command. A minimal cached row is never submitted
 // as an entire customer profile, which would erase notes omitted from the page.
 const detail=useQuery<Row>('business','customer_detail',{unit_id:id,customer_id:customerId},!!id&&!!customerId);
 return <Modal title="Editar cliente" onClose={onClose}>
  <QueryState {...detail}/>
  {detail.data&&<Form key={customerId+JSON.stringify(detail.data)} title="Cadastro atualizado" fields={fields} initial={detail.data}
   submit={data=>cmd('oper','customer_save',{...data,unit_id:id,id:customerId})}
   onDone={onSaved}/>}<Button className="secondary" onClick={onClose}>Cancelar edição</Button>
 </Modal>;
}

function CustomerDirectoryInner(){
 const {id,unit}=useUnit();const {session}=useAuth();const membership=session?.context.membership;
 const canView=!!membership&&can(membership.role,'customers.view',session!.context.overrides,id);
 const canManage=!!membership&&can(membership.role,'customers.manage',session!.context.overrides,id);
 const [section,setSection]=useState<Section>('active'),[page,setPage]=useState(0),[search,setSearch]=useState(''),[debounced,setDebounced]=useState('');
 const [editing,setEditing]=useState<string|null>(null),[history,setHistory]=useState<Row|null>(null),[whatsapp,setWhatsapp]=useState<string|null>(null),[creating,setCreating]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>{setDebounced(search.trim());setPage(0)},300);return()=>window.clearTimeout(timer)},[search]);
 const q=useQuery<Row>('business','customers_page',{unit_id:id,status:section,search:debounced,page,size:30},!!id&&canView);
 const items=rows(q.data,'items'),currentPage=q.data?num(q.data,'page'):page,pages=Math.max(1,num(q.data??{},'pages')),total=num(q.data??{},'total');
 const changeSection=(next:Section)=>{setSection(next);setPage(0);setHistory(null);};
 const saved=()=>{setEditing(null);setCreating(false);q.reload();};
 const status=(row:Row)=>cmd('business','customer_status',{unit_id:id,customer_id:row.id,active:row.active!==true});
 return <>
  <Heading title="Clientes" description="Cadastros e contatos do site, com busca e páginas de 30 registros."><UnitSelector/></Heading>
  {!id?<Empty>Selecione uma unidade para consultar os clientes.</Empty>:!canView?<Alert>Seu acesso não permite consultar clientes desta unidade.</Alert>:<>
   {canManage&&<Button onClick={()=>setCreating(true)}>Cadastrar cliente</Button>}
   {creating&&<Modal title="Cadastrar cliente" onClose={()=>setCreating(false)}><Form title="Novo cadastro" fields={fields.filter(field=>field.key!=='active')} initial={{active:true}}
    submit={data=>cmd('oper','customer_save',{...data,unit_id:id})} onDone={saved}/></Modal>}
   {editing&&canManage&&<EditCustomer key={id+editing} customerId={editing} onClose={()=>setEditing(null)} onSaved={saved}/>}
   {history&&<CustomerHistory key={id+str(history,'id')} customer={history} onClose={()=>setHistory(null)}/>}
   {whatsapp&&<WhatsappComposer key={id+whatsapp} customerId={whatsapp} onClose={()=>setWhatsapp(null)}/>}
   <Panel title="Buscar clientes">
    <div className="inline-actions" role="group" aria-label="Tipo de cadastro">
     {([['active','Cadastrados'],['public','Via site'],['inactive','Inativos']] as const).map(([value,label])=><Button key={value} className={section===value?'':'secondary'} aria-pressed={section===value} onClick={()=>changeSection(value)}>{label}</Button>)}
    </div>
    <label>Nome ou telefone<input aria-label="Buscar clientes" type="search" maxLength={120} placeholder="Digite o nome ou telefone" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <div className="inline-actions"><Button className="secondary" onClick={q.reload}>Atualizar clientes</Button>{q.updatedAt&&<small className="muted">Última atualização: {dateTime(q.updatedAt,unit?.timezone)}</small>}</div>
    <QueryState {...q}/>
    {section==='public'?<>
     <p className="muted">Contatos feitos pelo site não são mesclados automaticamente. Confirme a identidade antes de criar ou vincular um cadastro.</p>
     <Table data={items} columns={[col('Nome','first_name'),col('Sobrenome','last_name'),col('Telefone','phone')]}
      actions={canManage?row=><>
       <Action label="Efetivar novo cadastro" confirm="Criar um cadastro para este contato do site? Confira se ele já não possui cadastro."
        run={()=>cmd('oper','contact_link',{unit_id:id,id:row.id})} after={q.reload}/>
       {rows(row,'suggestions').map(suggestion=><Action key={str(suggestion,'id')} label={'Vincular a '+str(suggestion,'name')} confirm="Você confirmou que este contato e o cadastro são da mesma pessoa?"
        run={()=>cmd('oper','contact_link',{unit_id:id,id:row.id,customer_id:suggestion.id})} after={q.reload}/>)}
      </>:undefined}/>
    </>:<Table data={items} columns={[
     col('Nome','first_name'),col('Sobrenome','last_name'),col('Telefone','phone'),
     {label:'Origem',render:row=>row.origin==='public'?'Site':'Cadastro interno'},col('Visitas','visits'),
     {label:'Última visita',render:row=>dateTime(row.last_visit,unit?.timezone)}
    ]} actions={row=><>
     <Button className="secondary" onClick={()=>setHistory(row)}>Histórico</Button>
     {canManage&&<><Button className="secondary" onClick={()=>setEditing(str(row,'id'))}>Editar perfil</Button>
      <Action label={row.active?'Arquivar':'Restaurar'} confirm={row.active?'Arquivar este cliente? Notas e histórico serão preservados.':'Restaurar este cliente? Notas e histórico serão preservados.'} run={()=>status(row)} after={q.reload}/></>}
     {row.active===true&&<Button className="secondary" onClick={()=>setWhatsapp(str(row,'id'))}>WhatsApp</Button>}
    </>}/>}
    {q.data&&<nav className="inline-actions" aria-label="Paginação de clientes">
     <Button className="secondary" disabled={q.loading||currentPage===0} onClick={()=>setPage(Math.max(0,currentPage-1))}>Anterior</Button>
     <span aria-live="polite">Página {currentPage+1} de {pages} · {total} {total===1?'registro':'registros'}</span>
     <Button className="secondary" disabled={q.loading||currentPage+1>=pages} onClick={()=>setPage(currentPage+1)}>Próxima</Button>
    </nav>}
   </Panel>
  </>}
 </>;
}

export function CustomerDirectory(){const {id}=useUnit();return <CustomerDirectoryInner key={id}/>;}
