import '../../styles/commercial.css';
import {useState} from 'react';
import {Panel,Button,Empty} from '../../components/ui';
import {stockMovementLabel,stockMovementDetail} from '../../../shared/rc15-finance';
import {ReceiptPreview} from './ReceiptActions';
import {rows,str,num,dateTime,type Row} from './common';

export function InventoryHistory({data,loading,page,onPage,reload,unitId,timezone}:{data:Row|undefined;loading:boolean;page:number;onPage:(page:number)=>void;reload:()=>void;unitId:string;timezone?:string}){
  const [sale,setSale]=useState('');
  const moves=rows(data,'moves');
  return <><Panel title="Histórico de estoque" description="Entradas, saídas e vendas da unidade, com os responsáveis identificados quando disponíveis.">
    <div className="inline-actions"><Button className="secondary" onClick={reload}>Atualizar histórico</Button><span>Página {page+1}</span></div>
    {!loading&&!moves.length&&<Empty>Nenhuma movimentação nesta página.</Empty>}
    <div className="rc15-stock-history">{moves.map(move=><article key={str(move,'id')} className="rc15-stock-movement">
      <header><div><strong>{str(move,'movement_label')||stockMovementLabel(move.reason,move.delta)}</strong><p>{str(move,'name')}</p></div><b className={num(move,'delta')<0?'stock-out':'stock-in'}>{num(move,'delta')>0?'+':''}{new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(num(move,'delta'))} {str(move,'measure')}</b></header>
      <p><time>{dateTime(move.created_at,timezone)}</time> · {str(move,'actor_name')||'Responsável não disponível'}</p>
      {stockMovementDetail(move.reason)&&<p className="muted">{stockMovementDetail(move.reason)}</p>}
      {!!move.customer_name&&<p>Cliente: {str(move,'customer_name')}</p>}
      {!!move.sale_id&&<div className="inline-actions">{!!move.sale_reference&&<span>Comprovante {str(move,'sale_reference')}</span>}<Button className="secondary" onClick={()=>setSale(str(move,'sale_id'))}>Consultar venda</Button></div>}
    </article>)}</div>
    <div className="inline-actions"><Button className="secondary" disabled={page===0||loading} onClick={()=>onPage(page-1)}>Anterior</Button><Button className="secondary" disabled={!data?.has_more||loading} onClick={()=>onPage(page+1)}>Próxima</Button></div>
  </Panel>{sale&&<ReceiptPreview key={sale} unitId={unitId} recordId={sale} kind="sale" onClose={()=>setSale('')}/>}</>;
}
