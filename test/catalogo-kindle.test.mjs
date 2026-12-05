// IL CATALOGO DEL KINDLE (`lib/catalogoKindle.js`), chiesto dal lettore per
// leggere i suoi libri sul Kindle sbloccato, con KOReader, puntando al NAS.
// Le pagine OPDS dalla biblioteca e dalla memoria del NAS, le copertine
// decise sullo stato del NAS, e la scrittura su un NAS finto.
import { pagineDelCatalogo, libriPerKindle, leggiFatte, copertineLassu, copertineDaMandare, copertinePerLePagine, pagineDaScrivere, scriviIlCatalogo, nomeCopertina, impronta, INDICE, CARTELLA_KINDLE } from "../src/lib/catalogoKindle.js";

const BASE = "https://nas.tail1234.ts.net/libri/";
const CASA = ["book-companion"];
const libri = [
  { id: "w1", title: "The Way of Kings", author: "Brandon Sanderson", saga: "Cosmere", series: "The Stormlight Archive", sagaOrder: 1, addedAt: 10 },
  { id: "w2", title: "Words of Radiance", author: "Brandon Sanderson", saga: "Cosmere", series: "The Stormlight Archive", sagaOrder: 2, addedAt: 30 },
  { id: "m1", title: "The Final Empire", author: "Brandon Sanderson", saga: "Cosmere", series: "Mistborn", sagaOrder: 1, addedAt: 20 },
  { id: "d1", title: "Mort & <altro>\u0007", author: "Terry Pratchett", saga: "Discworld", series: "Discworld", sagaOrder: 4, addedAt: 5, sinossi: "Sinossi: Death prende un apprendista." },
  { id: "d2", title: "Guards! Guards!", author: "Terry Pratchett", saga: "Discworld", sagaOrder: 8, addedAt: 6 },
  { id: "s1", title: "Neverwhere", author: "Neil Gaiman", addedAt: 1 },
  { id: "s2", title: "Anansi Boys", author: "Neil Gaiman", addedAt: 2 },
  { id: "c1", title: "Piranesi", author: "Susanna Clarke", addedAt: 0 },
  { id: "c2", title: "Gormenghast", author: "Mervyn Peake", addedAt: 0 },
  { id: "k1", title: "Kagurabachi v01", author: "Takeru Hokazono", saga: "Kagurabachi", sagaOrder: 1, tipo: "manga", addedAt: 3 },
  { id: "k2", title: "Kagurabachi v02", author: "Takeru Hokazono", saga: "Kagurabachi", sagaOrder: 2, tipo: "manga", addedAt: 4 },
  { id: "r1", title: "Hellboy rar", author: "Mike Mignola", saga: "Hellboy", sagaOrder: 1, tipo: "fumetti" },
  { id: "x1", title: "Solo qui", author: "Nessuno" },
  { id: "g1", title: "First and Only", author: "Dan Abnett", saga: "Warhammer 40K", series: "Gaunt's Ghosts", sagaOrder: 1, parte: "The Founding" },
  { id: "g2", title: "Ghostmaker", author: "Dan Abnett", saga: "Warhammer 40K", series: "Gaunt's Ghosts", sagaOrder: 2, parte: "The Founding" },
  { id: "g3", title: "Honour Guard", author: "Dan Abnett", saga: "Warhammer 40K", series: "Gaunt's Ghosts", sagaOrder: 4, parte: "The Saint" },
];
const sulNas = {
  w1: { pezzi: ["book-companion", "Libri", "Cosmere", "The Stormlight Archive", "Way of Kings & co.epub"], byte: 4200 },
  w2: { pezzi: ["book-companion", "Libri", "Cosmere", "The Stormlight Archive", "Words.epub"], byte: 5100 },
  m1: { pezzi: ["book-companion", "Libri", "Cosmere", "Mistborn", "Final Empire.epub"], byte: 3000 },
  d1: { pezzi: ["book-companion", "Libri", "Discworld", "Mort.epub"] },
  d2: { pezzi: ["book-companion", "Libri", "Discworld", "Guards.pdf"] },
  s1: { pezzi: ["book-companion", "Libri", "Neverwhere.epub"] },
  s2: { pezzi: ["book-companion", "Libri", "Anansi Boys.epub"] },
  c1: { pezzi: ["book-companion", "Libri", "Piranesi.epub"] },
  c2: { pezzi: ["book-companion", "Libri", "Gormenghast.epub"] },
  k1: { pezzi: ["book-companion", "Manga", "Kagurabachi", "v01.cbz"] },
  k2: { pezzi: ["book-companion", "Manga", "Kagurabachi", "v02.cbz"] },
  g1: { pezzi: ["book-companion", "Libri", "Warhammer 40K", "Gaunt's Ghosts", "The Founding", "First and Only.epub"] },
  g2: { pezzi: ["book-companion", "Libri", "Warhammer 40K", "Gaunt's Ghosts", "The Founding", "Ghostmaker.epub"] },
  g3: { pezzi: ["book-companion", "Libri", "Warhammer 40K", "Gaunt's Ghosts", "The Saint", "Honour Guard.epub"] },
  x9: { pezzi: [] },
  r1: { pezzi: ["book-companion", "Fumetti", "Hellboy", "Hellboy 01.cbr"] },
};
const stato = (id) => ({ w2: "reading", d1: "read" })[id] || "unread";
const progresso = (id) => (id === "w2" ? 0.42 : 0);
const pagine = (opz = {}) => pagineDelCatalogo(libri, sulNas, { base: BASE, casa: CASA, stato, progresso, ...opz });
// le voci di una pagina, come le legge KOReader: titolo e link
const voci = (xml) =>
  [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    titolo: /<title>([^<]*)<\/title>/.exec(e)?.[1],
    sotto: /rel="subsection" href="([^"]+)"/.exec(e)?.[1],
    prendi: /rel="http:\/\/opds-spec.org\/acquisition" href="([^"]+)" type="([^"]+)"(?: length="(\d+)")?/.exec(e),
    copertina: /rel="http:\/\/opds-spec.org\/image" href="([^"]+)"/.exec(e)?.[1],
    contenuto: /<content type="text">([\s\S]*?)<\/content>/.exec(e)?.[1],
    autore: /<author><name>([^<]*)<\/name><\/author>/.exec(e)?.[1],
  }));
const pagina = (p, href) => p.get(href.split("/").pop());

export default async (t) => {
  t.eq(
    "nel catalogo solo i libri col file sul NAS, in un formato che il Kindle apre (il CBR no)",
    libriPerKindle(libri, sulNas)
      .map((b) => b.id)
      .join(),
    "w1,w2,m1,d1,d2,s1,s2,c1,c2,k1,k2,g1,g2,g3"
  );

  const p = pagine();
  const indice = voci(p.get(INDICE));
  t.eq("l'indice: stai leggendo, i tipi che ci sono, gli ultimi arrivati", indice.map((v) => v.titolo).join(" | "), "Stai leggendo | Libri | Manga | Ultimi arrivati");
  t.c("…e dice quanti volumi", indice[1].contenuto === "12 volumi", indice[1].contenuto);
  t.c("i percorsi partono da /, cosi' valgono dalla rete di casa e da Tailscale", indice[1].sotto === `/libri/book-companion/${CARTELLA_KINDLE}/libri.xml`, indice[1].sotto);

  const raccolte = voci(pagina(p, indice[1].sotto));
  t.eq("i libri per raccolta, come lo scaffale, e in fondo i volumi soli", raccolte.map((v) => v.titolo).join(" | "), "Cosmere | Discworld | Neil Gaiman | Warhammer 40K | Volumi soli");
  const cosmere = voci(pagina(p, raccolte[0].sotto));
  t.eq("una raccolta divisa in serie porta alle sue serie", cosmere.map((v) => v.titolo).join(" | "), "Mistborn | The Stormlight Archive");
  const stormlight = voci(pagina(p, cosmere[1].sotto));
  t.eq("…e la serie ai volumi, in ordine di lettura col numero davanti", stormlight.map((v) => v.titolo).join(" | "), "1 · The Way of Kings | 2 · Words of Radiance");
  t.eq("il volume si scarica dal suo percorso sul NAS, scritto per un indirizzo", stormlight[0].prendi?.[1], "/libri/book-companion/Libri/Cosmere/The%20Stormlight%20Archive/Way%20of%20Kings%20%26%20co.epub");
  t.eq("…col tipo del file", stormlight[0].prendi?.[2], "application/epub+zip");
  t.eq("…e il peso, che KOReader scrive sul tasto", stormlight[0].prendi?.[3], "4200");
  t.c("lo stato e il punto di lettura stanno nella descrizione", /In lettura · 42%/.test(stormlight[1].contenuto), stormlight[1].contenuto);

  const disco = voci(pagina(p, raccolte[1].sotto));
  t.eq("una raccolta senza serie e' gia' l'elenco dei volumi", disco.map((v) => v.titolo).join(" | "), "4 · Mort &amp; &lt;altro&gt; | 8 · Guards! Guards!");
  t.eq("un PDF si scarica come PDF", disco[1].prendi?.[2], "application/pdf");
  t.c("un letto lo dice", /Letto/.test(disco[0].contenuto || ""), disco[0].contenuto);
  t.c("i caratteri di controllo non entrano nell'XML", !/\u0007/.test(p.get(raccolte[1].sotto.split("/").pop())), "c'e' \\u0007");
  t.eq("la descrizione: dove sta (la serie che si chiama come la raccolta non si ripete), lo stato, la quarta senza etichetta", disco[0].contenuto, "Discworld · n. 4\nLetto\nDeath prende un apprendista.");
  t.eq("l'autore sta nella voce", disco[0].autore, "Terry Pratchett");
  const gaunt = voci(pagina(p, raccolte[3].sotto));
  t.eq("una raccolta con una serie sola divisa in parti porta alle parti", gaunt.map((v) => `${v.titolo} (${v.contenuto})`).join(" | "), "The Founding (2 volumi) | The Saint (1 volume)");
  t.eq("…e la parte ai suoi volumi", voci(pagina(p, gaunt[0].sotto)).map((v) => v.titolo).join(" | "), "1 · First and Only | 2 · Ghostmaker");
  const soli = voci(pagina(p, raccolte[4].sotto));
  t.eq("i volumi soli per autore e titolo, senza numero", soli.map((v) => v.titolo).join(" | "), "Gormenghast | Piranesi");

  const manga = voci(pagina(p, voci(pagina(p, indice[2].sotto))[0].sotto));
  t.eq("un manga si scarica come CBZ", manga[0].prendi?.[2], "application/vnd.comicbook+zip");
  t.eq("stai leggendo: chi e' in lettura", voci(pagina(p, indice[0].sotto)).map((v) => v.titolo).join(), "Words of Radiance");
  t.eq("gli ultimi arrivati, il piu' nuovo in cima", voci(pagina(p, indice[3].sotto)).slice(0, 3).map((v) => v.titolo).join(" | "), "Words of Radiance | The Final Empire | The Way of Kings");

  const senzaNas = pagineDelCatalogo(libri.filter((b) => b.id !== "r1"), { s1: sulNas.s1 }, { base: BASE, casa: CASA });
  t.eq("un tipo senza volumi lassu' non si mostra", voci(senzaNas.get(INDICE)).map((v) => v.titolo).join(" | "), "Libri | Ultimi arrivati");

  // LE COPERTINE: decise sullo stato del NAS, col peso della copertina intera
  const lassu = copertineLassu([
    { name: "w1_900.jpg", type: "file" },
    { name: "w2_100.jpg", type: "file" },
    { name: "note.txt", type: "file" },
    { name: "k1_5.png", type: "directory" },
  ]);
  t.eq("lassu' si leggono le copertine dai nomi", [...lassu.keys()].join(), "w1_900,w2_100");
  const pesi = new Map([
    ["w1", 900],
    ["w2", 120],
    ["m1", 300],
    ["x1", 50],
  ]);
  const dentro = libriPerKindle(libri, sulNas);
  t.eq("si manda chi non ha lassu' la copertina di questo peso (una cambiata si rimanda)", copertineDaMandare(dentro, pesi, lassu).map((c) => c.id).join(), "w2,m1");
  t.eq("…al piu' tante per giro", copertineDaMandare(dentro, pesi, lassu, 1).map((c) => c.id).join(), "w2");
  t.eq("nelle pagine solo la copertina del peso di adesso", [...copertinePerLePagine(dentro, pesi, lassu)].join(), "w1,w1_900.jpg");
  t.eq("il nome dice il peso e il tipo", nomeCopertina("w1", 900, "image/png"), "w1_900.png");
  const conCopertina = voci(pagina(pagine({ copertine: new Map([["w1", "w1_900.jpg"]]) }), cosmere[1].sotto))[0];
  t.eq("la copertina sta accanto al volume", conCopertina.copertina, `/libri/book-companion/${CARTELLA_KINDLE}/copertine/w1_900.jpg`);

  // QUALI PAGINE SCRIVERE
  const fatte = Object.fromEntries([...p].map(([n, x]) => [n, impronta(x)]));
  t.eq("niente da riscrivere se niente e' cambiato", pagineDaScrivere(p, fatte).length, 0);
  const dopo = pagineDelCatalogo(libri, sulNas, { base: BASE, casa: CASA, stato: (id) => (id === "d2" ? "reading" : stato(id)), progresso });
  const da = pagineDaScrivere(dopo, fatte);
  t.c("un libro aperto riscrive solo le pagine dove compare", da.length === 4 && da.includes("leggendo.xml") && da.at(-1) === INDICE, da.join());
  t.eq("l'indice per ultimo, cosi' non porta mai a una pagina che lassu' non c'e'", pagineDaScrivere(p, {}).at(-1), INDICE);
  const memoria = (v) => ({ getItem: () => v });
  t.eq("la memoria delle pagine scritte: vuota la prima volta", JSON.stringify(leggiFatte(memoria(null))), "{}");
  t.eq("…e guasta vale vuota", JSON.stringify(leggiFatte(memoria("{rotta"))), "{}");
  t.eq("…e si rilegge", leggiFatte(memoria('{"index.xml":"abc"}'))[INDICE], "abc");

  // LA SCRITTURA, su un NAS finto
  const scritti = [];
  const nas = ({ chiusoDa = Infinity, rotta = null, manca = false } = {}) => ({
    elenca: async () => {
      if (manca) throw Object.assign(new Error("manca"), { motivo: "manca" });
      return [{ name: "w1_900.jpg", type: "file" }];
    },
    carica: async (pezzi, blob) => {
      if (scritti.length >= chiusoDa) throw Object.assign(new Error("chiuso"), { motivo: "solaLettura" });
      if (pezzi.at(-1) === rotta) throw new Error("intoppo");
      scritti.push({ dove: pezzi.join("/"), testo: blob.type?.includes("xml") ? await blob.text() : null });
    },
  });
  const miniatura = async (id) => new Blob(["x"], { type: id === "m1" ? "image/png" : "image/jpeg" });
  const opz = (n) => ({ ...n, pesi, miniatura, stato, progresso });
  const e1 = await scriviIlCatalogo(BASE, CASA, libri, sulNas, opz(nas({ manca: true })));
  t.eq("la prima volta: tutte le copertine (la cartella non c'e' ancora) e tutte le pagine", `${e1.copertine}/${e1.pagine}`, `3/${p.size}`);
  t.eq("le copertine prima delle pagine", scritti[0].dove, `book-companion/${CARTELLA_KINDLE}/copertine/w1_900.jpg`);
  t.eq("…col tipo nel nome", scritti[2].dove, `book-companion/${CARTELLA_KINDLE}/copertine/m1_300.png`);
  t.eq("l'indice per ultimo", scritti.at(-1).dove, `book-companion/${CARTELLA_KINDLE}/${INDICE}`);
  const conLe = scritti.filter((s) => s.testo).map((s) => s.testo).join();
  t.c("le pagine portano le copertine appena mandate, col loro tipo", conLe.includes('copertine/m1_300.png" type="image/png"'), "manca m1");
  scritti.length = 0;
  const e2 = await scriviIlCatalogo(BASE, CASA, libri, sulNas, { ...opz(nas()), fatte: e1.fatte });
  t.eq("il giro dopo, col NAS che ha la sola w1: le altre copertine, e le pagine dove compaiono", `${e2.copertine}`, "2");
  t.eq("…e le pagine uguali a quelle scritte non si riscrivono", e2.pagine, 0);

  scritti.length = 0;
  const e3 = await scriviIlCatalogo(BASE, CASA, libri, sulNas, opz(nas({ rotta: "w2_120.jpg" })));
  t.c("una copertina che non sale non ferma le pagine", e3.mancate === 1 && e3.pagine === p.size && !e3.chiuso, JSON.stringify(e3));
  scritti.length = 0;
  const e4 = await scriviIlCatalogo(BASE, CASA, libri, sulNas, { ...opz(nas({ chiusoDa: 0 })), pesi: new Map() });
  t.c("un NAS che non lascia scrivere ferma il giro e lo dice", e4.chiuso && e4.pagine === 0 && !Object.keys(e4.fatte).length, JSON.stringify(e4));
  scritti.length = 0;
  const e5 = await scriviIlCatalogo(BASE, CASA, libri, sulNas, opz(nas({ chiusoDa: 0, manca: true })));
  t.c("…anche alla prima copertina: le altre non si provano", e5.chiuso && e5.mancate === 1, JSON.stringify(e5));
  const e6 = await scriviIlCatalogo(BASE, CASA, libri, sulNas, { ...opz(nas({ manca: true })), miniatura: async (id) => (id === "w2" ? null : new Blob(["x"], { type: "image/jpeg" })) });
  t.c("una copertina che non si prepara si salta, senza essere un intoppo", e6.mancate === 0 && e6.copertine === 2, JSON.stringify(e6));
};
