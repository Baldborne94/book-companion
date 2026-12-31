// Una sola traccia circolare dal fruscio originale. Finestre sfumate
// e sfalsate evitano di ripetere l'attacco a intervalli regolari.
function trama(ctx, clip){
  const hz=clip.sampleRate, passo=Math.round(.035*hz), lunghezza=96*passo;
  const b=ctx.createBuffer(1,lunghezza,hz);
  const x=clip.getChannelData(0), y=b.getChannelData(0);
  for(let i=0;i<96;i++){
    const da=Math.floor(hz*(.113+.092*((i*.618034)%1)));
    let energia=0;
    for(let j=0;j<3*passo;j++)energia+=x[da+j]**2;
    const livello=Math.min(2,.032/Math.sqrt(energia/(3*passo)+1e-8));
    for(let j=0;j<3*passo;j++){
      const peso=Math.sin(Math.PI*j/(3*passo))**2;
      y[(i*passo+j)%lunghezza]+=x[da+j]*peso*livello;
    }
  }
  return b;
}

export function creaFruscio(tasto, volume) {
  let ctx, gain, campione, pronto, acceso=false, presa=false, posa=false;
  let versione=0,ultimo=0,tempo=0,rumore,voce;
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
      rumore ??= trama(ctx,campione);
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
  function sfuma(){
    if(!voce)return;
    const ora=ctx.currentTime;
    voce.g.gain.cancelScheduledValues(ora);
    voce.g.gain.setTargetAtTime(0,ora,.022);
    voce.s.stop(ora+.14);
    voce=null;
  }
  function scorri(ora,flex,velocita){
    if(!voce){
      const s=ctx.createBufferSource(),g=ctx.createGain();
      s.buffer=rumore;s.loop=true;
      s.playbackRate.value=.83+.21*flex;
      g.gain.value=0;
      s.connect(g).connect(gain);
      s.onended=()=>{s.disconnect();g.disconnect();if(voce?.s===s)voce=null};
      s.start(ora,0);
      voce={s,g};
    }
    const {s,g}=voce;
    g.gain.cancelScheduledValues(ora);
    g.gain.setTargetAtTime(.32+.30*Math.min(1,velocita),ora,.032);
    // Senza altri movimenti il volume cala e la sorgente si arresta.
    g.gain.setTargetAtTime(0,ora+.075,.043);
    s.stop(ora+.32);
  }
  return {
    sfuma,
    imposta,
    chiudi(){versione++;ctx?.close().catch(()=>{});},
    inizia(){
      sfuma();presa=posa=false;ultimo=tempo=0;
      if(ctx?.state==="suspended") ctx.resume().catch(()=>{});
    },
    segui(t,confermata,flex){
      if(!acceso || !campione || !Number(volume.value) || posa)return;
      const ora=ctx.currentTime;
      if(!presa && t<=.035)return;
      if(confermata && t>.91){
        posa=true;
        sfuma();
        suona(.33,.25,.90+.16*flex,.21,.045);
        return;
      }
      if(!presa || Math.abs(t-ultimo)>.001){
        const velocita=presa ? Math.abs(t-ultimo)/Math.max(.016,ora-tempo) : .45;
        scorri(ora,flex,velocita);
        presa=true;ultimo=t;tempo=ora;
      }
    },
  };
}
