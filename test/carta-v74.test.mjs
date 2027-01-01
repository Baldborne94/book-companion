import { piega, superficie, seguiBordo } from "../public/carta-piega.js";

export default t=>{
  for(const flex of [.2,.62,.82,1]){
    let segue=true, stabile=true, integra=true;
    const raggio=p=>p.larghezza/p.arco;
    t.c("V7.4 raggio più ampio "+flex,raggio(piega(.5,-.4,flex,1.2,0,true))>raggio(piega(.5,-.4,flex,1.2)));
    for(const h of [.9,1.2,1.93])for(const v of [.04,.5,.96]){
      const presa=.5-v;
      let precedente=1;
      for(let i=0;i<=100;i++){
        const d=i/100;
        const p=piega(d,presa,flex,h,0,true);
        const x=superficie(p,1,v)[0];
        segue &&= x<=precedente+1e-7;
        precedente=x;
        const fase=seguiBordo(d,v,presa,flex,h,0,true);
        segue &&= Math.abs(superficie(piega(fase,presa,flex,h,0,true),1,v)[0]-(1-2*d))<.0002;
        const [sx,sy,sz]=superficie(p,0,v);
        stabile &&= sx===0 && sy===v && sz===0;
        for(const u of [.11,.43,.69,.97]){
          const a=superficie(p,u,v);
          const dist=b=>Math.hypot(b[0]-a[0],h*(b[1]-a[1]),b[2]-a[2]);
          integra &&= Math.abs(dist(superficie(p,u+.0001,v))-.0001)<1e-9 &&
            Math.abs(dist(superficie(p,u,v+.0001))-h*.0001)<1e-9;
          if(!i || i===100)stabile &&= Math.abs(a[0]-(i?-u:u))<1e-7 && a[2]<1e-7;
        }
      }
    }
    t.c("V7.4 margine solidale al dito "+flex,segue);
    t.c("V7.4 dorso ed estremi stabili "+flex,stabile);
    t.c("V7.4 testo senza stiramento "+flex,integra);
  }
};
