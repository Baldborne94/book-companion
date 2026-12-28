import { prepara, dopo, profiloLocale } from "../src/lib/oracoloKindle.js";
export default async t => {
  const libro = { id:"x", documento:"a".repeat(32), saga:"S", ordine:2 };
  const c = {azione:"profilo",revisione:2,prima:3,tipo:"epub",volumi:[],nome:"Aramis",testo:"Già letto"};
  const archivio = {...libro,versione:1,schede:[c,{...c,prima:5,testo:"Futuro"}]};
  const consulta = n => profiloLocale(archivio,"x",libro.documento,"ARAMIS","epubcfi(/6/"+(2*n)+"!/4/2:5)");
  t.eq("il profilo resta chiuso prima della soglia",consulta(2).error,"posizioneKindle");
  t.eq("riuso gratuito solo del profilo ammesso",consulta(3).answer,"Già letto");
  t.eq("profilo successivo",consulta(5).answer,"Futuro");
  c.volumi=[{id:"z"}];
  t.eq("fonti non verificabili",consulta(3).error,"posizioneKindle");
  const dato = { nome:"Canis Vertex", answer:"Ritratto", tappe:[{libro,fino:"epubcfi(/6/74[cap]!/4/2:5)"}],
    passaggi:[{libro,cfi:"epubcfi(/6/2!/4/2:1)",testo:"privato"}] };
  const voce = prepara(dato,libro,"epub",[],()=>null);
  t.eq("contano le fonti e non la richiesta",voce.prima,2);
  t.eq("alias senza riscontro",prepara({...dato,alias:["sconosciuto"]},libro,"epub",[],()=>null).prima,38);
  t.eq("testo identico",voce.testo,dato.answer);
  t.eq("nessun estratto",JSON.stringify(voce).includes("privato"),false);
  t.eq("PDF",dopo("8","pdf"),9);
  t.eq("posizione dubbia",dopo("90%","epub"),null);
  dato.passaggi[0].cfi="epubcfi(/6/76!/4/2:1)";
  t.eq("passaggio futuro",prepara(dato,libro,"epub",[],()=>null),null);
  dato.passaggi[0].libro={id:"z"};
  t.eq("volume sconosciuto",prepara(dato,libro,"epub",[],()=>null),null);
};
