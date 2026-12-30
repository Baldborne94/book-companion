// Il campione ha due accenti. Una presa prolungata può separarli
// senza rallentare la registrazione o farla ripartire a ogni movimento.
export function creaFruscio(tasto, volume) {
  let ctx, gain, campione, pronto, acceso=false, presa=false, posa=false;
  let versione=0;
  function livello() {
    if(gain) gain.gain.setTargetAtTime(acceso ? Number(volume.value)/100 : 0, ctx.currentTime, .008);
  }
  function aggiorna() {
    tasto.setAttribute("aria-pressed",String(acceso));
    tasto.textContent=acceso ? "Suono attivo" : "Suono spento";
    volume.disabled=!acceso;
    livello();
  }
  if(tasto){
    try { volume.value=localStorage.getItem("bc_carta_volume") ?? "35"; } catch { /* privato */ }
    volume.oninput=()=>{
      livello();
      try { localStorage.setItem("bc_carta_volume",volume.value); } catch { /* privato */ }
    };
    tasto.onclick=()=>imposta(!acceso,volume.value);
  }
  async function imposta(attiva,valore){
    const richiesta=++versione;
    if(!tasto) volume={value:valore};
    if(!attiva || acceso){ acceso=attiva; if(tasto) aggiorna(); else livello(); return; }
    if(tasto) tasto.disabled=true;
    try {
      if(!ctx){
        ctx=new AudioContext();
        gain=ctx.createGain();
        gain.connect(ctx.destination);
      }
      await ctx.resume();
      pronto ??= fetch("/carta-fruscio.mp3").then(r=>{
        if(!r.ok) throw Error("Campione non disponibile");
        return r.arrayBuffer();
      }).then(b=>ctx.decodeAudioData(b));
      campione=await pronto;
      if(richiesta!==versione)return;
      acceso=true;
      if(tasto) aggiorna(); else livello();
    } catch {
      pronto=null;
      acceso=false;
      if(!tasto) return;
      aggiorna();
      tasto.textContent="Audio non disponibile · riprova";
    } finally { if(tasto) tasto.disabled=false; }
  };
  function suona(offset, durata, rate) {
    if(!acceso || !campione || !Number(volume.value)) return;
    const s=ctx.createBufferSource(), g=ctx.createGain();
    s.buffer=campione;
    s.playbackRate.value=rate;
    const ora=ctx.currentTime, fine=ora+durata/rate;
    g.gain.setValueAtTime(0,ora);
    g.gain.linearRampToValueAtTime(1,ora+.012);
    g.gain.setValueAtTime(1,fine-.025);
    g.gain.linearRampToValueAtTime(0,fine);
    s.connect(g).connect(gain);
    s.onended=()=>{s.disconnect();g.disconnect()};
    s.start(ora,offset,durata);
  }
  return {
    imposta,
    chiudi(){versione++;ctx?.close().catch(()=>{});},
    inizia(){
      presa=posa=false;
      if(ctx?.state==="suspended") ctx.resume().catch(()=>{});
    },
    segui(t,confermata,flex){
      if(!presa && t>.045){ presa=true; suona(.07,.26,.88+.22*flex); }
      if(presa && !posa && confermata && t>.80){ posa=true; suona(.33,.25,.87+.18*flex); }
    },
  };
}
