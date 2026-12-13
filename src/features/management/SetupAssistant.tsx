import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle } from 'lucide-react';
import { useAuth } from '../auth/session';
import { useUnit } from './unit';
import { Panel, Button } from '../../components/ui';
import { useQuery, QueryState, rows, str, num, type Row } from './common';
const steps:Record<string,{title:string;help:string;path:string}>={
  unit:{title:'Completar informações da unidade',help:'Confira nome, endereço, telefone e fuso horário.',path:'/app/configuracoes?tab=general'},
  logo:{title:'Adicionar logo',help:'Envie a identidade visual da barbearia.',path:'/app/configuracoes?tab=site'},
  team:{title:'Cadastrar profissionais',help:'O proprietário também pode atender. Cadastre a equipe que trabalhará nesta unidade.',path:'/app/equipe'},
  hours:{title:'Configurar horários',help:'Defina jornadas e intervalos dos profissionais.',path:'/app/servicos'},
  services:{title:'Cadastrar serviços e preços',help:'Informe os serviços, valores e duração de cada atendimento.',path:'/app/servicos'},
  assignments:{title:'Vincular serviços aos profissionais',help:'Escolha os serviços que cada profissional realiza.',path:'/app/servicos'},
  commissions:{title:'Revisar comissões',help:'Confira a remuneração da equipe. Valores zerados significam sem comissão.',path:'/app/equipe'},
  payments:{title:'Revisar formas de pagamento',help:'PIX, dinheiro, débito, crédito e transferência já estão disponíveis. Escolha o modo de caixa.',path:'/app/configuracoes?tab=finance'},
  appearance:{title:'Personalizar a página pública',help:'Adicione nome, descrição e imagens autorizadas.',path:'/app/configuracoes?tab=site'},
  publish:{title:'Publicar o site de agendamento',help:'Revise o rascunho e publique quando estiver pronto.',path:'/app/configuracoes?tab=site'}
};
export function SetupAssistant({ compact=false }:{compact?:boolean}){
  const {session}=useAuth();const {id}=useUnit();
  const key='barberos:setup-later:'+session?.context.user.id+':'+id;
  const [later,setLater]=useState(()=>{try{return sessionStorage.getItem(key)==='1'}catch{return false}});
  const owner=session?.context.membership?.role==='owner';
  const q=useQuery<Row>('business','setup_checklist',{unit_id:id},owner&&!!id&&(!compact||!later));
  if(!owner||!id)return null;
  if(compact&&later)return <Link className="setup-continue" to="/app/configuracoes?tab=setup">Continuar configuração da barbearia</Link>;
  const total=num(q.data??{},'total')||10,completed=num(q.data??{},'completed');
  if(compact&&q.data&&completed===total)return null;
  return <Panel title="Configure sua barbearia" description="Acompanhe o que já está pronto e continue de onde parou.">
    <QueryState {...q}/>{q.data&&<><div className="setup-progress"><progress value={completed} max={total} aria-label="Progresso da configuração"/><strong>{Math.round(completed/total*100)}%</strong><span>{completed} de {total} etapas</span></div><ol className="setup-checklist">{rows(q.data,'steps').filter(step=>!compact||!step.done).slice(0,compact?3:10).map(step=>{const meta=steps[str(step,'id')];return meta?<li key={str(step,'id')} className={step.done?'complete':''}>{step.done?<CheckCircle2 aria-label="Concluído" size={21}/>:<Circle aria-label="Pendente" size={21}/>}<div><strong>{meta.title}</strong><p>{meta.help}</p></div><Link className="btn secondary" to={meta.path}>{step.done?'Revisar':'Configurar'}</Link></li>:null})}</ol><div className="inline-actions">{compact&&<><Link className="btn" to="/app/configuracoes?tab=setup">Ver todas as etapas</Link><Button className="secondary" onClick={()=>{setLater(true);try{sessionStorage.setItem(key,'1')}catch{/* optional preference */}}}>Continuar depois</Button></>}<Button className="secondary" onClick={q.reload}>Conferir progresso</Button>{typeof q.data.public_path==='string'&&<Link className="btn secondary" to={q.data.public_path} target="_blank" rel="noopener noreferrer">Ver site publicado</Link>}</div></>}
  </Panel>;
}
