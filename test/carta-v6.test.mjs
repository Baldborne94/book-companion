import { creaFruscio } from "../public/carta-audio.js";

export default async t=>{
  const originale=globalThis.AudioContext, rete=globalThis.fetch;
  let ctx;
  const eventi=[], volume={value:"35"}, tasto={setAttribute(){}};
  const nodo={connect(n){return n},disconnect(){}};
  try {
    globalThis.AudioContext=class {
      constructor(){ctx=this;this.currentTime=0}
      resume(){}
      createGain(){return {...nodo,gain:{setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}}}}
      createBufferSource(){return {...nodo,playbackRate:{},start(ora,offset){eventi.push(offset)}}}
      decodeAudioData(){return {}}
    };
    globalThis.fetch=async()=>({ok:true,arrayBuffer(){return new ArrayBuffer(8)}});
    const suono=creaFruscio(tasto,volume);
    const gesto=(fine)=>{
      suono.inizia();
      for(const x of [.02,.12,.43,.84,.91])suono.segui(x,false,1);
      suono.segui(fine?1:0,fine,1);
    };
    gesto(true);
    t.eq("carta silenziosa all'apertura",eventi.length,0);
    await tasto.onclick();
    gesto(false);
    t.eq("una sola presa, nessuna posa se annullata",eventi.join(","),"0.07");
    gesto(true);
    t.eq("presa e posa al rilascio",eventi.join(","),"0.07,0.07,0.33");
    suono.inizia();
    for(const x of [.1,.45,.82,.98,1])suono.segui(x,true,.62);
    t.eq("il clic suona una sola volta per fase",eventi.length,5);
    suono.inizia();
    suono.segui(.12,false,1);
    ctx.currentTime=.15;suono.segui(.36,false,1);
    ctx.currentTime=.31;suono.segui(.36,false,1);
    t.eq("il fruscio prosegue solo in movimento",eventi.slice(5).join(","),"0.07,0.105");
    suono.segui(.20,false,1);
    t.eq("fruscio anche invertendo il gesto",eventi.length,8);
    eventi.length=0;
    volume.value="0";
    gesto(true);
    t.eq("volume zero",eventi.length,0);
    volume.value="35";
    await tasto.onclick();
    gesto(true);
    t.eq("disattivazione",eventi.length,0);
  } finally {
    globalThis.fetch=rete;
    if(originale===undefined)delete globalThis.AudioContext;
    else globalThis.AudioContext=originale;
  }
};
