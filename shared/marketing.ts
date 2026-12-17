/** Public marketing catalogue, separate from any tenant subscription/club plan. */
export type MarketingPeriod='1'|'3'|'12';
export type MarketingMedia={id:string;type:'image'|'video'|'youtube';url:string;title:string;description:string;alt:string;visible:boolean;order:number};
export type MarketingFAQ={id:string;category:string;question:string;answer:string;visible:boolean};
export type MarketingFeature={id:string;title:string;description:string;icon:string;visible:boolean};
export type MarketingTestimonial={id:string;author:string;quote:string;role:string;visible:boolean};
export type MarketingBand={from:number;to:number;incrementCents:number};
export type MarketingPeriodRule={mode:'percent'|'fixed';discountPct:number;fixedTotals:Record<string,number>};
export type MarketingSettings={
 brand:{name:string;logoUrl:string;faviconUrl:string;accent:string};
 seo:{title:string;description:string;imageUrl:string;canonicalOrigin:string};
 contact:{whatsapp:string;testMessage:string;buyMessage:string;mode:'direct'|'form';testDays:number};
 hero:{eyebrow:string;title:string;description:string;primaryLabel:string;secondaryLabel:string};
 sections:Record<string,boolean>;sectionOrder:string[];
 sectionTitles:Record<string,string>;
 pricing:{soloCents:number;teamCents:number;included:number;maxStaff:number;bands:MarketingBand[];periods:Record<'3'|'12',MarketingPeriodRule>;soloTitle:string;teamTitle:string;soloDescription:string;teamDescription:string};
 stripe:{enabled:boolean;links:{staff:number;period:MarketingPeriod;totalCents:number;url:string;label:string}[]};
 features:MarketingFeature[];faq:MarketingFAQ[];media:MarketingMedia[];testimonials:MarketingTestimonial[];
};
export const DEFAULT_MARKETING:MarketingSettings={
 brand:{name:'BarberOS',logoUrl:'',faviconUrl:'',accent:'#c68a55'},
 seo:{title:'BarberOS | Sistema para barbearias com agenda e gestão',description:'Agenda online, financeiro, clientes, estoque e equipe em um único sistema para sua barbearia.',imageUrl:'',canonicalOrigin:''},
 contact:{whatsapp:'5564992941121',testMessage:'Olá! Quero solicitar o teste grátis de 3 dias do BarberOS. Minha barbearia tem {staff} profissionais.',buyMessage:'Olá! Quero contratar o BarberOS para {staff} profissionais pelo período de {period}. Valor simulado: {total}.',mode:'form',testDays:3},
 hero:{eyebrow:'GESTÃO INTELIGENTE PARA BARBEARIAS',title:'Sua barbearia organizada. Seu negócio no controle.',description:'Agenda, clientes, caixa, estoque, comissões e relatórios em um único lugar. Mais tempo para você atender e crescer.',primaryLabel:'Testar grátis por 3 dias',secondaryLabel:'Conhecer os planos'},
 sections:{hero:true,features:true,steps:true,media:true,pricing:true,faq:true,contact:true,testimonials:false},sectionOrder:['hero','features','steps','media','pricing','faq','testimonials','contact'],
 sectionTitles:{features:'Tudo para administrar a sua barbearia',steps:'Começar é simples',media:'Conheça o BarberOS por dentro',pricing:'Um plano do tamanho da sua equipe',faq:'Dúvidas frequentes',contact:'Pronto para organizar sua barbearia?'},
 pricing:{soloCents:2990,teamCents:3990,included:3,maxStaff:10,bands:[{from:4,to:5,incrementCents:800},{from:6,to:7,incrementCents:600},{from:8,to:10,incrementCents:400}],periods:{'3':{mode:'percent',discountPct:8,fixedTotals:{'1':8490,'3':10990}},'12':{mode:'percent',discountPct:16.6667,fixedTotals:{'1':29900,'3':39900}}},soloTitle:'Solo',teamTitle:'Equipe',soloDescription:'Para quem atende sozinho',teamDescription:'Até 3 profissionais e desconto nas vagas adicionais'},
 stripe:{enabled:false,links:[]},
 features:[{id:'agenda',title:'Agenda inteligente',description:'Organize horários, serviços e profissionais sem confusão.',icon:'calendar',visible:true},{id:'booking',title:'Agendamento público',description:'Seus clientes escolhem horários disponíveis na página da barbearia.',icon:'globe',visible:true},{id:'finance',title:'Caixa e financeiro',description:'Acompanhe recebimentos, despesas e fechamento diário.',icon:'wallet',visible:true},{id:'inventory',title:'Estoque e vendas',description:'Controle produtos, movimentações e vendas no mesmo sistema.',icon:'package',visible:true},{id:'team',title:'Equipe e comissões',description:'Organize profissionais, permissões e comissões.',icon:'users',visible:true},{id:'reports',title:'Relatórios',description:'Veja resultados e horários de maior movimento.',icon:'chart',visible:true},{id:'loyalty',title:'Fidelidade e clube',description:'Tenha recursos para programas de fidelidade e assinaturas.',icon:'star',visible:true},{id:'custom',title:'Seu espaço, sua identidade',description:'Personalize a página pública de agendamento da barbearia.',icon:'paint',visible:true}],
 faq:[{id:'what',category:'Conhecendo o BarberOS',question:'O que é o BarberOS?',answer:'Um sistema de gestão para barbearias com agenda, clientes, serviços, financeiro, estoque e equipe.',visible:true},{id:'trial',category:'Teste grátis',question:'Como solicito o teste de 3 dias?',answer:'Fale pelo WhatsApp. O teste é liberado manualmente e começa quando seu acesso for ativado.',visible:true},{id:'card',category:'Teste grátis',question:'Preciso cadastrar cartão para pedir o teste?',answer:'Não. O pedido de teste é feito diretamente pelo WhatsApp.',visible:true},{id:'login',category:'Contratação e acesso',question:'Como recebo meu acesso?',answer:'Depois de combinar a contratação ou o teste, você recebe as instruções e as credenciais de acesso.',visible:true},{id:'staff',category:'Planos',question:'Quem conta como profissional?',answer:'Quem possui agenda de atendimentos, incluindo o proprietário quando ele também atende.',visible:true},{id:'extra',category:'Planos',question:'Posso aumentar a equipe depois?',answer:'Sim. Solicite a alteração do plano pelo WhatsApp; os valores adicionais podem ser simulados nesta página.',visible:true},{id:'term',category:'Planos',question:'Como funcionam os planos de 3 e 12 meses?',answer:'O simulador mostra o valor total, equivalente mensal e desconto. A contratação é combinada pelo WhatsApp.',visible:true},{id:'mobile',category:'Uso do sistema',question:'Consigo usar pelo celular?',answer:'Sim. O BarberOS foi desenvolvido com interface adaptada ao celular e computador.',visible:true},{id:'booking',category:'Agendamento',question:'Meu cliente agenda pela internet?',answer:'A barbearia pode disponibilizar uma página pública para que clientes escolham serviços e horários.',visible:true},{id:'help',category:'Suporte',question:'Como falo com o suporte?',answer:'Você pode entrar em contato pelo WhatsApp comercial indicado nesta página.',visible:true}],media:[],testimonials:[]
};
export function centsBR(value:number):string{return (value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});}
export function monthlyCents(pricing:MarketingSettings['pricing'],staff:number):number{
 if(!Number.isInteger(staff)||staff<1||staff>pricing.maxStaff)throw Error('Quantidade de profissionais inválida.');
 if(staff===1)return pricing.soloCents;
 if(staff<=pricing.included)return Math.round(pricing.soloCents+(pricing.teamCents-pricing.soloCents)*(staff-1)/(pricing.included-1));
 let total=pricing.teamCents;
 for(let i=pricing.included+1;i<=staff;i++){const band=pricing.bands.find(b=>i>=b.from&&i<=b.to);if(!band)throw Error('Adicional não configurado para esta quantidade.');total+=band.incrementCents;}
 return total;
}
export function marketingQuote(p:MarketingSettings['pricing'],staff:number,period:MarketingPeriod){
 const monthly=monthlyCents(p,staff),months=Number(period),reference=monthly*months;
 let total=reference;
 if(period!=='1'){
  const rule=p.periods[period];const fixed=rule.fixedTotals[String(staff)];
  if(rule.mode==='fixed'&&fixed!=null)total=fixed;
  else total=Math.round(reference*(1-rule.discountPct/100));
 }
 total=Math.max(0,total);const saving=Math.max(0,reference-total);
 return {staff,period,monthlyCents:monthly,months,totalCents:total,referenceCents:reference,savingCents:saving,savingPct:reference?Math.round(saving/reference*1000)/10:0,equivalentMonthlyCents:Math.round(total/months),perStaffMonthlyCents:Math.round(total/months/staff)};
}
export function whatsappUrl(number:string,message:string):string{const digits=number.replace(/\D/g,'');if(!/^\d{12,13}$/.test(digits))return '';return 'https://wa.me/'+digits+'?text='+encodeURIComponent(message);}
export function messageFor(template:string,staff:number,period:MarketingPeriod,totalCents:number){return template.replace(/\{staff\} profissionais/g,staff===1?'1 profissional':staff+' profissionais').replace(/\{staff\}/g,String(staff)).replace(/\{period\}/g,period==='1'?'1 mês':period==='3'?'3 meses':'1 ano').replace(/\{total\}/g,centsBR(totalCents));}
export function youtubeEmbed(url:string):string|null{try{const u=new URL(url);if(['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)){const id=u.pathname.startsWith('/shorts/')?u.pathname.split('/')[2]:u.searchParams.get('v');if(id&&/^[a-zA-Z0-9_-]{11}$/.test(id))return 'https://www.youtube-nocookie.com/embed/'+id;}if(u.hostname==='youtu.be'&&/^[a-zA-Z0-9_-]{11}$/.test(u.pathname.slice(1)))return 'https://www.youtube-nocookie.com/embed/'+u.pathname.slice(1);}catch{}return null;}
export function safeMediaUrl(raw:string):boolean {try{const u=new URL(raw);return u.protocol==='https:'&&(!u.username&&!u.password)&&u.hostname.length>4&&!/(^|\.)localhost$/.test(u.hostname);}catch{return false;}}
export function stripeLink(s:MarketingSettings['stripe'],staff:number,period:MarketingPeriod,totalCents:number){if(!s.enabled)return null;const link=s.links.find(l=>l.staff===staff&&l.period===period&&l.totalCents===totalCents);if(!link)return null;try{const u=new URL(link.url);return u.protocol==='https:'&&['buy.stripe.com','checkout.stripe.com'].includes(u.hostname)?{url:link.url,label:link.label||'Contratar com Stripe'}:null;}catch{return null;}}
export function validMarketingConfig(v:MarketingSettings):string|null {
 if(!v.brand.name.trim()||!v.hero.title.trim()||!/^#[0-9A-Fa-f]{6}$/.test(v.brand.accent))return 'Confira a identidade visual.';
 if(v.pricing.included!==3||v.pricing.soloCents<0||v.pricing.teamCents<v.pricing.soloCents||v.pricing.maxStaff<3||v.pricing.maxStaff>30)return 'Confira preços base e limites.';
 for(let s=1;s<=v.pricing.maxStaff;s++)try{monthlyCents(v.pricing,s);}catch{return 'Faltam regras para profissionais adicionais.';}
 for(const term of ['3','12'] as const){const rule=v.pricing.periods[term];if(!rule||!Number.isFinite(rule.discountPct)||rule.discountPct<0||rule.discountPct>50)return 'Confira o desconto '+term+' meses.';for(const [key,n] of Object.entries(rule.fixedTotals)){if(!/^\d+$/.test(key)||Number(key)<1||Number(key)>v.pricing.maxStaff||!Number.isInteger(n)||n<0)return 'Valor fixo inválido.';}}
 for(const m of v.media){if(m.visible&&(m.type==='youtube'?!youtubeEmbed(m.url):!safeMediaUrl(m.url)))return 'Mídia com endereço inválido.';}
 for(const u of [v.brand.logoUrl,v.brand.faviconUrl,v.seo.imageUrl])if(u&&!safeMediaUrl(u))return 'Imagem de identidade com endereço inválido.';
 for(const l of v.stripe.links)if((v.stripe.enabled||l.url)&&(!stripeLink({...v.stripe,enabled:true},l.staff,l.period,l.totalCents)||l.totalCents<0))return 'Confira os links do Stripe.';
 if(v.contact.whatsapp&&!/^\d{12,13}$/.test(v.contact.whatsapp.replace(/\D/g,'')))return 'WhatsApp inválido: informe DDI e DDD.';
 return null;
}
