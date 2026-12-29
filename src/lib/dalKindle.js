import { getHighlights } from "./annotations.js";
import { getStatus } from "./library.js";
import { dopo } from "./oracoloKindle.js";
import { sulServerLocale } from "./iaLocale.js";

const base="/libri/book-companion/_Kindle/";
const normale = t => String(t || "").normalize().toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").trim();
const parole = t => " "+normale(t).replace(/[^\p{L}\d'-]+/gu," ").trim()+" ";

export function passaggi(books, get=getHighlights) {
  return books.flatMap(b=>get(b.id).filter(h=>h.kindle?.doc && !h.deleted && h.text)
    .map(h=>({...h,libro:b.id,titolo:b.title}))).sort((a,b)=>b.createdAt-a.createdAt);
}

export async function leggiNas(file) {
  if(!sulServerLocale()) throw Error();
  const r=await fetch(base+file,{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(r.status===404) return null;
  if(!r.ok) throw Error();
  return r.json();
}

export function ammessi(arch,id,doc,libri,stato=getStatus) {
  if(!arch || arch.id!==id || arch.documento!==doc || arch.versione!==1 || !Array.isArray(arch.schede)) return [];
  const corrente=libri.find(x=>x.id===id && x.documento===doc);
  if(!corrente) return [];
  return arch.schede.filter(c=>c?.azione==="profilo" && c.revisione===2 && typeof c.testo==="string"
    && typeof c.nome==="string" && Array.isArray(c.volumi) && c.volumi.every(b=>{
      const v=libri.find(x=>x.id===b.id && x.documento===b.documento);
      return v && v.id!==id && v.saga && v.saga===corrente.saga && v.serie===corrente.serie &&
        v.ordine===b.ordine && v.ordine>0 && v.ordine<corrente.ordine && v.stato==="read" && stato(v.id)==="read";
    }));
}

export function collegati(h,schede) {
  const pos=h.kindle.xp0?.match(/^\/body\/DocFragment\[(\d+)\]\/body(?:\/p\[(\d+)\])?/);
  const testo=parole(h.text);
  const visti=new Map();
  for(const c of schede){
    const epub=c.tipo==="epub";
    if(epub!==Boolean(h.kindle.xp0)) continue;
    const qui=epub && pos ? Number(pos[1]) : dopo(h.cfi,c.tipo)-1;
    if(!qui || !Number.isInteger(c.prima) || (c.prima<2 && !(c.prima===1 && c.volumi?.length))) continue;
    const fine=c.ultimoParagrafo;
    if(qui<c.prima && !(pos && qui===c.prima-1 && Number.isInteger(fine) && fine>0 && Number(pos[2])>fine)) continue;
    const alias=Array.isArray(c.alias)?c.alias:[];
    const nome=[c.nome,...alias].find(n=>typeof n==="string" && parole(n).trim().length>=3 && testo.includes(parole(n)));
    if(!nome) continue;
    const key=normale(nome), old=visti.get(key);
    if(!old || c.prima>old.prima || (c.prima===old.prima && (fine||0)>=(old.ultimoParagrafo||0))) visti.set(key,c);
  }
  return [...visti.values()];
}

export async function approfondisci(h) {
  const doc=h.kindle.doc;
  if(!/^[a-f0-9]{32}$/.test(doc)) return [];
  const [a,catalogo]=await Promise.all([leggiNas("profili-"+doc+".json"),leggiNas("bookcompanion.json")]);
  return collegati(h,ammessi(a,h.libro,doc,catalogo?.libri||[]));
}
