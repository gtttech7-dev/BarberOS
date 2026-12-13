import {spawnSync} from 'node:child_process';
if(!process.env.BARBEROS_TEST_DATABASE_URL){console.error('Defina BARBEROS_TEST_DATABASE_URL para um banco Supabase de homologação/local, nunca produção.');process.exit(1)}
const result=spawnSync('psql',['-X','-v','ON_ERROR_STOP=1','-f','supabase/tests/01_isolation.sql'],{env:{...process.env,PGDATABASE:process.env.BARBEROS_TEST_DATABASE_URL},stdio:'inherit'});if(result.error)console.error('psql indisponível');process.exitCode=result.status??1;
