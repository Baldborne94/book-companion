import { carte, sezione, avanzamento } from "../public/carta-fisica.js";

export default async (t) => {
  const { romanzo, classica, pergamena } = carte;
  t.c("tempi distinguibili al clic", romanzo.tempo + .12 < classica.tempo && classica.tempo + .18 < pergamena.tempo);
  const piega = c => sezione(c,.5,.5,0)[1];
  t.c("tre archi distinti a metà voltata", piega(romanzo) > piega(classica)+.8 && piega(classica) > piega(pergamena)+.8);
  const anticipo = c => sezione(c,.25,0,.49)[0]+sezione(c,.25,0,.49)[1]/2;
  t.c("l'angolo parte prima sulla carta flessibile", anticipo(romanzo)>anticipo(classica) && anticipo(classica)>anticipo(pergamena));
  for (const [nome,carta] of Object.entries(carte)) {
    let regolare=true, sopra=true, continuo=true;
    for (const presa of [-.49,0,.49]) for (let r=0;r<=32;r++) {
      let x=1;
      for (let i=0;i<=200;i++) {
        const [base,k,l]=sezione(carta,i/200,r/32,presa);
        sopra &&= base>=-1e-8 && base+k<=Math.PI+1e-8 && l>=0 && l<1;
        // La proiezione deve essere invertibile per seguire il dito anche
        // quando parte dall'angolo opposto alla sezione disegnata.
        const bordo=l*Math.cos(base)+(1-l)*Math.cos(base+k/2)*(k ? 2*Math.sin(k/2)/k : 1);
        regolare &&= bordo<=x+1e-8 && (i!==0 || bordo===1) && (i!==200 || Math.abs(bordo+1)<1e-8);
        x=bordo;
      }
    }
    for (const auto of [true,false]) for (const v of [-1,0,2]) {
      let ultimo=0;
      for(let i=0;i<=100;i++) {
        const p=avanzamento(carta,i/100,auto,v);
        continuo &&= p>=ultimo && p<=1 && (i!==0 || p===0) && (i!==100 || p===1);
        ultimo=p;
      }
    }
    t.c(nome+" non attraversa la pagina", sopra);
    t.c(nome+" segue il trascinamento senza inversioni", regolare);
    t.c(nome+" si posa senza rimbalzi", continuo);
  }
};
