/* RC16: only immutable, same-origin public assets. API and private HTML never enter Cache Storage. */
const CACHE = 'barberos-static-rc16-v1';
const MAX_BYTES = 500 * 1024 * 1024;
const MAX_ENTRIES = 2400;
const MAX_AGE = 90 * 24 * 60 * 60 * 1000;
// Limit individual buffered resources: never allocate hundreds of MiB in a worker.
const MAX_ASSET_BYTES = 25 * 1024 * 1024;
let writes = Promise.resolve();
const eligible = url => /^\/assets\/[\w.-]+\.(?:js|css|woff2|png|jpg|jpeg|webp|avif|svg)$/.test(url.pathname) || /^\/icons\/barber-(192|512)\.png$/.test(url.pathname) || url.pathname === '/offline.html';
function enqueue(operation) { writes = writes.catch(() => {}).then(operation); return writes.catch(() => {}); }
async function save(request, response) {
  if (!response.ok || response.type === 'opaque' || /no-store|private/i.test(response.headers.get('cache-control') || '')) return;
  // Bounded streaming read, including responses without Content-Length.
  const declared=Number(response.headers.get('content-length'));
  if(declared>MAX_ASSET_BYTES||!response.body)return;
  const reader=response.body.getReader(), chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_ASSET_BYTES){void reader.cancel().catch(()=>{});return;}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Blob(chunks);
  const headers = new Headers(response.headers);
  headers.set('x-barberos-cached-at', String(Date.now()));
  headers.set('x-barberos-cache-bytes', String(bytes.size));
  const cache = await caches.open(CACHE);
  await cache.delete(request);
  await cache.put(request, new Response(bytes, { status: response.status, statusText: response.statusText, headers }));
  const keys = await cache.keys();
  const records=[];for(const key of keys){const value=await cache.match(key);records.push({key,bytes:Number(value?.headers.get('x-barberos-cache-bytes')||0),created:Number(value?.headers.get('x-barberos-cached-at')||0)});if(value?.body)void value.body.cancel().catch(()=>{});}
  records.sort((a,b)=>a.created-b.created);
  let total = records.reduce((sum, record) => sum + record.bytes, 0), count = records.length;
  for (const record of records) {
    if (total <= MAX_BYTES && count <= MAX_ENTRIES && Date.now() - record.created <= MAX_AGE) continue;
    await cache.delete(record.key); total -= record.bytes; count--;
  }
}
self.addEventListener('install', event => {
  event.waitUntil(Promise.all(['/icons/barber-192.png','/icons/barber-512.png','/offline.html'].map(async path => {
    try { const request = new Request(new URL(path,self.location.origin)); const response = await fetch(request); await enqueue(() => save(request,response)); } catch { /* Installation never prevents safe online use. */ }
  })));
  // A running application chooses when to activate; never force-reload unsaved forms.
});
self.addEventListener('activate', event => event.waitUntil((async () => {
  const current = await caches.open(CACHE);
  for (const name of await caches.keys()) {
    if (!name.startsWith('barberos-static-') || name === CACHE) continue;
    const previous = await caches.open(name);
    // Preserve versioned files used by an older open tab, under the shared bounded budget.
    for (const request of await previous.keys()) {
      if (!eligible(new URL(request.url)) || await current.match(request)) continue;
      const response = await previous.match(request);
      if (response) await enqueue(() => save(request,response));
    }
    await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('message', event => {
  if (event.data === 'BARBEROS_UPDATE') self.skipWaiting();
  if (event.data === 'BARBEROS_CLEAR_STATIC') event.waitUntil(enqueue(() => caches.delete(CACHE)));
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(CACHE)).match('/offline.html')) || Response.error()));
    return;
  }
  if (!eligible(url) || url.search) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(request);
    if (hit && Date.now() - Number(hit.headers.get('x-barberos-cached-at') || 0) <= MAX_AGE) return hit;
    const response = await fetch(request);
    // The client may consume the original before this queued write starts.
    const copy = response.clone();
    event.waitUntil(enqueue(() => save(request,copy)));
    return response;
  })());
});
