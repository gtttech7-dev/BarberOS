// Read-only catalog report on a freshly reconstructed synthetic database.
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createFixture} from './runtime.mjs';
import {outputRoot} from './paths.mjs';
const fx=await createFixture({seed:false});
try{
 const rows=(await fx.pg.query("select p.oid,n.nspname schema,p.proname name,pg_get_function_identity_arguments(p.oid) args,p.prosecdef security_definer,has_function_privilege('authenticated',p.oid,'execute') authenticated,has_function_privilege('anon',p.oid,'execute') anon,pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','private') order by n.nspname,p.proname,p.oid")).rows;
 const byName=new Map();for(const row of rows){const key=row.schema+'.'+row.name;byName.set(key,[...(byName.get(key)||[]),row]);row.calls=[...new Set([...row.definition.matchAll(/\b(private|public)\.([a-z0-9_]+)\s*\(/gi)].map(m=>m[1]+'.'+m[2]))].filter(x=>x!==key);}
 const reaches=(row,target,seen=new Set())=>{const key=row.schema+'.'+row.name;if(key===target)return true;if(seen.has(row.oid))return false;seen.add(row.oid);return row.calls.some(call=>(byName.get(call)||[]).some(next=>reaches(next,target,seen)));};
 for(const row of rows)row.reachesReadyActor=reaches(row,'private.ready_actor');
 await writeFile(path.join(outputRoot,'security-definer-catalog.json'),JSON.stringify({synthetic:true,method:'Conservative static qualified-call graph; does not establish guard dominance',functions:rows},null,2));
 console.log(JSON.stringify(rows.filter(x=>x.security_definer&&x.authenticated&&!x.reachesReadyActor).map(({schema,name,args,calls,anon})=>({schema,name,args,calls,anon})),null,2));
}finally{await fx.pg.close();}
