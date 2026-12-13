import {settings} from '../server/integrations/supabase.ts';
import {adminClient} from '../server/features/commands.ts';
import {HttpError} from '../server/http/errors.ts';
// Local builds remain independent of secrets; Vercel must not publish an unconfigured API.
if(process.env.VERCEL==='1'){
 try{
  const cfg=settings();
  if(!cfg.url.startsWith('https://')||!cfg.origin.startsWith('https://'))throw new HttpError(503,'CONFIGURATION','SUPABASE_URL e APP_ORIGIN precisam usar HTTPS no Vercel.');
  adminClient(cfg,fetch);
  if(!cfg.bookingSecret||cfg.bookingSecret.length<32)throw new HttpError(503,'CONFIGURATION','Configure BOOKING_SECRET com o segredo original (mínimo 32 caracteres).');
  console.log('BarberOS: formato das cinco variáveis validado. Conectividade com Supabase ainda precisa ser testada.');
 }catch(e){console.error('BarberOS: publicação bloqueada: '+(e instanceof HttpError?e.message:'Configuração inválida. Confira as cinco variáveis.'));process.exitCode=1;}
}
