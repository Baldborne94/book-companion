import {useState,useRef} from "react";
import {C as base,F,FONT_TITLE} from "../data/constants.js";
import {READER_THEMES,READER_FONTS,importDelFont} from "../lib/readerSettings.js";
import {nomiProfili,personali,nuovoProfilo} from "../lib/profiliLettura.js";
import "./pannelloAa.css";

const schede=["Testo","Pagina","Voltata","Strumenti"];
const icone=["M5 5h14M12 5v14M8 19h8","M5 3h14v18H5zM8 8h8M8 12h8M8 16h5","M3 5q5-2 9 1q4-3 9-1v14q-5-2-9 1q-4-3-9-1zM12 6v14","M4 7h3m4 0h9M4 17h9m4 0h3M7 5h4v4H7zM13 15h4v4h-4z"];
function ultima(){
  try{return Math.max(0,schede.indexOf(localStorage.bc_aa_scheda))}catch{return 0}
}
export function Regola({nome,chiave,min,max,step,s,cambia,unita=""}){
  const valore=s[chiave]??0;
  const [bozza,scrivi]=useState(null);
  const imposta=n=>cambia({[chiave]:+Math.max(min,Math.min(max,n)).toFixed(2)});
  return <div className="aa-regola">
    <label htmlFor={"aa-"+chiave}>{nome} <b>{bozza??valore}{unita}</b></label>
    <div>
      <button aria-label={"Riduci "+nome} onClick={()=>imposta(valore-step)}>−</button>
      <input id={"aa-"+chiave} type="range" min={min} max={max} step={step} value={bozza??valore}
        onChange={e=>scrivi(+e.target.value)} onPointerUp={e=>{imposta(+e.currentTarget.value);scrivi(null)}}
        onKeyUp={e=>{imposta(+e.currentTarget.value);scrivi(null)}} onPointerCancel={()=>scrivi(null)}
        onBlur={()=>{if(bozza!==null){imposta(bozza);scrivi(null)}}}/>
      <button aria-label={"Aumenta "+nome} onClick={()=>imposta(valore+step)}>+</button>
    </div>
  </div>
}
export default function PannelloAa({s,cambia,profilo,scegli,reset,chiudi,children}){
  const [indice,vai]=useState(ultima),[azione,apri]=useState(""),[nome,scrivi]=useState(""),[errore,avvisa]=useState("");
  const area=useRef(null);
  const t=READER_THEMES[s.theme], scuro=["night","oled"].includes(s.theme);
  const C={...base,bg:t.bg,surface:t.bg,text:t.fg,muted:t.fg,border:t.fg+"40",accent:scuro?"#edc586":t.link,arcane:t.link,dim:t.fg+"99"};
  const opzioni={s,cambia};
  const elenco=personali();
  const personale=elenco.some(p=>p.id===profilo);
  function salva(e){
    e.preventDefault();
    try{scegli(nuovoProfilo(nome,s));apri("");scrivi("")}
    catch(err){avvisa(err.name==="Error"?err.message:"Non riesco a salvare sul dispositivo.")}
  }
  return <div className="aa-sfondo" onClick={chiudi}>
    <section className="aa-pannello" role="dialog" aria-label="Preferenze di lettura" onClick={e=>e.stopPropagation()}
      style={{"--fondo":C.bg,"--inchiostro":C.text,"--oro":C.accent,"--bordo":C.border,fontSize:F.nota}}>
      <header>
        <div className="aa-riga"><strong style={{fontFamily:FONT_TITLE,fontSize:F.titoletto}}>Lettura</strong>
          <button aria-label="Chiudi impostazioni" onClick={chiudi}>✕</button></div>
        <div className="aa-riga">
          <select aria-label="Profilo" value={profilo} onChange={e=>{apri("");scegli(e.target.value)}}>
            {["romanzo","notte","scorrimento"].map(id=><option key={id} value={id}>{nomiProfili[id]}</option>)}
            {elenco.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <button onClick={()=>{apri("crea");avvisa("")}}>+ Nuovo</button>
        </div>
        {azione==="crea" && <form onSubmit={salva}>
          <div className="aa-riga"><input aria-label="Nome profilo" maxLength={36} required placeholder="Nome del profilo" value={nome} onChange={e=>scrivi(e.target.value)}/>
          <button type="submit">Salva</button><button type="button" onClick={()=>apri("")}>Annulla</button></div>
          <small role="status">{errore||"Copia le impostazioni attuali su questo dispositivo."}</small>
        </form>}
        <nav aria-label="Sezioni di lettura">{schede.map((titolo,i)=><button key={titolo} aria-pressed={i===indice}
          onClick={()=>{vai(i);apri("");area.current.scrollTop=0;try{localStorage.bc_aa_scheda=titolo}catch{}}}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icone[i]}/></svg>
          {titolo}</button>)}</nav>
      </header>
      <div className="aa-corpo" ref={area}>
        {indice===0 && <>
          <style>{READER_FONTS.map(f=>importDelFont(f.id)).filter(Boolean).join("\n")}</style>
          <div className="aa-temi">{Object.entries(READER_THEMES).map(([id,t])=>
            <button key={id} aria-label={t.label} aria-pressed={s.theme===id} onClick={()=>cambia({theme:id})}>
              <span style={{background:t.bg,color:t.fg}}>{s.theme===id?"✓":"Aa"}</span>{t.label}</button>)}</div>
          <h4>Carattere</h4>
          <div className="aa-font">{READER_FONTS.map(f=><button key={f.id} style={{fontFamily:f.css||"inherit"}} aria-pressed={s.font===f.id} onClick={()=>cambia({font:f.id})}>{f.label}</button>)}</div>
          <Regola {...opzioni} nome="Dimensione testo" chiave="fontSize" min={70} max={180} step={10} unita="%"/>
          <Regola {...opzioni} nome="Interlinea" chiave="lineHeight" min={1.1} max={2.2} step={.1}/>
          <Regola {...opzioni} nome="Spaziatura lettere" chiave="spaziatura" min={0} max={10} step={1} unita="%"/>
          <Regola {...opzioni} nome="Luminosità" chiave="brightness" min={.4} max={1} step={.05}/>
          <Regola {...opzioni} nome="Filtro notte caldo" chiave="warmth" min={0} max={.45} step={.05}/>
        </>}
        {indice===1 && <Regola {...opzioni} nome="Margini" chiave="margin" min={0} max={96} step={12} unita=" px"/>}
        {children(indice,C)}
        {indice===3 && <details><summary>Gestione del profilo</summary>
          <p>Le modifiche sono automatiche su questo dispositivo. Il ripristino riguarda solo il profilo attivo.</p>
          {azione==="reset"?<><p>{personale?"Tornare ai valori della creazione?":"Ripristinare le impostazioni iniziali?"}</p>
          <button onClick={()=>{reset();apri("")}}>Conferma ripristino</button><button onClick={()=>apri("")}>Annulla</button></>:
          <button onClick={()=>apri("reset")}>Ripristina profilo</button>}
        </details>}
      </div>
    </section>
  </div>
}
