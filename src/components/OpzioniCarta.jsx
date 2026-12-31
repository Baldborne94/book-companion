import { C, F } from "../data/constants.js";

export default function OpzioniCarta({ settings:s, cambia }) {
  const riga={display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,minHeight:46,flexWrap:"wrap"};
  const menu={background:C.bg,color:C.text,border:"1px solid "+C.border,borderRadius:8,font:"inherit",minHeight:42,padding:7};
  return <div style={{fontSize:F.nota,color:C.text,marginTop:8}}>
    <label style={riga}>Versione
      <select aria-label="Versione della carta" style={menu} value={["7","7.1"].includes(s.cartaVersione)?s.cartaVersione:"6.2"} onChange={e=>cambia({cartaVersione:e.target.value})}>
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
  </div>;
}
