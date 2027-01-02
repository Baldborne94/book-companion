import { useState } from "react";
import { C as base, F } from "../data/constants.js";

export default function OpzioniCarta({ settings:s, cambia, diagnosi, colori:C=base }) {
  const [,aggiorna]=useState(0);
  const riga={display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,minHeight:46,flexWrap:"wrap"};
  const menu={background:C.bg,color:C.text,border:"1px solid "+C.border,borderRadius:8,font:"inherit",minHeight:42,padding:7};
  return <div style={{fontSize:F.nota,color:C.text,marginTop:8}}>
    <label style={riga}>Versione
      <select aria-label="Versione della carta" style={menu} value={["7","7.1","7.2","7.3","7.4","7.5","7.6"].includes(s.cartaVersione)?s.cartaVersione:"6.2"} onChange={e=>cambia({cartaVersione:e.target.value})}>
        <option value="7.6">Carta V7.6</option>
        <option value="7.5">Carta V7.5</option>
        <option value="7.4">Carta V7.4</option>
        <option value="7.3">Carta V7.3</option>
        <option value="7.2">Carta V7.2</option>
        <option value="7.1">Carta V7.1</option>
        <option value="7">Carta V7</option>
        <option value="6.2">Carta V6.2</option>
      </select>
    </label>
    <label style={riga}>Consistenza
      <select aria-label="Consistenza della carta" style={menu} value={s.cartaTipo} onChange={e=>cambia({cartaTipo:e.target.value})}>
        <option value="1">Romanzo</option><option value="0.82">Carta pregiata</option>
        <option value="0.62">Classica</option><option value="0.20">Pergamena</option>
      </select>
    </label>
    <label style={riga}>Velocità
      <select aria-label="Velocità della voltata" style={menu} value={s.cartaDurata} onChange={e=>cambia({cartaDurata:Number(e.target.value)})}>
        <option value="920">Lenta</option><option value="620">Naturale</option><option value="390">Rapida</option>
      </select>
    </label>
    <label style={riga}>Fruscio della carta
      <input type="checkbox" checked={s.cartaSuono} style={{accentColor:C.accent,width:22,height:22}}
        onChange={e=>cambia({cartaSuono:e.target.checked})}/>
    </label>
    {s.cartaSuono && <label style={riga}>Volume {s.cartaVolume}%
      <input aria-label="Volume della carta" type="range" min="0" max="100" style={{accentColor:C.accent}} value={s.cartaVolume}
        onChange={e=>cambia({cartaVolume:Number(e.target.value)})}/>
    </label>}
    {["7.2","7.3","7.4","7.5","7.6"].includes(s.cartaVersione) && <div style={{border:"1px solid "+C.border,padding:12,borderRadius:10,margin:"10px 0 18px"}}>
      <label style={riga}>Diagnostica prestazioni
        <input type="checkbox" checked={diagnosi.attiva} style={{accentColor:C.accent,width:22,height:22}}
          onChange={e=>{diagnosi.attiva=e.target.checked;diagnosi.righe=[];aggiorna(x=>x+1)}}/>
      </label>
      {diagnosi.attiva && <>
        <p style={{fontSize:F.minuscolo,color:C.muted}}>Volta alcune pagine e torna qui. Ultime 6 voltate di questa sessione, dalla più recente. FPS stimati durante il movimento. Le pause del dito possono incidere.</p>
        {diagnosi.righe.map((m,i)=><div key={i} style={{borderTop:"1px solid "+C.border,paddingBlock:9}}>
          <strong style={{color:C.accent}}>{m.tipo} · {m.fps} fps</strong> · {m.scatti} pause oltre 50 ms
          <div style={{color:C.muted,fontSize:F.minuscolo}}>Intervallo massimo {m.pausa} ms · Preparazione {m.attesa} ms · Ombra {m.leggera?"leggera":"normale"}</div>
        </div>)}
        {!!diagnosi.righe.length && <button style={{...menu,color:C.accent}} onClick={()=>{diagnosi.righe=[];aggiorna(x=>x+1)}}>Azzera misure</button>}
      </>}
    </div>}
  </div>;
}
