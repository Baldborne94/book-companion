import { fogli, cilindro, cilindroEpub, bordo, presaDito, assestamento, mano } from "../public/carta-cilindro.js";

export default async (t) => {
  const chiavi=["1","0.82","0.62","0.20"];
  const profili=chiavi.map(k=>fogli[k]);
  t.c("pregiata fra romanzo e classica e pergamena più lenta",profili.every((f,i)=>!i || f.tempo>profili[i-1].tempo && f.arco<profili[i-1].arco));
  t.c("presa al centro neutra, angoli speculari",presaDito(.5,0)===0 && presaDito(0,0)>.4 && presaDito(0,0)===-presaDito(1,0));
  for (const profilo of [cilindro,cilindroEpub]) for (const k of chiavi) {
    const f=fogli[k];
    if(profilo===cilindroEpub){
      const base=cilindro(f,.5,.5,0), ora=profilo(f,.5,.5,0);
      t.c(k+" zona di taglio ridotta",ora[2]+ora[3]>base[2]+base[3]);
      t.c(k+" posa meno compressa",profilo(f,.8,.5,0)[0]>cilindro(f,.8,.5,0)[0]);
    }
    let monotona=true, integra=true, clic=true, prima=0;
    for(let i=0;i<=200;i++){
      const x=mano(f,i/200);
      clic &&= x>=prima && x<=1 && (i!==0 || x===0) && (i!==200 || x===1);
      prima=x;
    }
    t.c(k+" clic continuo e completo",clic);
    t.c(k+" posa senza sollevare la pagina a riposo",assestamento(f,.6)===0 && assestamento(f,.84)>0 && Math.abs(assestamento(f,1))<1e-8);
    for(const g of [-.49,0,.49]) for(let r=0;r<=32;r++) {
      let x=1;
      for(let j=0;j<=200;j++){
        const s=profilo(f,j/200,r/32,g);
        const [a,b,i,e]=s;
        integra &&= a>=-1e-8 && a+b<=Math.PI+1e-8 && i>=0 && e>=0 && i+e<1;
        const y=bordo(s);
        monotona &&= y<=x+1e-8 && (j!==0 || Math.abs(y-1)<1e-8) && (j!==200 || Math.abs(y+1)<1e-8);
        x=y;
      }
    }
    t.c(k+" cilindro sopra il libro e arco positivo",integra);
    t.c(k+" presa invertibile da un margine all'altro",monotona);
  }
};
