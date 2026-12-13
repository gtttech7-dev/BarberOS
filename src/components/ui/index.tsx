import type {ButtonHTMLAttributes,ReactNode} from 'react';
import {Scissors,AlertCircle,Inbox} from 'lucide-react';
export function Brand(){return <div className="brand"><span className="brand-icon"><Scissors size={21}/></span><div><strong>Barber<span>OS</span></strong><small>GESTÃO DE BARBEARIAS</small></div></div>}
export function Button({className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>){return <button className={'btn '+className} {...props}/>}
export function Panel({title,description,children,className=''}:{title:string;description?:string;children?:ReactNode;className?:string}){return <section className={'panel '+className}><header><h2>{title}</h2>{description&&<p className="muted context-help">{description}</p>}</header>{children}</section>}
export function Alert({children}:{children:ReactNode}){return <div role="alert" className="alert"><AlertCircle size={18}/><span>{children}</span></div>}
export function Empty({children}:{children:ReactNode}){return <div className="empty"><Inbox size={20} aria-hidden="true"/><span>{children}</span></div>}
export function Status({children}:{children:ReactNode}){return <span className="status"><span/> {children}</span>}

export function RouteLoading(){return <div role="status" className="route-loading"><span className="skeleton"/><span className="skeleton"/><span>Carregando painel…</span></div>}
