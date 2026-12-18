import { ultimiMesi } from "../src/lib/mesi.js";
import { registraInvii, registraScambio, scambi } from "../src/lib/scambi.js";
import { misureScaffale, altezzaStimata } from "../src/lib/ripiani.js";

export default async t => {
  const mesi = ultimiMesi({
    telefono: { "2025-12-31": 90, "2026-01-03": 1 },
    "kindle:k": { "2025-12-31": 120, "2026-01-30": 90 }
  }, [{ entries: [{ finished:new Date(2025,11,15).getTime() }] }], new Date(2026,0,10).getTime());
  t.eq("anno mobile", mesi.length, 12);
  t.eq("dicembre app", mesi[1].app, 90);
  t.eq("dicembre Kindle", mesi[1].kindle, 120);
  t.eq("dicembre finiti", mesi[1].letti, 1);
  t.eq("ignora date future", mesi[0].kindle, 0);
  const dati = new Map();
  const st = { getItem:k => dati.get(k), setItem:(k,v)=>dati.set(k,v) };
  registraInvii([{documento:"a", progresso:"2"}, {documento:"b", progresso:"3"}],
    [{documento:"a",libro:"1"},{documento:"b",libro:"1"}], st, 42);
  t.eq("un invio per libro", scambi("1", st).length, 1);
  t.eq("data invio", scambi("1", st)[0].ora, 42);
  for (let i=1;i<=26;i++) registraScambio("1","Kindle → app",{progresso:i},st);
  t.eq("limite per libro", scambi("1",st).length,20);
  t.eq("più recente", scambi("1",st)[0].progresso,"26");
  t.eq("isolamento", scambi("2",st).length,0);
  t.c("griglia compatta", altezzaStimata(50,650,misureScaffale("piccole","fitta")) < altezzaStimata(50,650));
  t.c("griglia grande", altezzaStimata(50,650,misureScaffale("grandi")) > altezzaStimata(50,650));
};
