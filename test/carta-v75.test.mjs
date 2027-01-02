import { piega, superficie, seguiBordo, corsa } from "../public/carta-piega.js";

export default t=>{
  for(const flex of [.2,.62,.82,1]){
    let segue=true, stabile=true, integra=true, raccordi=true;
    for(const h of [.9,1.2,1.93])for(const v of [0,.04,.5,.96,1]){
      const presa=.5-v;
      let precedente=1;
      for(let i=0;i<=100;i++){
        const d=i/100;
        const p=piega(d,presa,flex,h,0,true,true);
        const x=superficie(p,1,v)[0];
        segue &&= x<=precedente+1e-7;
        precedente=x;
        const fase=seguiBordo(d,v,presa,flex,h,0,true,true);
        segue &&= Math.abs(superficie(piega(fase,presa,flex,h,0,true,true),1,v)[0]-(1-2*d))<.0002;
        const [sx,sy,sz]=superficie(p,0,v);
        stabile &&= sx===0 && sy===v && sz===0;
        for(const u of [.11,.43,.69,.97]){
          const a=superficie(p,u,v);
          const dist=b=>Math.hypot(b[0]-a[0],h*(b[1]-a[1]),b[2]-a[2]);
          const tolleranza=u>.75 && Math.min(v,1-v)*h<.2 ? .015 : .00002;
          integra &&= Math.abs(dist(superficie(p,u+.0001,v))/.0001-1)<tolleranza &&
            Math.abs(dist(superficie(p,u,v+.0001))/(h*.0001)-1)<tolleranza;
          if(!i || i===100)stabile &&= Math.abs(a[0]-(i?-u:u))<1e-7 && a[2]<1e-7;
        }
        for(const f of [.25,.75]){
          const u=(p.inizio+p.larghezza*f-p.s*(v-(p.s>0?1:0))*h)/p.c;
          if(u>=1)continue;
          const a=superficie(p,u-.000001,v),b=superficie(p,u+.000001,v);
          raccordi &&= a.every((val,k)=>Math.abs(val-b[k])<.00003);
        }
      }
    }
    const p=piega(.5,0,flex,1.2,0,true,true);
    t.c("V7.5 flessione angoli "+flex,superficie(p,1,0)[2]>superficie(p,1,.5)[2]);
    t.c("V7.5 raccordi tangenti "+flex,raccordi);
    t.c("V7.5 margine solidale al dito "+flex,segue);
    t.c("V7.5 dorso ed estremi stabili "+flex,stabile);
    t.c("V7.5 proporzioni del testo "+flex,integra);
    for(const auto of [true,false]){
      const pos=x=>corsa(x,1,auto,flex,true);
      t.c("V7.5 posa dolce "+auto+" "+flex,pos(.97)>corsa(.97,1,auto,flex) && pos(1)===1 &&
        Array.from({length:100},(_,i)=>pos(i/100)<=pos((i+1)/100)).every(Boolean));
    }
  }
};
