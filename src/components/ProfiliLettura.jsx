import { useState } from "react";
import { C as base, F } from "../data/constants.js";
import { nomiProfili, telecomando, salvaTelecomando } from "../lib/profiliLettura.js";

export default function ProfiliLettura({ id, scegli, soloComandi=false, colori:C=base }) {
  const [p, setP] = useState(telecomando);
  const cambia = patch => {
    const next = { ...p, ...patch };
    setP(next);
    salvaTelecomando(next);
  };
  const linea = { display:"flex", gap:8, alignItems:"center", minHeight:44, flexWrap:"wrap" };
  const menu = { background:C.bg, color:C.text, font:"inherit", border:"1px solid "+C.border, borderRadius:8, padding:7, minHeight:44, maxWidth:"100%" };
  const opzione = (k, label) => (
    <label style={linea}>
      <input type="checkbox" style={{accentColor:C.accent, width:20, height:20}} checked={p[k]} onChange={e=>cambia({[k]:e.target.checked})} />
      {label}
    </label>
  );
  const percentuale = (k, label, valori) => (
    <label style={linea}>{label}
      <select style={menu} value={p[k]} onChange={e=>cambia({[k]:Number(e.target.value)})}>
        {valori.map(v=><option key={v} value={v}>{v}%</option>)}
      </select>
    </label>
  );
  return (
    <div style={{fontSize:F.nota,color:C.text,borderBottom:"1px solid "+C.border,paddingBottom:10,marginBottom:14}}>
      {!soloComandi && (scegli ? <label style={linea}>Profilo
        <select aria-label="Profilo" style={menu} value={id} onChange={e=>scegli(e.target.value)}>
          {["romanzo","notte","scorrimento"].map(k=><option key={k} value={k}>{nomiProfili[k]}</option>)}
        </select>
      </label> : <strong>Profilo · {nomiProfili[id]}</strong>)}
      {!soloComandi && <div style={{color:C.muted,marginTop:4}}>Preferenze separate su questo dispositivo.</div>}
      <details>
        <summary style={{color:C.accent,padding:"13px 0",cursor:"pointer"}}>Telecomando · {p.attivo?"attivo":"spento"}</summary>
        {opzione("attivo","Clic ai bordi in tutti i lettori")}
        {p.attivo && <>
          {opzione("inverti","Scambia destra e sinistra")}
          {opzione("manga","Segui il verso dei manga")}
          {percentuale("bordo","Fascia per lato",[6,12,20])}
          {opzione("verticale","Avanza in scorrimento e PDF ingranditi")}
          {p.verticale && percentuale("passo","Passo verticale",[70,80,90,100])}
        </>}
        <div style={{color:C.muted}}>Il clic del telecomando e il tocco breve nella fascia hanno lo stesso effetto. Restano disponibili i gesti normali.</div>
      </details>
    </div>
  );
}
