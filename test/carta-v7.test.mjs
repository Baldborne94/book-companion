import { piega, superficie, seguiBordo, corsa, ritornoElastico } from "../public/carta-piega.js";
import { creaFruscioV7 } from "../public/carta-voce-v7.js";

export default async t=>{
  for(const flex of [1,.82,.62,.20]){
    let integro=true,segue=true,fermo=true;
    for(const h of [.9,1.2,1.93])for(const v of [.04,.5,.96]){
      const presa=.5-v;
      let prima=1;
      for(let i=0;i<=100;i++){
        const s=i/100, curva=piega(s,presa,flex,h);
        const margine=superficie(curva,1,v);
        segue &&= margine[0]<=prima+1e-7;
        prima=margine[0];
        const fase=seguiBordo(s,v,presa,flex,h);
        segue &&= Math.abs(superficie(piega(fase,presa,flex,h),1,v)[0]-(1-2*s))<.0002;
        const dorso=superficie(curva,0,v);
        fermo &&= dorso[0]===0 && dorso[1]===v && dorso[2]===0;
        // La metrica locale resta quella del foglio originale anche
        // nella piega. Una distorsione del testo altererebbe le due scale.
        for(const u of [.11,.43,.69,.97]){
          const a=superficie(curva,u,v), b=superficie(curva,u+.0001,v), c=superficie(curva,u,v+.0001);
          const dist=p=>Math.hypot(p[0]-a[0],h*(p[1]-a[1]),p[2]-a[2]);
          integro &&= Math.abs(dist(b)-.0001)<1e-9 && Math.abs(dist(c)-h*.0001)<1e-9;
          if(i===0 || i===100)fermo &&= Math.abs(a[0]-(i?-u:u))<1e-7 && a[1]===v && a[2]<1e-7;
        }
      }
    }
    t.c("V7 "+flex+" bordo invertibile e solidale al dito",segue);
    t.c("V7 "+flex+" dorso fisso ed estremi stesi",fermo);
    t.c("V7 "+flex+" nessun allungamento della carta",integro);
    const p=piega(.14,-.43,flex,1.2);
    t.c("V7 "+flex+" l'angolo inferiore anticipa la testa",superficie(p,1,1)[2]>superficie(p,1,0)[2]+.03);
    for(const auto of [true,false]){
      const d=Array.from({length:101},(_,i)=>corsa(i/100,1.8,auto,flex));
      t.c("V7 "+flex+" corsa completa "+auto,d[0]===0 && d[100]===1 && d.every((x,i)=>!i || x>d[i-1]));
      t.c("V7 "+flex+" ritorno smorzato "+auto,ritornoElastico(0,flex,auto)===0 &&
        ritornoElastico(1,flex,auto)===0 && Math.abs(ritornoElastico(.63,flex,auto))>.001);
    }
  }

  const originale=globalThis.AudioContext, rete=globalThis.fetch;
  const eventi=[], richieste=[];
  const nodo={connect(n){return n},disconnect(){}};
  try{
    globalThis.AudioContext=class {
      currentTime=0;
      resume(){}
      createGain(){return {...nodo,gain:{setTargetAtTime(){},cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}}}}
      createBufferSource(){return {...nodo,playbackRate:{},stop(){},start(ora,da){eventi.push(da)}}}
      decodeAudioData(){return {}}
    };
    globalThis.fetch=async url=>{richieste.push(url);return {ok:true,arrayBuffer(){return new ArrayBuffer(8)}}};
    const audio=creaFruscioV7();
    await audio.imposta(false,90);
    await audio.imposta(true,0);
    t.eq("V7 niente download a volume zero o suono spento",richieste.length,0);
    await audio.imposta(true,100);
    t.eq("V7 registrazione dedicata",richieste.join(","),"/carta-v7.mp3");
    function gesto(auto,ok){
      audio.inizia();
      for(const x of [.1,.38,.42,.42,.73,.85,.96,1])audio.segui(x,ok,.82,auto,920);
    }
    gesto(true,true);
    t.eq("V7 un solo campione al clic",eventi.length,1);
    gesto(false,false);
    t.eq("V7 nessuna posa all'annullamento",eventi.length,2);
    gesto(false,true);
    t.c("V7 appoggio solo al rilascio",eventi.length===4 && eventi.at(-1)>.65);
  }finally{
    globalThis.fetch=rete;
    if(originale===undefined)delete globalThis.AudioContext;
    else globalThis.AudioContext=originale;
  }
};
