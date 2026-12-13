import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Alert, Button, Panel } from '../../components/ui';
import { api } from '../../lib/api';
import { useUnit } from './unit';
import { useQuery, QueryState, cmd, obj, type Row } from './common';
import { whatsappDefaults, whatsappKinds, whatsappLabels, whatsappLink, whatsappMessage, type WhatsappKind } from '../../../shared/whatsapp';

export function WhatsappComposer({ appointmentId, customerId, onClose }: { appointmentId?: string; customerId?: string; onClose: () => void }) {
  const { id } = useUnit();
  const [kind, setKind] = useState<WhatsappKind>(appointmentId ? 'confirmation' : 'address');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<string | null>(null);
  const q = useQuery<Row>('business','whatsapp_context',{unit_id:id,appointment_id:appointmentId,customer_id:customerId});
  const promotional = kind === 'return' || kind === 'booking_link';
  const allowed = promotional ? q.data?.promotional_allowed === true : q.data?.transactional_allowed === true;
  useEffect(() => { if (q.data) { setMessage(whatsappMessage(kind,q.data,window.location.origin).text); setReady(null); } }, [kind,q.data]);
  async function prepare(event: FormEvent) {
    event.preventDefault();setBusy(true);setError('');setReady(null);
    try {
      const fresh=await api<Row>('/commands/business',{action:'whatsapp_context',p:{unit_id:id,appointment_id:appointmentId,customer_id:customerId,purpose:kind}});
      if (promotional ? fresh.promotional_allowed !== true : fresh.transactional_allowed !== true) throw new Error('O contato não está autorizado pelas preferências atuais do cliente.');
      if (/\{[a-z_]+\}/.test(message)) throw new Error('Complete ou remova os campos entre chaves antes de continuar.');
      const link=whatsappLink(fresh.phone,message);
      if (!link) throw new Error('Confira o telefone com DDD e o texto da mensagem.');
      setReady(link);
    } catch(e) {setError(e instanceof Error?e.message:'Não foi possível preparar a mensagem.');}
    finally {setBusy(false);}
  }
  return <Modal title="Mensagem pelo WhatsApp" onClose={onClose}>
    <QueryState {...q}/>
    {q.data&&<form onSubmit={event=>void prepare(event)}>
      <label>Assunto<select value={kind} onChange={event=>setKind(event.target.value as WhatsappKind)}>{whatsappKinds.filter(value=>appointmentId||['address','booking_link','return'].includes(value)).map(value=><option key={value} value={value}>{whatsappLabels[value]}</option>)}</select></label>
      <label>Revise a mensagem<textarea rows={7} maxLength={4000} value={message} onChange={event=>{setMessage(event.target.value);setReady(null)}} required/></label>
      {!allowed&&<Alert>{promotional?'O cliente não autorizou comunicações promocionais.':'O cliente recusou o contato por mensagem. Revise as preferências no cadastro, com autorização dele.'}</Alert>}
      {error&&<Alert>{error}</Alert>}
      <p className="muted">Você fará o envio no WhatsApp. Abrir a conversa não confirma que a mensagem foi enviada.</p>
      {ready?<a className="btn" href={ready} target="_blank" rel="noopener noreferrer" onClick={()=>setReady(null)}>Abrir WhatsApp</a>:<Button type="submit" disabled={busy||!allowed||!message.trim()}>{busy?'Preparando…':'Continuar para o WhatsApp'}</Button>}
    </form>}
  </Modal>;
}

export function WhatsappTemplates() {
  const { id }=useUnit();
  const q=useQuery<Row>('business','whatsapp_templates',{unit_id:id},!!id);
  const [templates,setTemplates]=useState<Record<string,string>>({});
  const [error,setError]=useState(''),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
  useEffect(()=>{if(q.data){const saved=obj(q.data.templates);setTemplates(Object.fromEntries(whatsappKinds.map(kind=>[kind,String(saved[kind]??whatsappDefaults[kind])])));}},[q.data]);
  async function save(event:FormEvent){event.preventDefault();setBusy(true);setError('');setSaved(false);try{await cmd('business','whatsapp_templates_save',{unit_id:id,templates});setSaved(true);q.reload();}catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar.');}finally{setBusy(false);}}
  return <Panel title="Modelos de WhatsApp" description="Textos para envio manual pela equipe. Nenhuma mensagem é enviada automaticamente."><QueryState {...q}/>{q.data&&<form onSubmit={event=>void save(event)}><p className="muted">Campos disponíveis: {'{cliente}, {barbearia}, {profissional}, {servico}, {data}, {horario}, {endereco}, {link}'}.</p>{whatsappKinds.map(kind=><details key={kind}><summary>{whatsappLabels[kind]}</summary><label>Mensagem<textarea value={templates[kind]??''} maxLength={1500} rows={4} onChange={event=>{setTemplates(old=>({...old,[kind]:event.target.value}));setSaved(false)}}/></label><Button type="button" className="secondary" onClick={()=>setTemplates(old=>({...old,[kind]:whatsappDefaults[kind]}))}>Restaurar este modelo</Button></details>)}{error&&<Alert>{error}</Alert>}{saved&&<p role="status" className="success-message">Modelos salvos para esta unidade.</p>}<Button type="submit" disabled={busy}>{busy?'Salvando…':'Salvar modelos'}</Button></form>}</Panel>;
}
