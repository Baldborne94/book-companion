// Unità di misura: larghezza di una pagina. La parte ancora piatta,
// l'arco e la parte già rivoltata sono tangenti. Lungo l'asse obliquo
// della piega la carta non cambia lunghezza, anche all'angolo del libro.
const pi=Math.PI;
const limita=x=>Math.max(0,Math.min(1,x));

export function piega(t, presa, flex, altezza, ritorno=0, morbida=false) {
  const onda=Math.max(0,Math.sin(pi*t));
  const inclinazione=Math.max(-1,Math.min(1,-2*presa));
  // Il punto di presa anticipa l'altro angolo. L'asse torna parallelo
  // al dorso man mano che il foglio si apre sul lato opposto.
  const skew=(morbida ? .86:1)*inclinazione*(.25+.32*flex)*(1-t)**2/Math.max(1,altezza);
  const c=Math.cos(skew), s=Math.sin(skew);
  const arco=(1.34+1.23*flex+ritorno)*onda**.72;
  const base=(pi-arco)*t*t*(3-2*t);
  // V7.4 distribuisce la stessa rotazione su un arco più largo nella
  // parte centrale della corsa. La presa e il disegno condividono il raggio.
  const larghezza=(.63-.32*flex)*(.85+.15*onda)+(morbida ? (.07+.055*flex)*onda : 0);
  const inizio=.97*c*(1-t)**4;
  return {c,s,altezza,arco,inizio,larghezza,cb:Math.cos(base),sb:Math.sin(base)};
}

// Coordinate nello spazio e normale della superficie. Lo stesso calcolo
// serve per la presa, la mesh visibile e la sagoma proiettata sulla carta.
export function superficie(p,u,v,out=[],i=0){
  const {c,s,altezza,arco,inizio,larghezza,cb,sb}=p;
  const d=Math.max(0,c*u+s*(v-(s>0?1:0))*altezza-inizio);
  const tratto=Math.min(d,larghezza);
  const a=arco*tratto/larghezza;
  const ca=Math.cos(a), sa=Math.sin(a);
  const r=arco>1e-7 ? larghezza/arco : 0;
  const scarto=arco>1e-7 ? r*sa+(d-tratto)*ca-d : 0;
  const z=r*(1-ca)+(d-tratto)*sa;
  const x=u+c*scarto;
  out[i]=cb*x-sb*z;
  out[i+1]=v+s*scarto/altezza;
  out[i+2]=Math.max(0,sb*x+cb*z);
  out[i+3]=cb*ca-sb*c*sa;
  out[i+4]=sb*ca+cb*c*sa;
  return out;
}

// La distanza trascinata governa il margine, anche invertendo il gesto.
export function seguiBordo(d,v,presa,flex,altezza,ritorno=0,morbida=false){
  if(d<=0 || d>=1)return limita(d);
  let min=0,max=1;
  for(let i=0;i<15;i++){
    const t=(min+max)/2;
    if(superficie(piega(t,presa,flex,altezza,ritorno,morbida),1,v)[0]>1-2*d)min=t;
    else max=t;
  }
  return (min+max)/2;
}

// Al clic la mano alza il lembo, accelera oltre il centro e lo lascia
// distendere. Dopo un gesto breve la durata segue la corsa rimanente.
export function corsa(u,vel,auto,flex){
  const slancio=auto ? (.59-.17*flex)*(1-(1-u)**6) : Math.min(2,1.05+Math.max(0,vel));
  return u*u*(3-2*u)+slancio*u*(1-u)**2;
}

// Oscillazione smorzata dopo che la mano lascia il lembo. Agisce sulla
// curvatura, mai sulla distanza del bordo dal punto di presa.
export function ritornoElastico(u,flex,auto){
  const x=auto ? limita((u-.48)/.52) : u;
  return .37*flex*Math.sin(2.5*pi*x)*Math.exp(-3.1*x)*(1-x);
}
