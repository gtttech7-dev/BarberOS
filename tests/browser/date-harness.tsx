import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {DateInput} from '../../src/components/ui/DateInput';
import {Form} from '../../src/features/management/common';
import '../../src/styles/main.css';
import '../../src/styles/forms-pos.css';
import '../../src/styles/rc15.css';

declare global {interface Window {dateHarnessReady:boolean}}
function Harness(){
 const [date,setDate]=useState('2026-12-11'),[optional,setOptional]=useState('2026-12-12'),[saved,setSaved]=useState('');
 useEffect(()=>{window.dateHarnessReady=true},[]);
 return <main style={{padding:16,maxWidth:600}}>
  <form aria-label="Data de teste" onSubmit={event=>{event.preventDefault();setSaved(date)}}>
   <DateInput label="Data" required value={date} min="2026-12-01" max="2026-12-31" onChange={setDate}/>
   <DateInput label="Data de pagamento" optional help="Use a data do recebimento." value={optional} onChange={setOptional}/>
   <DateInput label="Data bloqueada" disabled value="2026-12-13" onChange={()=>{}}/>
   <DateInput label="Data de referência" readOnly value="2026-12-14" onChange={()=>{}}/>
   <button type="submit">Salvar data</button>
  </form>
  <output data-testid="iso-value">{date}</output><output data-testid="saved-value">{saved}</output>
  <Form title="Formulário compartilhado" fields={[{key:'due_on',label:'Vencimento',type:'date',required:true,help:'Escolha o vencimento.'}]}
   initial={{due_on:'2026-12-15'}} submit={async value=>setSaved(String(value.due_on))}/>
 </main>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
