import { richiesta, protetto } from "../src/lib/iaLocale.js";
export default async t => {
  const documento = "a".repeat(32);
  const v = { id:"x", stato:"reading", documento, ordine:2, saga:"S", serie:"T", percorso:"file.epub" };
  const q = richiesta(v, { documento, progresso:"/body/DocFragment[4]/body/p" });
  t.eq("frammento escluso",q.prima,4);
  t.eq("no percentuale",richiesta(v,{documento,progresso:"70%"}),null);
  t.eq("PDF",richiesta({...v,percorso:"file.pdf"},{documento,progresso:"6"}).prima,6);
  const b = {...v, id:"b", stato:"read", ordine:1, documento:"b".repeat(32)};
  const a = { versione:1, richiesta:q, volumi:[b] };
  t.eq("saga valida",protetto({...a,sintesiSaga:"OK"},q,[v,b],()=>true).sintesiSaga,"OK");
  t.eq("saga nascosta",protetto({...a,sintesiSaga:"X"},q,[v,b],()=>false).sintesiSaga,undefined);
  t.eq("precedente",protetto(a,q,[v,b],()=>true).volumi.length,1);
  t.eq("riaperto",protetto(a,q,[v,b],()=>false).volumi.length,0);
  t.eq("serie diversa",protetto(a,q,[v,{...b,serie:"Z"}],()=>true).volumi.length,0);
  t.eq("ritorno indietro",protetto(a,{...q,prima:3},[v,b],()=>true),null);
  const preciso = {...a,richiesta:{...q,paragrafo:113}};
  t.eq("paragrafo precedente",protetto(preciso,{...q,paragrafo:112},[v,b],()=>true),null);
  t.c("paragrafo raggiunto",!!protetto(preciso,{...q,paragrafo:113},[v,b],()=>true));
  t.eq("altra edizione",protetto(a,{...q,documento:"x"},[v,b],()=>true),null);
}
