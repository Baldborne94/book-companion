// Il tempo dell'animazione può rallentare, quello misurato resta reale.
export function passo(ms){
  return Math.min(34,Math.max(0,ms));
}
export function misura(s,ora){
  const dt=ora-s.precedente;
  s.precedente=ora;
  if(dt<=0)return;
  s.intervalli++;
  s.totale+=dt;
  s.massimo=Math.max(s.massimo,dt);
  if(dt>50)s.pause++;
  if(dt>42 || (dt>24 && ++s.lenti>=3))s.leggera=true;
  if(dt<=24)s.lenti=0;
}
export function tempi(){
  return {intervalli:0,totale:0,massimo:0,pause:0,lenti:0,leggera:false,precedente:0};
}
export function riepilogo(s){
  const m=s.misura;
  return {tipo:s.auto?"Clic":"Dito",fps:m.totale?Math.round(1000*m.intervalli/m.totale):0,
    pausa:Math.round(m.massimo),scatti:m.pause,attesa:Math.round(s.attesa),leggera:m.leggera};
}
