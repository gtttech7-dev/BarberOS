import {nodeAdapter} from '../server-build/server/http/node-adapter.js';

export default function handler(req, res) {
  const url = new URL(req.url || '/', 'http://internal.invalid');
  if (!url.pathname.startsWith('/api/v1/')) {
    const route = url.searchParams.get('barberos_route');
    if (!route || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(route)) {
      res.writeHead(404, {'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({error:{code:'NOT_FOUND',message:'Rota não encontrada.'}}));
      return;
    }
    url.pathname = '/api/v1/' + route;
  }
  url.searchParams.delete('barberos_route');
  req.url = url.pathname + url.search;
  return nodeAdapter(req, res);
}
