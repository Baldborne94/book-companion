import { useEffect, useMemo, useState } from "react";
import { C, FONT_TITLE, F } from "../data/constants.js";
import { passaggi, approfondisci, leggiNas } from "../lib/dalKindle.js";
import { ultimoDelleNote } from "../lib/noteKindle.js";

const data = n => n ? new Date(n).toLocaleString("it-IT",{dateStyle:"medium",timeStyle:"short"}) : "Mai";
const cerca = (t,q) => t.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase());
const azione = attiva => ({color:attiva?C.accent:C.text,border:"1px solid "+(attiva?C.accent:C.border),
  borderRadius:22,padding:"9px 16px",minHeight:44,background:attiva?C.dim:C.surface,fontSize:F.piccolo});
const blocco = () => ({background:C.card,border:"1px solid "+C.border,borderRadius:18,padding:18,marginBlock:14,overflowWrap:"anywhere"});
const riga = {display:"flex",alignItems:"center",flexWrap:"wrap",gap:10,justifyContent:"space-between"};
function Passaggio({h,onReadAt}){
  const [v,set]=useState(null);
  return <article style={blocco()}>
    <div style={{...riga,color:C.accent}}><strong>{h.titolo}</strong><small style={{color:C.muted}}>{h.createdAt?data(h.createdAt):""}</small></div>
    <blockquote style={{borderLeft:"3px solid "+C.arcane,paddingLeft:14,margin:"15px 0",whiteSpace:"pre-wrap"}}>{h.text}</blockquote>
    {h.note && <p style={{whiteSpace:"pre-wrap",color:C.green}}>Nota · {h.note}</p>}
    <div style={riga}>
      <button style={azione(true)} disabled={v==="attesa"} onClick={async()=>{
        if(Array.isArray(v)&&v.length) return set(null);
        set("attesa");
        try {set(await approfondisci(h));} catch {set("errore");}
      }}>{v==="attesa"?"Cerco le schede…":v?.length && Array.isArray(v)?"Chiudi schede":"Approfondisci gratis"}</button>
      {h.cfi && <button style={azione(false)} onClick={()=>onReadAt(h.libro,h.cfi)}>Torna al passo ›</button>}
    </div>
    <div role="status">
      {v==="errore" && <p>NAS non raggiungibile. Puoi riprovare quando sei in rete.</p>}
      {Array.isArray(v) && !v.length && <p>Nessuna scheda verificabile per i nomi in questo passaggio. Nessun addebito.</p>}
      {Array.isArray(v) && v.map((c,i)=><section key={i}><h3 style={{color:C.accent}}>{c.nome}</h3>
        <div style={{whiteSpace:"pre-wrap"}}>{c.testo}</div>
        {!!c.volumi.length && <small>Include {c.volumi.length} volumi precedenti già letti.</small>}</section>)}
    </div>
  </article>;
}

function Pannello({q}){
  const [p,set]=useState(null);
  const [giro,aggiorna]=useState(0);
  useEffect(()=>{
    let vivo=true;
    leggiNas("pannello.json").then(x=>{if(vivo)set(x||false);}).catch(()=>{if(vivo)set(false);});
    return ()=>{vivo=false;};
  },[giro]);
  const righe=p?.fonti||[];
  const conta=lista=>new Set(lista.map(x=>x.saga)).size;
  return <>
    <div style={riga}><span>Ultima sincronizzazione delle note · {data(ultimoDelleNote()?.ora*1000)}</span>
      <button style={azione(false)} onClick={()=>{set(null);aggiorna(giro+1);}}>Aggiorna stato</button></div>
    {p===null?<p role="status">Controllo il NAS…</p>:!p?<p role="status">Stato non disponibile. Apri la biblioteca sul NAS e controlla la connessione al servizio PC.</p>:<>
      <section style={blocco()}>
        <div style={{...riga,color:C.accent}}><strong>IA {p.iaPausa?"in pausa":"abilitata"}</strong>
          <strong>Wiki {p.wikiPausa?"in pausa":"abilitate"}</strong></div>
        <p>Ultimo rapporto del PC · {data(p.ora*1000)}</p>
        <p>{conta(righe.filter(x=>x.numero>0))} saghe con almeno una fonte su {conta(righe)}</p>
        <small style={{color:C.muted}}>Wikipedia, i siti degli autori e degli editori forniscono termini di ricerca. Wikidata fornisce titoli alternativi. Nessun articolo viene mostrato integralmente. Le schede sul Kindle dipendono dalla sincronizzazione e dal punto raggiunto.</small>
      </section>
      <h3>Libri e schede</h3>
      {p.libri.filter(x=>cerca(x.titolo,q)).map(x=><section key={x.id} style={blocco()}>
        <strong>{x.titolo}</strong> · {x.stato==="reading"?"In lettura":"In preparazione"}
        <div>{x.errore?"Edizione o testo non verificabile":x.schede+" schede salvate · "+x.candidati+" nomi individuati · "+(x.glossario||0)+" schede dal glossario"}</div>
      </section>)}
      <h3>Fonti per saga</h3>
      {righe.filter(x=>cerca(x.saga+" "+x.fonte,q)).map(x=><div key={x.saga+x.fonte} style={{...riga,paddingBlock:12,borderBottom:"1px solid "+C.border}}>
        <span>{x.saga} · {x.fonte}</span><small style={{color:x.numero?C.green:C.muted}}>{x.numero.toLocaleString("it-IT")} {["lingue","wikidata","wikipedia","autore","editore"].includes(x.fonte)?"termini":"voci"} · {x.stato}</small>
      </div>)}
    </>}
  </>;
}

export default function DalKindle({books,onClose,onReadAt}){
  const [stato,cambia]=useState(false),[q,filtro]=useState(""),[n,limite]=useState(20);
  const [giro,ricarica]=useState(0);
  const tutti=useMemo(()=>passaggi(books),[books,giro]);
  const lista=tutti.filter(h=>cerca([h.titolo,h.text,h.note].join(" "),q));
  return <div role="dialog" aria-modal="true" aria-label="Dal Kindle" style={{position:"fixed",inset:0,zIndex:40,overflowY:"auto",background:C.bg,color:C.text,lineHeight:1.55}}>
    <div style={{maxWidth:820,margin:"0 auto",padding:"18px 16px 96px"}}>
      <div style={riga}><h2 style={{fontFamily:FONT_TITLE,margin:0}}>Dal Kindle</h2><button autoFocus style={azione(false)} onClick={onClose}>Chiudi</button></div>
      <div style={{...riga,justifyContent:"start",marginBlock:18}}>
        {["Passaggi","Pannello di controllo"].map((t,i)=><button key={t} aria-pressed={stato===!!i} style={azione(stato===!!i)}
          onClick={()=>{cambia(!!i);filtro("");limite(20);ricarica(giro+1);}}>{t}</button>)}
      </div>
      <input type="search" value={q} aria-label="Filtra" placeholder={stato?"Cerca un libro, una saga o una fonte":"Cerca nel testo, nei libri e nelle note"}
        onChange={e=>{filtro(e.target.value);limite(20);}} style={{...azione(false),boxSizing:"border-box",width:"100%",marginBottom:16}}/>
      {stato?<Pannello q={q}/>:<>
        <div style={riga}><span>{lista.length} passaggi</span><button style={azione(false)} onClick={()=>ricarica(giro+1)}>Rileggi le note</button></div>
        {!lista.length && <p>{q?"Nessun risultato.":"Evidenzia un passaggio in KOReader. Dopo la sincronizzazione lo ritroverai qui con le tue note."}</p>}
        {lista.slice(0,n).map(h=><Passaggio key={h.libro+h.id} h={h} onReadAt={onReadAt}/>)}
        {lista.length>n && <button style={azione(false)} onClick={()=>limite(n+20)}>Mostra altri passaggi</button>}
      </>}
    </div>
  </div>;
}
