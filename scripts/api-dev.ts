import {createServer} from 'node:http';
import {nodeAdapter} from '../server/http/node-adapter.ts';
createServer(nodeAdapter).listen(8787,'127.0.0.1',()=>console.log('API local: http://127.0.0.1:8787'));
