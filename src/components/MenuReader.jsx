import { useState, useRef, useEffect, cloneElement } from "react";
import "./MenuReader.css";

const standard = { ids: ["search","toc","mark","settings"], sotto:["day","voice","music","screen","timer"], linguetta:true, linea:true, angolo:false, minimo:false };
const chiave = "bc_menu_epub_2";
const validi=["day","voice","music","screen","timer","search","toc","mark","settings","hl","marks","recap"];
const pulisci=ids=>[...new Set(ids)].filter(id=>validi.includes(id)).slice(0,5);
export function useMenuReader() {
  const [pref, cambia] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem(chiave));
      if(Array.isArray(p?.ids)) {
        const ids=pulisci(p.ids);
        const sotto=pulisci(Array.isArray(p.sotto)?p.sotto:standard.sotto).filter(id=>!ids.includes(id));
        return {...standard,...p,ids,sotto};
      }
    } catch {}
    return standard;
  });
  function salva(p) {
    cambia(p);
    try { localStorage.setItem(chiave, JSON.stringify(p)); } catch {}
  }
  return {pref,salva};
}

const tratti = {
  night:"M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  day:"M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  word:"M12 6Q6 3 2 5v14q5-2 10 0 5-2 10 0V5q-5-2-10 1v13",
  info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6m0-10v1",
  stats:"M4 20v-6m8 6V4m8 16V9",
  diag:"M2 12h5l3-8 4 16 3-8h5",
  settings:"M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11 M8 4h4v4H8z M14 10h4v4h-4z M6 16h4v4H6z",
  more:"M5 11a1 1 0 1 0 .01 0M12 11a1 1 0 1 0 .01 0M19 11a1 1 0 1 0 .01 0",
  mark:"M6 3h12v18l-6-4-6 4z",
  music:"M9 17V6l11-3v12M9 17a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3",
  timer:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
};
export function Simbolo({tipo,pieno}) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill={pieno?"currentColor":"none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={tratti[tipo]}/></svg>;
}

export function usePressione(apri) {
  const timer = useRef(), lunga = useRef(false);
  const ferma = () => clearTimeout(timer.current);
  useEffect(()=>ferma,[]);
  return {
    onPointerDown(e) {
      ferma();
      lunga.current=false;
      if(e.isPrimary && !e.button) {
        e.currentTarget.setPointerCapture(e.pointerId);
        timer.current=setTimeout(()=>{lunga.current=true;apri()},500);
      }
    },
    onPointerUp:ferma, onPointerCancel:ferma, onPointerLeave:ferma,
    onContextMenu:e=>e.preventDefault(),
    onClickCapture(e) {
      if(lunga.current && e.detail){e.preventDefault();e.stopPropagation()}
      lunga.current=false;
    }
  };
}

export function tastiMenu(comandi, ids, nomi) {
  return ids.filter(id=>Object.hasOwn(comandi,id)&&comandi[id]).map(id=>
    cloneElement(comandi[id],{key:id,conNome:nomi}));
}

export function BarraBassa({comandi,pref,turn,progress,locReady,vai,children}) {
  const [preview,mostra]=useState(null);
  const valore=useRef(null);
  function rilascia() {
    if(valore.current!=null) vai(valore.current/1000);
    valore.current=null;
    mostra(null);
  }
  return <>
    {!pref.minimo && <div className="rm-riga">
      <button aria-label="Pagina precedente" onClick={()=>turn("prev")}>‹</button>
      <input aria-label="Posizione nel libro" type="range" style={{"--av":(preview??Math.round((progress||0)*1000))/10+"%"}} min="0" max="1000" disabled={!locReady}
        value={preview??Math.round((progress||0)*1000)}
        onChange={e=>mostra(valore.current=Number(e.target.value))}
        onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerCancel={()=>{valore.current=null;mostra(null)}}
        onPointerUp={rilascia} onKeyUp={rilascia} onBlur={rilascia}/>
      <button aria-label="Pagina successiva" onClick={()=>turn("next")}>›</button>
      {preview!=null && <output>{(preview/10).toLocaleString("it-IT")}%</output>}
    </div>}
    {children}
    {!pref.minimo && <div className="rm-azioni">{tastiMenu(comandi,pref.sotto,true)}</div>}
  </>;
}

export function AltriComandi({comandi,menu,personalizza,apri,extra}) {
  const {pref,salva}=menu;
  const [barra,cambiaBarra]=useState("ids");
  const altra=barra==="ids"?"sotto":"ids";
  const ids=pref[barra] || [];
  const altri=Object.keys(comandi).filter(id=>!ids.includes(id)&&comandi[id]);
  const disponibili=Object.keys(comandi).filter(id=>!pref.ids.includes(id)&&!pref.sotto.includes(id));
  function sposta(i,d) {
    const ordine=[...ids];
    ordine.splice(i+d,0,...ordine.splice(i,1));
    salva({...pref,[barra]:ordine});
  }
  function scegli(id,su) {
    salva({...pref,[barra]:su?ids.filter(k=>k!==id):[...ids,id],
      [altra]:pref[altra].filter(k=>k!==id)});
  }
  return <div className="rm-lista">
    {personalizza ? <>
      <div className="rm-scelta">
        <button aria-pressed={barra==="ids"} onClick={()=>cambiaBarra("ids")}>Superiore</button>
        <button aria-pressed={barra==="sotto"} onClick={()=>cambiaBarra("sotto")}>Inferiore</button>
        <button aria-pressed={barra==="opzioni"} onClick={()=>cambiaBarra("opzioni")}>Opzioni</button>
      </div>
      {barra!=="opzioni" ? <>
      <small>Fino a cinque comandi per barra. Se ne scegli uno dell’altra barra, lo sposti qui.</small>
      {[...ids,...altri].map((id,i)=>{
        const nome=comandi[id]?.props.nome || (id==="voice"?"Ascolta":"Schermo");
        const su=ids.includes(id);
        return <div className="rm-opzione" key={id}>
          <label><input aria-label={nome} type="checkbox" checked={su} disabled={!su&&ids.length>=5}
            onChange={()=>scegli(id,su)}/>{nome}</label>
          {pref[altra].includes(id) && <small>{altra==="ids"?"In alto":"In basso"}</small>}
          {su && <>
            <button disabled={!i} aria-label={"Sposta su "+nome} onClick={()=>sposta(i,-1)}>↑</button>
            <button disabled={i===ids.length-1} aria-label={"Sposta giù "+nome} onClick={()=>sposta(i,1)}>↓</button>
          </>}
        </div>;
      })}
      </> : <>
      <strong>Durante la lettura</strong>
      {Object.entries({angolo:"Segnalibro nell’angolo",minimo:"Modalità minimalista",linguetta:"Linguetta di apertura",linea:"Linea di avanzamento"}).map(([k,nome])=>
        <label key={k}><input type="checkbox" checked={pref[k]} onChange={()=>salva({...pref,[k]:!pref[k]})}/>{nome}</label>)}
      <small>Tocca il centro per le barre. In modalità minimalista trovi tutti i comandi in Altro.</small>
      <small>Il segnalibro appare in alto a destra, accanto alla zona del telecomando.</small>
      </>}
      <button onClick={()=>{salva(standard);cambiaBarra("ids")}}>Ripristina barra</button>
    </> : <>
      <div className="rm-azioni">{tastiMenu(comandi,pref.minimo?Object.keys(comandi):disponibili,true)}</div>
      <button onClick={()=>apri("custom")}><Simbolo tipo="settings"/>Personalizza barra</button>
      {extra}
    </>}
  </div>;
}
