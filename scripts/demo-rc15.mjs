// Local synthetic demo: no hosted Supabase credentials, no production mutations.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const children=[];
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const child of children)child.kill();process.exitCode=code;}
for(const [name,args] of [['banco e API',['--experimental-strip-types','tests/isolated-db/http-harness.mjs']],['interface',['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort']]]){
 const child=spawn(process.execPath,args,{cwd:root,stdio:'inherit',env:{...process.env,BARBEROS_TEST_ORIGIN:'http://127.0.0.1:5173',BARBEROS_TEST_API_PORT:'8787',BARBEROS_TEST_RELEASE:'rc15',BARBEROS_TEST_SOURCE_ROOT:root}});children.push(child);
 child.on('error',error=>{console.error(name+': '+error.message);stop(1);});
 child.on('exit',code=>{if(!stopping){console.error(name+' encerrou.');stop(code??1);}});
}
console.log('\nDemo RC15 local: http://127.0.0.1:5173\nAguarde LOCAL_FIXTURE_READY. Login: owner-a@example.invalid\nSenha fictícia: TesteRC15!2026\nDados descartados ao encerrar. Supabase Auth é simulado. Ctrl+C encerra a demo.\n');
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
