// Sfumiamo il tratto centrale del campione fra presa e posa.
// A dito fermo l'ultima coda si spegne da sola.
export function creaFruscio(tasto, volume) {
  let ctx, gain, campione, pronto, acceso=false, presa=false, posa=false;
  let versione=0,ultimo=0,prossimo=0;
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
  function suona(offset, durata, rate, forza, attacco) {
    if(!acceso || !campione || !Number(volume.value)) return;
    const s=ctx.createBufferSource(), g=ctx.createGain();
    s.buffer=campione;
    s.playbackRate.value=rate;
    const ora=ctx.currentTime, fine=ora+durata/rate;
    g.gain.setValueAtTime(0,ora);
    g.gain.linearRampToValueAtTime(forza,ora+attacco);
    g.gain.setValueAtTime(forza,fine-.08);
    g.gain.linearRampToValueAtTime(0,fine);
    s.connect(g).connect(gain);
    s.onended=()=>{s.disconnect();g.disconnect()};
    s.start(ora,offset,durata);
  }
  return {
    imposta,
    chiudi(){versione++;ctx?.close().catch(()=>{});},
    inizia(){
      presa=posa=false;ultimo=prossimo=0;
      if(ctx?.state==="suspended") ctx.resume().catch(()=>{});
    },
    segui(t,confermata,flex){
      if(!acceso || !campione || !Number(volume.value) || posa)return;
      const ora=ctx.currentTime;
      if(!presa && t>.045){
        presa=true;
        suona(.07,.26,.88+.22*flex,.70,.034);
        prossimo=ora+.12;ultimo=t;
      }
      if(presa && confermata && t>.80){
        posa=true;
        suona(.33,.25,.87+.18*flex,.36,.045);
      }else if(presa && t>.02 && t<.98 && ora>=prossimo && Math.abs(t-ultimo)>.006){
        const forza=Math.min(.48,.16+Math.abs(t-ultimo)*1.7);
        suona(.105,.215,.82+.16*flex+.04*t,forza,.065);
        prossimo=ora+.115;ultimo=t;
      }
    },
  };
}
