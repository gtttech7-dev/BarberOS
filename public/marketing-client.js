(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 const raw=el('marketing-settings');if(!raw)return;
 let cfg;try{cfg=JSON.parse(raw.textContent||'{}')}catch{return}
 document.documentElement.style.setProperty('--accent', /^#[0-9a-fA-F]{6}$/.test(cfg.brand.accent)?cfg.brand.accent:'#b37b48');
 if(Array.isArray(cfg.sectionOrder)){const main=el('conteudo');for(const key of cfg.sectionOrder){const item=document.querySelector('[data-marketing-section=\"'+key+'\"]');if(item)main?.appendChild(item)}}
 const q=cfg.pricing,staffInput=el('mk-staff'),selected=()=>document.querySelector('input[name="mk-period"]:checked')?.value||'1';
 const number=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
 const monthly=s=>{if(s<=1)return q.soloCents;if(s<=q.included)return Math.round(q.soloCents+(q.teamCents-q.soloCents)*(s-1)/(q.included-1));let total=q.teamCents;for(let i=q.included+1;i<=s;i++){const band=q.bands.find(b=>i>=b.from&&i<=b.to);if(!band)return null;total+=band.incrementCents}return total};
 let intent='test',currentQuote=null;
 const quote=(s,period)=>{const m=monthly(s);if(m===null)return null;const reference=m*Number(period);let total=reference;if(period!=='1'){const rule=q.periods[period];if(rule.mode==='fixed'&&rule.fixedTotals[String(s)]!==undefined)total=rule.fixedTotals[String(s)];else total=Math.round(reference*(1-rule.discountPct/100))}return {monthly:m,total,reference,saving:Math.max(0,reference-total),percentage:reference?Math.round(1000*(reference-total)/reference)/10:0,months:Number(period),s,period}};
 const msg=(template,x)=>template.replace(/\{staff\}/g,String(x.s)).replace(/\{period\}/g,x.period==='1'?'1 mês':x.period==='3'?'3 meses':'1 ano').replace(/\{total\}/g,number(x.total));
 const whats=(message)=>{const phone=String(cfg.contact.whatsapp||'').replace(/\D/g,'');return /^\d{12,13}$/.test(phone)?`https://wa.me/${phone}?text=${encodeURIComponent(message)}`:''};
 const compatible=()=>{if(!cfg.stripe.enabled||!currentQuote)return null;const l=cfg.stripe.links.find(x=>x.staff===currentQuote.s&&x.period===currentQuote.period&&x.totalCents===currentQuote.total);if(!l)return null;try{const u=new URL(l.url);if(u.protocol==='https:'&&['buy.stripe.com','checkout.stripe.com'].includes(u.hostname))return l}catch{}return null};
 function update(){const s=Number(staffInput?.value||3),period=selected();currentQuote=quote(s,period);if(!currentQuote)return;const x=currentQuote;
 if(el('mk-staff-label'))el('mk-staff-label').textContent=String(s);
 if(el('mk-total'))el('mk-total').textContent=number(x.total);
 if(el('mk-term'))el('mk-term').textContent=`Total por ${period==='1'?'1 mês':period==='3'?'3 meses':'1 ano'}`;
 if(el('mk-per-month'))el('mk-per-month').textContent=number(Math.round(x.total/x.months));
 if(el('mk-per-staff'))el('mk-per-staff').textContent=number(Math.round(x.total/x.months/s));
 const saving=el('mk-savings');if(saving){saving.hidden=x.saving<=0;saving.textContent=x.saving>0?`Você economiza ${number(x.saving)} (${x.percentage.toLocaleString('pt-BR')}%)`:'';}
 const stripe=el('mk-stripe'),link=compatible();if(stripe){stripe.hidden=!link;if(link){stripe.href=link.url;stripe.textContent=link.label||'Contratar com Stripe';stripe.target='_blank';stripe.rel='noopener noreferrer'}}
 if(el('mk-contact-direct'))el('mk-contact-direct').href=whats(msg(intent==='test'?cfg.contact.testMessage:cfg.contact.buyMessage,x));
 }
 staffInput?.addEventListener('input',update);document.querySelectorAll('input[name="mk-period"]').forEach(x=>x.addEventListener('change',update));
 document.querySelectorAll('[data-intent]').forEach(button=>button.addEventListener('click',()=>{intent=button.dataset.intent||'test';document.querySelectorAll('.mk-contact-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.intent===intent)));const status=el('mk-contact-status');if(status)status.textContent='';update()}));
 el('mk-buy')?.addEventListener('click',()=>{intent='buy';document.querySelectorAll('.mk-contact-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.intent==='buy')));update()});
 const filter=el('mk-faq-filter');filter?.addEventListener('input',()=>{let count=0;const term=filter.value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');document.querySelectorAll('[data-faq]').forEach(x=>{const v=x.dataset.faq.normalize('NFD').replace(/[\u0300-\u036f]/g,'');x.hidden=!v.includes(term);if(!x.hidden)count++});if(el('mk-faq-empty'))el('mk-faq-empty').hidden=count>0});
 const themeBtn=el('mk-theme');let saved=null;try{saved=localStorage.getItem('barberos-marketing-theme')}catch{}let mode=['system','light','dark'].includes(saved)?saved:'system';function theme(){document.body.dataset.theme=mode;themeBtn.textContent=mode==='system'?'Tema: sistema':mode==='light'?'Tema: claro':'Tema: escuro';themeBtn.setAttribute('aria-label','Alterar tema. Atual: '+mode)}themeBtn?.addEventListener('click',()=>{mode=mode==='system'?'light':mode==='light'?'dark':'system';try{localStorage.setItem('barberos-marketing-theme',mode)}catch{}theme()});theme();
 const f=el('mk-lead-form');f?.addEventListener('submit',async ev=>{ev.preventDefault();if(!currentQuote)return;const submit=el('mk-contact-submit'),status=el('mk-contact-status'),data=new FormData(f);const message=msg(intent==='test'?cfg.contact.testMessage:cfg.contact.buyMessage,currentQuote),destination=whats(message);if(!destination){status.textContent='WhatsApp comercial não configurado.';return}
 const payload={name:String(data.get('name')||'').trim(),business:String(data.get('business')||'').trim(),phone:String(data.get('phone')||''),consent:data.get('consent')==='on',website:String(data.get('website')||''),staff:currentQuote.s,period:currentQuote.period,intent};
 submit.disabled=true;status.textContent='Registrando seu interesse…';
 // Opening a new tab during this real user gesture avoids popup blockers after await.
 const a=document.createElement('a');a.href=destination;a.target='_blank';a.rel='noopener noreferrer';document.body.appendChild(a);a.click();a.remove();try{const res=await fetch('/api/v1/marketing/lead',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!res.ok)throw new Error('Registro indisponível');status.textContent='Interesse registrado. Envie sua mensagem na conversa do WhatsApp.'}catch{status.textContent='Não foi possível registrar o interesse. Você ainda pode falar pelo WhatsApp.'}finally{{const link=document.createElement('a');link.href=destination;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Abrir WhatsApp novamente';status.append(' ',link)}submit.disabled=false}});
 update();
})();
