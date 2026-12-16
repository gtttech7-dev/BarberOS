import {StrictMode} from 'react';import {createRoot} from 'react-dom/client';import {App} from './app/App';import './styles/main.css';
// Confirmation redirects may include temporary Auth credentials. Never import or persist them.
if(location.pathname==='/login'&&(location.hash||location.search)){history.replaceState(null,'','/login');}
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);

if(import.meta.env.PROD&&'serviceWorker' in navigator){void navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{/* app remains available online */})}

import './styles/design.css';
import './styles/forms-pos.css';

import './styles/rc15.css';

import "./styles/marketing-admin.css";

import './styles/platform-premium.css';
