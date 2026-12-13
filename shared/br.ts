export const digits=(v:string)=>v.replace(/\D/g,'');
export function phoneMask(v:string){const raw=digits(v);const d=((raw.length===12||raw.length===13)&&raw.startsWith('55')?raw.slice(2):raw).slice(0,11);return d.length<=2?d:`(${d.slice(0,2)}) ${d.slice(2,d.length>10?7:6)}${d.length>(d.length>10?7:6)?'-'+d.slice(d.length>10?7:6):''}`;}
export function cpfMask(v:string){return digits(v).slice(0,11).replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3})(\d)/,'$1.$2').replace(/(\.\d{3})(\d)/,'$1-$2');}
export function cnpjMask(v:string){return digits(v).slice(0,14).replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3})(\d)/,'$1.$2').replace(/(\.\d{3})(\d)/,'$1/$2').replace(/(\/\d{4})(\d)/,'$1-$2');}
export function cepMask(v:string){return digits(v).slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2');}
export function cents(v:string):number {const s=v.trim().replace(/^R\$\s*/,'').replace(/\s/g,'');if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))throw Error('Informe um valor em reais válido (ex.: 50,00).');const [whole,fraction='']=s.replace(/\./g,'').split(',');const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(!Number.isSafeInteger(n)||n<0)throw Error('Valor fora do limite.');return n;}
export const reais=(v:unknown)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v??0)/100);
export function phoneDigits(v:string){let d=digits(v);if((d.length===12||d.length===13)&&d.startsWith('55'))d=d.slice(2);if(!/^\d{10,11}$/.test(d))throw Error('Informe o telefone com DDD.');return d;}
