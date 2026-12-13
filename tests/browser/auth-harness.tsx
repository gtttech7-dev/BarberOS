import {useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {AuthProvider,useAuth} from '../../src/features/auth/session';
function Probe(){const auth=useAuth();useEffect(()=>{Object.assign(window,{authHarness:auth,authHarnessReady:true});},[auth]);return <p data-testid="current-session">{auth.session?.context.user.id??'signed-out'}</p>;}
createRoot(document.getElementById('root')!).render(<AuthProvider><Probe/></AuthProvider>);
