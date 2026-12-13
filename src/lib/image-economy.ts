export type PublicImageKind='logo'|'cover'|'gallery';
export function imageTarget(kind:PublicImageKind){return {logo:50_000,cover:200_000,gallery:100_000}[kind];}
const encode=(canvas:HTMLCanvasElement,quality:number)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Não foi possível preparar a imagem.')),'image/webp',quality));
// Canvas removes metadata and WebP preserves logo alpha; keep the crop and prefer quality over tiny files.
export async function compressPublicImage(canvas:HTMLCanvasElement,kind:PublicImageKind):Promise<Blob>{
 const target=imageTarget(kind);let best:Blob|undefined;let source=canvas;
 for(let round=0;round<3;round++){
  for(const quality of [0.82,0.72,0.62,0.52]){const blob=await encode(source,quality);if(!['image/webp','image/png','image/jpeg'].includes(blob.type))throw Error('Formato final de imagem inválido.');if(!best||blob.size<best.size)best=blob;if(blob.size<=target)return blob;}
  if(round===2)break;
  const next=document.createElement('canvas');next.width=Math.max(1,Math.round(source.width*0.8));next.height=Math.max(1,Math.round(source.height*0.8));const ctx=next.getContext('2d');if(!ctx)break;ctx.drawImage(source,0,0,next.width,next.height);source=next;
 }
 if(!best||best.size>1_048_576)throw Error('Imagem final acima de 1 MB. Escolha uma imagem menor.');return best;
}
