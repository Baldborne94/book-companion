import { useState, useRef, useEffect, cloneElement } from "react";
import "./MenuReader.css";

const standard = { ids: ["search","toc","mark","settings"], linguetta:true, linea:true };
const chiave = "bc_menu_epub_2";
const bassi = ["voice","music","screen","timer"];
export function useMenuReader() {
  const [pref, cambia] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem(chiave));
      if(Array.isArray(p?.ids) && p.ids.every(id=>typeof id==="string"))
        return {...standard,...p,ids:[...new Set(p.ids)].slice(0,5)};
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
    <div className="rm-riga">
      <button aria-label="Pagina precedente" onClick={()=>turn("prev")}>‹</button>
      <input aria-label="Posizione nel libro" type="range" min="0" max="1000" disabled={!locReady}
        value={preview??Math.round((progress||0)*1000)}
        onChange={e=>mostra(valore.current=Number(e.target.value))}
        onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerCancel={()=>{valore.current=null;mostra(null)}}
        onPointerUp={rilascia} onKeyUp={rilascia} onBlur={rilascia}/>
      <button aria-label="Pagina successiva" onClick={()=>turn("next")}>›</button>
      {preview!=null && <output>{(preview/10).toLocaleString("it-IT")}%</output>}
    </div>
    {children}
    <div className="rm-azioni">{tastiMenu(comandi,bassi.filter(id=>!pref.ids.includes(id)),true)}</div>
  </>;
}

export function AltriComandi({comandi,menu,personalizza,apri,extra}) {
  const {pref,salva}=menu;
  const ids=pref.ids.filter(id=>Object.hasOwn(comandi,id));
  const altri=Object.keys(comandi).filter(id=>!ids.includes(id)&&comandi[id]);
  function sposta(i,d) {
    const ordine=[...ids];
    ordine.splice(i+d,0,...ordine.splice(i,1));
    salva({...pref,ids:ordine});
  }
  return <div className="rm-lista">
    {personalizza ? <>
      <p>Scegli fino a cinque comandi in alto. Gli altri restano accessibili in basso o in Altro.</p>
      {[...ids,...altri].map((id,i)=>{
        const nome=comandi[id]?.props.nome || (id==="voice"?"Ascolta":"Schermo");
        const su=ids.includes(id);
        return <div key={id}>
          <label><input type="checkbox" checked={su} disabled={!su&&ids.length>=5}
            onChange={()=>salva({...pref,ids:su?ids.filter(k=>k!==id):[...ids,id]})}/>{nome}</label>
          {su && <>
            <button disabled={!i} aria-label={"Sposta su "+nome} onClick={()=>sposta(i,-1)}>↑</button>
            <button disabled={i===ids.length-1} aria-label={"Sposta giù "+nome} onClick={()=>sposta(i,1)}>↓</button>
          </>}
        </div>;
      })}
      <label><input type="checkbox" checked={pref.linguetta} onChange={()=>salva({...pref,linguetta:!pref.linguetta})}/>Linguetta di apertura</label>
      <small>Puoi sempre toccare il centro della pagina per mostrare le barre.</small>
      <label><input type="checkbox" checked={pref.linea} onChange={()=>salva({...pref,linea:!pref.linea})}/>Linea di avanzamento in lettura</label>
      <button onClick={()=>salva(standard)}>Ripristina barra</button>
    </> : <>
      <div className="rm-azioni">{tastiMenu(comandi,altri.filter(id=>!bassi.includes(id)),true)}</div>
      <button onClick={()=>apri("custom")}>Personalizza barra</button>
      {extra}
    </>}
  </div>;
}
