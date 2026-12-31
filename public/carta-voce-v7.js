// Un solo gesto registrato, senza ripetizioni. Con il dito possiamo
// separare la presa dalla posa se il lettore si ferma o torna indietro.
export function creaFruscioV7(fluida=false){
  let ctx,volume,pronto,campione,attivo=false;
  let presa=false,posa=false,voce,ultimo=0,istante=0;
  async function imposta(on,livello){
    attivo=on && livello>0;
    try{
      if(!attivo){sfuma();return}
      if(!ctx){
        ctx=new AudioContext();
        volume=ctx.createGain();
        volume.connect(ctx.destination);
      }
      volume.gain.setTargetAtTime(livello/100,ctx.currentTime,.01);
      await ctx.resume();
      pronto??=fetch("/carta-v7.mp3").then(r=>{
        if(!r.ok)throw Error("Campione non disponibile");
        return r.arrayBuffer();
      }).then(b=>ctx.decodeAudioData(b));
      campione=await pronto;
    }catch{pronto=null}
  }
  function sfuma(){
    if(!voce)return;
    const ora=ctx.currentTime;
    voce.g.gain.cancelScheduledValues(ora);
    voce.g.gain.setTargetAtTime(0,ora,.014);
    voce.s.stop(ora+.085);
    voce=null;
  }
  function suona(da,fino,velocita,livello){
    const s=ctx.createBufferSource(),g=ctx.createGain();
    s.buffer=campione;
    s.playbackRate.value=velocita;
    const ora=ctx.currentTime, fine=ora+(fino-da)/velocita;
    g.gain.setValueAtTime(0,ora);
    g.gain.linearRampToValueAtTime(livello,ora+.022);
    if(!fluida || fino!==.74){
      g.gain.setValueAtTime(livello,fine-.05);
      g.gain.linearRampToValueAtTime(0,fine);
    }else{
      g.gain.setTargetAtTime(0,ora+.67,.115);
    }
    const gesto=ctx.createGain();
    s.connect(g).connect(gesto).connect(volume);
    s.onended=()=>{s.disconnect();g.disconnect();gesto.disconnect();if(voce?.s===s)voce=null};
    s.start(ora,da,fino-da);
    voce={s,g,gesto};
  }
  return {
    imposta,sfuma,
    inizia(){
      sfuma();presa=posa=false;ultimo=0;istante=ctx?.currentTime||0;
      if(attivo && ctx?.state==="suspended")ctx.resume().catch(()=>{});
    },
    segui(t,confermata,flex,automatico,durata){
      if(!attivo || !campione || posa)return;
      if(automatico){
        // L'appoggio nel campione è a 0,81 s. Nei clic rapidi si
        // accorcia l'attacco prima di aumentare troppo l'intonazione.
        const velocita=Math.max(.78,Math.min(1.38,865/durata));
        const da=Math.max(0,.81-durata*.00094*velocita);
        suona(da,.95,velocita,.90);
        posa=true;return;
      }
      if(confermata && t>.79){
        sfuma();
        suona(.706,.95,.93+.17*flex,.70);
        posa=true;
      }else if(!presa && t>.035){
        presa=true;
        suona(0,.74,fluida ? .76+.12*flex : .96+.16*flex,.88);
      }
      if(!posa && voce && Math.abs(t-ultimo)>.001){
        // A dito fermo il campione può finire in silenzio, senza loop.
        const g=voce.gesto.gain,ora=ctx.currentTime;
        if(fluida){
          // Allunga il tratto centrale quando la mano rallenta.
          const passo=Math.abs(t-ultimo)/Math.max(.016,ora-istante);
          voce.s.playbackRate.setTargetAtTime(.62+.37*Math.min(1,passo),ora,.08);
          istante=ora;
        }
        g.cancelScheduledValues(ora);
        g.setTargetAtTime(1,ora,.02);
        g.setTargetAtTime(0,ora+(fluida ? .145 : .085),fluida ? .068 : .032);
        ultimo=t;
      }
    },
    chiudi(){attivo=false;sfuma();ctx?.close().catch(()=>{})}
  };
}
