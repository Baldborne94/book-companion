import {tempi,passo,misura,riepilogo} from "../public/carta-tempi.js";
export default t=>{
  const m=tempi();
  for(const ms of [16,32,154,170])misura(m,ms);
  const r=riepilogo({misura:m,auto:true,attesa:2});
  t.eq("V7.2 rallenta dopo una pausa",passo(122),34);
  t.eq("V7.2 tempo normale",passo(17),17);
  t.eq("V7.2 registra il ritardo reale",r.pausa,122);
  t.eq("V7.2 pause",r.scatti,1);
  t.c("V7.2 ombra adattiva",r.leggera);
  t.eq("V7.2 distingue il telecomando",r.tipo,"Clic");
};