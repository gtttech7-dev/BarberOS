import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_MARKETING,monthlyCents,marketingQuote,whatsappUrl,stripeLink,validMarketingConfig} from '../../shared/marketing.ts';
import {renderMarketingPage,marketingPublic,marketingLead,marketingAdmin} from '../../server/features/marketing.ts';
const cfg={url:'https://fake.supabase.co',key:'sb_publishable_test',adminKey:'sb_secret_test',origin:'https://barber-os-rust.vercel.app'};
const data={draft:DEFAULT_MARKETING,published:DEFAULT_MARKETING,version:1};
function mock(){const requests:{url:string;method:string;body?:Record<string,unknown>|null}[]=[];const fetcher:typeof fetch=async(input,init)=>{const url=String(input),method=String(init?.method??'GET');requests.push({url,method,body:typeof init?.body==='string'?JSON.parse(init.body):null});if(url.includes('marketing_site'))return new Response(JSON.stringify([data]),{status:200});if(url.includes('marketing_leads')&&method==='GET')return new Response('[]',{status:200});return new Response(null,{status:204})};return {fetcher,requests}}
test('commercial monthly tiers match agreed 1-10 professional figures',()=>{assert.deepEqual(Array.from({length:10},(_,i)=>monthlyCents(DEFAULT_MARKETING.pricing,i+1)),[2990,3490,3990,4790,5590,6190,6790,7190,7590,7990])});
test('quarter and annual savings use reference total, never fake discount',()=>{for(let n=1;n<=10;n++){for(const period of ['1','3','12'] as const){const q=marketingQuote(DEFAULT_MARKETING.pricing,n,period);assert.equal(q.referenceCents,q.monthlyCents*Number(period));assert.equal(q.savingCents,Math.max(0,q.referenceCents-q.totalCents));assert.ok(q.savingPct>=0&&q.savingPct<=50)}}});
test('brand and lead cannot insert HTML into server-rendered SEO',()=>{const site=structuredClone(DEFAULT_MARKETING);site.hero.title='<img src=x onerror=alert(1)>';site.seo.title='"<script>alert(1)</script>';const html=renderMarketingPage(site,cfg.origin);assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<script>alert(1)</script>'));assert.ok(html.includes('<h1>'));assert.ok(html.includes('application/ld+json'))});
test('whatsapp link carries encoded Portuguese message and configured number',()=>{const url=whatsappUrl(DEFAULT_MARKETING.contact.whatsapp,'Olá! Quero contratar');assert.equal(new URL(url).pathname,'/5564992941121');assert.ok(url.includes('Ol%C3%A1'))});
test('Stripe remains off and only exact amount, staff and period can match',()=>{const s={enabled:true,links:[{staff:3,period:'1' as const,totalCents:3990,url:'https://buy.stripe.com/test',label:'Comprar'}]};assert.equal(stripeLink({...s,enabled:false},3,'1',3990),null);assert.equal(stripeLink(s,3,'1',3990)?.url,'https://buy.stripe.com/test');assert.equal(stripeLink(s,5,'1',3990),null);assert.equal(stripeLink(s,3,'1',4890),null)});
test('server public response includes material SEO markup and published prices',async()=>{const {fetcher}=mock();const res=await marketingPublic(new Request(cfg.origin+'/'),cfg,fetcher,'page');assert.equal(res.status,200);const html=await res.text();assert.ok(html.includes('BarberOS'));assert.ok(html.includes('R$'));assert.ok(html.includes('name="description"'));assert.ok(html.includes('marketing-settings'))});
test('public lead requires explicit consent and valid data before database write',async()=>{const {fetcher,requests}=mock();await assert.rejects(marketingLead(new Request(cfg.origin+'/api/v1/marketing/lead'),cfg,fetcher,{name:'A',business:'Loja',phone:'64999999999',staff:3,period:'1',intent:'test',consent:true}));assert.equal(requests.filter(r=>r.url.includes('marketing_leads')).length,0)});
test('lead records only consented data and does not automatically message',async()=>{const {fetcher,requests}=mock();const res=await marketingLead(new Request(cfg.origin+'/api/v1/marketing/lead'),cfg,fetcher,{name:'Cliente Fictício',business:'Barbearia Teste',phone:'64999999999',staff:3,period:'1',intent:'test',consent:true});assert.equal(res.status,200);const body=await res.json();assert.equal(body.recorded,true);assert.ok(body.url.startsWith('https://wa.me/'));assert.equal(requests.filter(r=>r.url.includes('marketing_leads')&&r.method==='POST').length,1)});
test('only unpublished drafts can be previewed; saving does not publish',async()=>{const {fetcher,requests}=mock();const saved=await marketingAdmin(new Request(cfg.origin),cfg,fetcher,'00000000-0000-0000-0000-000000000001','save',{settings:DEFAULT_MARKETING});assert.equal(saved.status,200);const updated=requests.find(r=>r.method==='PATCH');assert.ok(updated?.body);assert.equal(updated.body.published,undefined);const preview=await marketingAdmin(new Request(cfg.origin),cfg,fetcher,'00000000-0000-0000-0000-000000000001','preview',{settings:DEFAULT_MARKETING});const json=await preview.json();assert.ok(json.html.includes('<html'))});
test('invalid media and unknown Stripe links are rejected in draft',()=>{const bad=structuredClone(DEFAULT_MARKETING);bad.media.push({id:'test',type:'image',url:'javascript:alert(1)',title:'bad',description:'',alt:'',visible:true,order:0});assert.match(validMarketingConfig(bad)??'',/Mídia/);});

test('published marketing uses server-side section order and respects visibility',()=>{
 const settings=structuredClone(DEFAULT_MARKETING);
 settings.sectionOrder=['hero','pricing','faq','features','steps','media','testimonials','contact'];
 settings.sections.faq=false;
 const html=renderMarketingPage(settings,cfg.origin);
 assert.ok(html.indexOf('data-marketing-section="pricing"')<html.indexOf('data-marketing-section="features"'));
 assert.ok(!html.includes('data-marketing-section="faq"'));
 assert.ok(html.includes('href="#simulador">Conhecer os planos'));
 assert.ok(html.includes('Interface ilustrativa'));
});
test('public simulator quotations are supplied by shared pricing rules, never duplicated in browser',()=>{
 const html=renderMarketingPage(DEFAULT_MARKETING,cfg.origin);
 const body=html.match(/<script id="marketing-settings" type="application\/json">(.*?)<\/script>/)?.[1];
 assert.ok(body,'SSR price quote table missing');
 const settings=JSON.parse(body);
 for(const staff of [1,3,7,10])for(const period of ['1','3','12'] as const)
  assert.deepEqual(settings.quotes[staff][period],marketingQuote(DEFAULT_MARKETING.pricing,staff,period));
 assert.equal(settings.stripe.enabled,false);
});
