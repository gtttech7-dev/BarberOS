import {pathToFileURL} from 'node:url';
// Offline operator tool. Never import into the API or frontend. No secrets in .env.local.
export async function recover(env,transport=fetch){
 const url=env.BARBEROS_RECOVERY_PROJECT_URL, key=env.BARBEROS_RECOVERY_SERVICE_ROLE, id=env.BARBEROS_RECOVERY_USER_ID, email=env.BARBEROS_RECOVERY_EXPECTED_EMAIL, password=env.BARBEROS_RECOVERY_PASSWORD;
 if(!url||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!id||!(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))||env.BARBEROS_RECOVERY_CONFIRM!==`${url}/${id}`||!email||!password||password.length<12||Buffer.byteLength(password,'utf8')>72||!key)throw Error('Configuração ou confirmação de recuperação inválida.');
 try{if(key.split('.').length!==3||JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role!=='service_role')throw Error();}catch{throw Error('Use a chave legada service_role do projeto dedicado apenas nesta execução administrativa.');}
 const target=url+'/auth/v1/admin/users/'+id, headers={apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'};
 const before=await transport(target,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});if(!before.ok)throw Error(`Consulta administrativa recusada (HTTP ${before.status}).`);
 const user=await before.json();if(user.id!==id||typeof user.email!=='string'||user.email.toLowerCase()!==email.trim().toLowerCase())throw Error('Identidade não confere. Nenhuma alteração solicitada.');
 const result=await transport(target,{method:'PUT',headers,body:JSON.stringify({password}),redirect:'error',signal:AbortSignal.timeout(15000)});if(!result.ok)throw Error(`Redefinição recusada (HTTP ${result.status}).`);
 if((await result.json()).id!==id)throw Error('Resposta inesperada: confirme o estado no painel antes de repetir.');
 return id;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{await recover(process.env);console.log('Redefinição aceita pelo Auth. Verifique a revogação, a identidade e o novo login; registre a operação.');}catch{console.error('Recuperação não confirmada. Confira configuração e identidade no painel; não repita cegamente. Nenhum segredo foi exibido.');process.exitCode=1;}}
