// IL RETRO DEL LIBRO PRESO IN MANO nella sala: la quarta della scheda, la
// fonte detta, e il testo che sta sul retro
import { retroDelLibro, fonteDelRetro, impagina } from "../src/lib/retroSala.js";

export default async (t) => {
  const salvati = [];
  const salva = (p) => salvati.push(p);
  const rete = async () => ({ testo: "Dal catalogo: una storia di guerra." });

  const scritto = await retroDelLibro({ id: "a", sinossi: "SUMMARY: Horus cade.", fileType: "epub" }, { cercaRetro: rete, salva });
  t.eq("la quarta già scritta sul libro, senza etichetta", scritto.testo, "Horus cade.");
  t.eq("e dal file", scritto.fonte, "file");
  t.eq("niente rete né scritture se c'è già", salvati.length, 0);

  const dalCatalogo = await retroDelLibro({ id: "b", sinossi: "", title: "X", fileType: "epub" }, { cercaRetro: rete, salva });
  t.eq("il file guardato senza quarta: si chiede al catalogo", dalCatalogo.fonte, "rete");
  t.eq("e si salva sul libro con la sua fonte", JSON.stringify(salvati.pop()), JSON.stringify({ id: "b", sinossi: "Dal catalogo: una storia di guerra.", sinossiFonte: "rete" }));

  const fumetto = await retroDelLibro({ id: "c", title: "Y", fileType: "cbz" }, { cercaRetro: async () => null, salva });
  t.eq("niente da nessuna parte: niente retro", fumetto, null);
  t.eq("e il file guardato si ricorda vuoto", JSON.stringify(salvati.pop()), JSON.stringify({ id: "c", sinossi: "" }));

  const rotta = await retroDelLibro({ id: "d", sinossi: "", title: "Z" }, { cercaRetro: async () => { throw new Error("rete"); }, salva });
  t.eq("la rete che cade non è un guasto del retro", rotta, null);
  t.eq("la fonte come nella scheda", [fonteDelRetro({ sinossiMia: true }), fonteDelRetro({ sinossiFonte: "rete" }), fonteDelRetro({})].join(), "oracolo,rete,file");

  // una lettera larga quanto mezzo corpo
  const misura = (s, corpo) => s.length * corpo * 0.5;
  const corto = impagina("Una frase breve.", misura, { largo: 300, alto: 400 });
  t.eq("un testo corto sta al corpo più grande", corto.corpo, 30);
  const lungo = impagina("parola ".repeat(120), misura, { largo: 300, alto: 400 });
  t.c("un testo lungo scende di corpo finché sta nell'altezza", lungo.corpo < 30 && lungo.righe.length * lungo.corpo * 1.3 <= 400 && !lungo.tagliato, `${lungo.corpo}`);
  t.c("e ogni riga sta nella larghezza", lungo.righe.every((r) => misura(r, lungo.corpo) <= 300), "");
  const enorme = impagina("parola ".repeat(2000), misura, { largo: 300, alto: 400 });
  t.c("quel che non entra al corpo più piccolo finisce coi puntini", enorme.tagliato && enorme.corpo === 13 && enorme.righe.at(-1).endsWith("…") && enorme.righe.length * 13 * 1.3 <= 400, `${enorme.righe.length}`);
};
