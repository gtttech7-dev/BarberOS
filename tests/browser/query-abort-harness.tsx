import {StrictMode,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {cmd,QueryState,useQuery,type Row} from '../../src/features/management/common';
import {setQueryScope,clearQueryCache} from '../../src/lib/query-cache';
import {api} from '../../src/lib/api';

type RequestLog={action:string;filter:string;hasSignal:boolean;aborted:boolean};
declare global {interface Window {queryAbortReady:boolean;queryAbort:{setFilter:(value:string)=>void;setCount:(value:number)=>void;cmd:typeof cmd;api:typeof api;clearQueryCache:typeof clearQueryCache};queryAbortRequests:RequestLog[];legalRequiredEvents:number;}}
window.queryAbortRequests=[];window.legalRequiredEvents=0;
window.addEventListener('barberos-legal-required',()=>window.legalRequiredEvents++);
const actualFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{const body=JSON.parse(String(init?.body??'{}'));const record={action:String(body.action??''),filter:String(body.p?.filter??''),hasSignal:!!init?.signal,aborted:false};window.queryAbortRequests.push(record);init?.signal?.addEventListener('abort',()=>{record.aborted=true},{once:true});return actualFetch(input,init);};
setQueryScope('synthetic-abort-browser');
function Probe({filter,index}:{filter:string;index:number}){const query=useQuery<Row>('oper','catalog',{unit_id:'synthetic',filter});return <section data-testid={'probe-'+index}><QueryState {...query}/>{query.data&&<p data-testid={'value-'+index}>{String(query.data.value)}</p>}</section>;}
function Harness(){const [filter,setFilter]=useState('initial'),[count,setCount]=useState(2);useEffect(()=>{window.queryAbort={setFilter,setCount,cmd,api,clearQueryCache};window.queryAbortReady=true},[]);return <main>{Array.from({length:count},(_,index)=><Probe key={index} index={index} filter={filter}/>)}</main>;}
createRoot(document.getElementById('root')!).render(<StrictMode><Harness/></StrictMode>);
