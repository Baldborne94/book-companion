// LE IMMAGINI DELLA STANZA DI WARHAMMER scelte dal lettore: un emblema per
// meta' (quello nuovo prende il posto del vecchio), i poster in fila
import { aggiungiImmagini, immaginiDellaStanza, chiaviDellaStanza, togliImmagine, POSTI_IMMAGINE, postiDellaStanza, leggiVociStanza, scriviVociStanza, fondiVociStanza, adottaImmagini, giroImmagini, pianoImmagini, fileNelSecchio, chiaveDalFile, chiaveImmagine, segnoNuovo } from "../src/lib/immaginiStanza.js";
import { inViaggio, dalViaggio } from "../src/lib/votiRaccolte.js";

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
  t.eq("i posti di Warhammer: un emblema e i poster per ogni metà (le scatole sono state tolte)", postiDellaStanza("warhammer").map((x) => x.id).join(), "em40k,emfan,p40k,pfan");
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

  // LE IMMAGINI VIAGGIANO (il lettore: «falle viaggiare su tutti i
  // dispositivi»): due dispositivi, ognuno con la sua memoria e le sue voci,
  // e un secchio solo
  const memoria = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
  };
  const lassu = new Map();
  const secchio = {
    elenca: async () => [...lassu.keys()],
    scarica: async (n) => lassu.get(n) ?? null,
    carica: async (n, b) => (lassu.set(n, b), true),
    togli: async (nomi) => nomi.forEach((n) => lassu.delete(n)),
  };
  const dispositivo = (seme) => ({ d: deposito(), st: memoria(), caso: () => seme });
  const A = dispositivo(0.1);
  const B = dispositivo(0.9);
  // un giro: A e B si mandano le voci (come nella colonna delle raccolte), poi ognuno fa il suo giro
  const giro = async () => {
    for (const x of [A, B, A]) {
      const altro = x === A ? B : A;
      const arrivate = dalViaggio(inViaggio([], [], [], [], leggiVociStanza(altro.st))).stanza;
      await giroImmagini({ voci: scriviVociStanza(arrivate, x.st), secchio, deposito: x.d });
    }
  };
  const vede = async (x, posto) => byte((await immaginiDellaStanza(x.d))[posto]);
  await aggiungiImmagini("p40k", ["uno", "due"], A.d, { ora: 1000, caso: A.caso, st: A.st });
  await aggiungiImmagini("emfan", ["drago"], A.d, { ora: 2000, caso: A.caso, st: A.st });
  await giro();
  t.eq("i poster scelti su un dispositivo arrivano sull'altro, in ordine", await vede(B, "p40k"), "uno,due");
  t.eq("e l'emblema anche", await vede(B, "emfan"), "drago");
  t.eq("i byte stanno nel secchio, uno per immagine", lassu.size, 3);
  const [primo] = (await chiaviDellaStanza(B.d)).p40k;
  await togliImmagine(primo, B.d, { ora: 3000, st: B.st });
  await giro();
  t.eq("un poster tolto sull'altro se ne va anche di qui", await vede(A, "p40k"), "due");
  t.eq("e dal secchio", lassu.size, 2);
  // due emblemi scelti prima di incontrarsi: vince il piu' nuovo, ovunque
  await aggiungiImmagini("em40k", ["aquila A"], A.d, { ora: 5000, caso: A.caso, st: A.st });
  await aggiungiImmagini("em40k", ["aquila B"], B.d, { ora: 6000, caso: B.caso, st: B.st });
  await giro();
  t.eq("due emblemi scelti sui due dispositivi: vince il più nuovo, su tutti e due", `${await vede(A, "em40k")}|${await vede(B, "em40k")}`, "aquila B|aquila B");
  t.eq("e quello perso se ne va anche dal secchio", lassu.size, 3);
  t.c("nello stesso millesimo due dispositivi non scrivono la stessa chiave", segnoNuovo(1000, () => 0.1) !== segnoNuovo(1000, () => 0.2), "");
  // un emblema cambiato sullo stesso dispositivo: il vecchio se ne va qui e altrove
  await aggiungiImmagini("em40k", ["aquila C"], A.d, { ora: 7000, caso: A.caso, st: A.st });
  t.eq("un emblema cambiato lascia qui un'immagine sola", (await chiaviDellaStanza(A.d)).em40k.length, 1);
  await giro();
  t.eq("e sull'altro arriva al posto di quello di prima", `${await vede(B, "em40k")}|${(await chiaviDellaStanza(B.d)).em40k.length}|${lassu.size}`, "aquila C|1|3");
  // un file che il secchio elenca ma non consegna: niente si scrive, e si riprova
  {
    const C = dispositivo(0.3);
    let avvisi = 0;
    const muto = { ...secchio, scarica: async () => null };
    const voci = scriviVociStanza(leggiVociStanza(A.st), C.st);
    await giroImmagini({ voci, secchio: muto, deposito: C.d, arrivate: () => avvisi++ });
    t.eq("un'immagine che non arriva non lascia una chiave vuota", `${Object.values(await chiaviDellaStanza(C.d)).flat().length}|${avvisi}`, "0|0");
    await giroImmagini({ voci, secchio, deposito: C.d, arrivate: () => avvisi++ });
    t.eq("e al giro dopo arriva, e la sala lo sa una volta", `${await vede(C, "p40k")}|${avvisi}`, "due|1");
  }
  // UN POSTO CHE NON C'E' PIU' (le scatole del negozio, tolte dal lettore):
  // le sue immagini se ne vanno da qui, dal secchio e dall'altro dispositivo
  {
    const D = dispositivo(0.4);
    const E = dispositivo(0.6);
    const scatola = chiaveImmagine("s40k", "0mscatola0000");
    const poster = chiaveImmagine("pfan", "0mposter00000");
    const viva = [{ id: `stanza|${scatola}`, updatedAt: 9e12 }, { id: `stanza|${poster}`, updatedAt: 1 }];
    await D.d.scrivi(poster, "poster");
    await D.d.scrivi(scatola, "scatola");
    await E.d.scrivi(scatola, "scatola");
    lassu.set(fileNelSecchio(scatola), "scatola");
    scriviVociStanza(viva, D.st);
    await giroImmagini({ voci: scriviVociStanza(viva, D.st), secchio, deposito: D.d, st: D.st, ora: 5 });
    t.eq("un'immagine di un posto tolto se ne va da qui e dal secchio, e quella di un posto che c'è resta e sale", `${(await D.d.chiavi("stanza_img:")).join()}|${lassu.has(fileNelSecchio(scatola))}|${lassu.has(fileNelSecchio(poster))}`, `${poster}|false|true`);
    const lapide = leggiVociStanza(D.st).find((v) => v.id === `stanza|${scatola}`);
    t.eq("e la sua voce diventa una lapide che vince anche una voce più nuova", `${lapide?.deleted}|${lapide?.updatedAt > 9e12}`, "true|true");
    await giroImmagini({ voci: scriviVociStanza(leggiVociStanza(D.st), E.st), secchio, deposito: E.d, st: E.st });
    t.eq("e dall'altro dispositivo, dove arriva il poster", (await E.d.chiavi("stanza_img:")).join(), poster);
    // un'immagine del posto tolto che sta solo qui, senza voce e mai salita
    const F = dispositivo(0.7);
    await F.d.scrivi(chiaveImmagine("sfan", "0msolaqui0000"), "sola");
    await giroImmagini({ voci: [], secchio, deposito: F.d, st: F.st });
    t.eq("anche quella che sta solo qui, mai salita, se ne va", (await F.d.chiavi("stanza_img:")).length, 0);
    // e una voce viva di un posto tolto, senza byte da nessuna parte: diventa lapide
    const G = dispositivo(0.8);
    const sola = chiaveImmagine("sfan", "0msolavoce000");
    await giroImmagini({ voci: scriviVociStanza([{ id: `stanza|${sola}`, updatedAt: 3 }], G.st), secchio, deposito: G.d, st: G.st });
    t.eq("e una voce viva di un posto tolto diventa lapide", leggiVociStanza(G.st).find((v) => v.id === `stanza|${sola}`)?.deleted, true);
  }
  // le immagini scelte quando restavano qui: partono con l'ora 1
  const vecchio = dispositivo(0.5);
  await vecchio.d.scrivi(chiaveImmagine("pmanga", 0), "vecchio");
  await adottaImmagini({ deposito: vecchio.d, st: vecchio.st });
  t.eq("un'immagine di prima prende la sua voce, con l'ora 1", JSON.stringify(leggiVociStanza(vecchio.st)), JSON.stringify([{ id: `stanza|${chiaveImmagine("pmanga", 0)}`, updatedAt: 1 }]));
  t.eq("e una lapide arrivata la vince", fondiVociStanza(leggiVociStanza(vecchio.st), [{ id: `stanza|${chiaveImmagine("pmanga", 0)}`, updatedAt: 2, deleted: true }])[0].deleted, true);
  // il piano, sullo stato
  const v = (k, deleted) => ({ id: `stanza|${k}`, updatedAt: 1, ...(deleted ? { deleted } : {}) });
  t.eq(
    "il piano: scende quel che qui manca, sale quel che lassù manca, le lapidi si tolgono da dove ci sono, e chi non c'è da nessuna parte aspetta",
    JSON.stringify(pianoImmagini({ voci: [v("a"), v("b"), v("c", true), v("d"), v("e")], qui: ["b", "c", "e"], lassu: ["a", "c", "e"] })),
    JSON.stringify({ scendere: ["a"], salire: ["b"], togliereQui: ["c"], togliereLassu: ["c"] })
  );
  t.eq("il nome nel secchio torna la chiave", chiaveDalFile(fileNelSecchio(chiaveImmagine("pfan", "0mabc12340abc"))), chiaveImmagine("pfan", "0mabc12340abc"));
  t.eq("e un file che non è un'immagine della stanza non è una chiave", chiaveDalFile("altro.cover"), null);
  t.eq("in viaggio con le raccolte, e ognuna al suo posto", JSON.stringify(dalViaggio(inViaggio([{ id: "saga|x" }], [], [], [], [v("k")]))), JSON.stringify({ preferite: [{ id: "saga|x" }], voti: [], dispositivi: [], chiavi: [], stanza: [v("k")], kindle: [] }));
};
