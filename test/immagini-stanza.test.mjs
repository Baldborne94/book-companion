// LE IMMAGINI DELLA STANZA DI WARHAMMER scelte dal lettore: un emblema per
// meta' (quello nuovo prende il posto del vecchio), i poster in fila
import { aggiungiImmagini, immaginiDellaStanza, chiaviDellaStanza, togliImmagine, POSTI_IMMAGINE, postiDellaStanza } from "../src/lib/immaginiStanza.js";

const byte = (l) => l.map((x) => x.blob).join();

const deposito = () => {
  const m = new Map();
  return {
    m,
    leggi: async (k) => m.get(k),
    scrivi: async (k, v) => void m.set(k, v),
    togli: async (k) => void m.delete(k),
    chiavi: async (p) => [...m.keys()].filter((k) => k.startsWith(p)),
  };
};

export default async (t) => {
  const d = deposito();
  t.eq("i posti di Warhammer: un emblema, i poster e le scatole per ogni metà", postiDellaStanza("warhammer").map((x) => x.id).join(), "em40k,emfan,p40k,pfan,s40k,sfan");
  t.eq("e quelli dei Manga: un emblema e i poster", postiDellaStanza("manga").map((x) => x.id).join(), "emmanga,pmanga");
  t.eq("la sala dei Libri e la fumetteria anche", ["libri", "fumetti"].map((x) => postiDellaStanza(x).map((y) => y.id).join()).join(" | "), "emlibri,plibri | emfumetti,pfumetti");
  t.eq("la rotonda no: non ha muri da tappezzare", postiDellaStanza("biblioteca").length, 0);
  t.eq("niente scelto, niente immagini", JSON.stringify(await immaginiDellaStanza(d)), JSON.stringify(Object.fromEntries(POSTI_IMMAGINE.map((x) => [x.id, []]))));
  await aggiungiImmagini("em40k", ["aquila1"], d);
  await aggiungiImmagini("em40k", ["aquila2"], d);
  t.eq("un emblema nuovo prende il posto del vecchio", byte((await immaginiDellaStanza(d)).em40k), "aquila2");
  await aggiungiImmagini("p40k", ["a", "b"], d);
  await aggiungiImmagini("p40k", ["c"], d);
  t.eq("i poster si aggiungono in fila, nell'ordine d'arrivo", byte((await immaginiDellaStanza(d)).p40k), "a,b,c");
  for (let i = 0; i < 12; i++) await aggiungiImmagini("pfan", [`f${i}`], d);
  t.eq("anche oltre il decimo, in ordine", byte((await immaginiDellaStanza(d)).pfan), "f0,f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11");
  const [prima] = (await chiaviDellaStanza(d)).p40k;
  t.eq("ogni immagine porta la sua chiave", (await immaginiDellaStanza(d)).p40k[0].chiave, prima);
  await togliImmagine(prima, d);
  t.eq("un poster si toglie da solo", byte((await immaginiDellaStanza(d)).p40k), "b,c");
  await aggiungiImmagini("p40k", ["d"], d);
  t.eq("e dopo, il nuovo va in fondo", byte((await immaginiDellaStanza(d)).p40k), "b,c,d");
  t.eq("un posto che non c'è non scrive niente", await aggiungiImmagini("boh", ["x"], d), 0);
  t.eq("le metà non si mischiano", (await immaginiDellaStanza(d)).emfan.length, 0);
  await aggiungiImmagini("pmanga", ["m1", "m2"], d);
  t.eq("le stanze nemmeno", `${byte((await immaginiDellaStanza(d)).pmanga)}|${byte((await immaginiDellaStanza(d)).p40k)}`, "m1,m2|b,c,d");
};
