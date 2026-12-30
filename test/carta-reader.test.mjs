import { usaCarta, prenotaPresa, confermaPresa } from "../src/lib/gestoCarta.js";
import { modoSvolta, preferenzeArchivio } from "../src/lib/readerSettings.js";

export default async t=>{
  const s={svolta:"carta",flow:"paginated",spread:"auto",cartaTipo:"0.82",cartaDurata:920,cartaSuono:true,cartaVolume:23};
  const m={layout:{divisor:2},settings:{axis:"horizontal",direction:"ltr"},isPaginated:true};
  t.eq("Carta viene riletta",modoSvolta("carta"),"carta");
  const salvate=preferenzeArchivio(s);
  for(const [k,v] of Object.entries(s))t.eq("preferenza "+k,salvate[k],v);
  t.c("tablet orizzontale",usaCarta(s,m,1503,902,false));
  t.c("rotazione",!usaCarta(s,m,902,1503,false));
  t.c("movimento ridotto",!usaCarta(s,m,1503,902,true));
  t.c("pagina singola",!usaCarta(s,{...m,layout:{divisor:1}},1503,902,false));
  t.c("flusso continuo",!usaCarta({...s,flow:"scrolled"},m,1503,902,false));
  for(const svolta of ["spazzata","dissolvenza","nessuna"])
    t.c("conserva "+svolta,!usaCarta({...s,svolta},m,1503,902,false));
  t.c("pressione lunga riservata alla selezione",!prenotaPresa({t:0},120,0,600));
  t.c("gesto verticale ignorato",!prenotaPresa({t:0},70,90,120));
  t.c("presa laterale",prenotaPresa({t:0},-30,2,110));
  t.c("rilascio oltre il centro",confermaPresa(.55,0));
  t.c("trascinamento breve e lento",!confermaPresa(.2,.3));
  t.c("slancio",confermaPresa(.14,.8));
  t.c("ritorno verso il bordo",!confermaPresa(.48,-.8));
};
