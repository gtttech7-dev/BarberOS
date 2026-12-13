import {useEffect,useRef,type ReactNode} from 'react';
import {Button} from './index';
export function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
   const dialog=ref.current;
   if(dialog&&!dialog.open)dialog.showModal();
   return()=>{if(dialog?.open)dialog.close()};
 },[]);
 return <dialog ref={ref} className="operation-dialog" aria-label={title}
   onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose()}}}
   onCancel={event=>{event.preventDefault();onClose()}}>
   <header className="dialog-header"><h2>{title}</h2><Button type="button" className="secondary" onClick={onClose}>Fechar</Button></header>{children}
 </dialog>
}
