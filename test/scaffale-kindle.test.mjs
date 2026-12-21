// LO SCAFFALE DEL KINDLE (`lib/scaffaleKindle.js`), chiesto dal lettore: «il
// prossimo volume già sul Kindle» e «le raccolte dell'app come collezioni di
// KOReader». Il file che il plugin legge dal NAS: cosa tenere sul Kindle, il
// volume dopo quello che hai in mano, la raccolta e il posto di ogni libro,
// l'impronta con cui KOReader lo riconosce.
import { scaffaleDelKindle, scriviLoScaffale, primaLeCopertine, daScaricareDaSolo, raccolteDei, corpoScaffale, STATO_KINDLE, TENERE_MAX } from "../src/lib/scaffaleKindle.js";

const BASE = "https://nas.tail1234.ts.net/libri/";
const libri = [
  { id: "d1", title: "The Colour of Magic", author: "Terry Pratchett", saga: "Discworld", sagaOrder: 1 },
  { id: "d2", title: "The Light Fantastic", author: "Terry Pratchett", saga: "Discworld", sagaOrder: 2 },
  { id: "d3", title: "Equal Rites", author: "Terry Pratchett", saga: "Discworld", sagaOrder: 3 },
  { id: "d4", title: "Mort", author: "Terry Pratchett", saga: "Discworld", sagaOrder: 4 },
  { id: "m1", title: "The Final Empire", author: "Brandon Sanderson", saga: "Mistborn", sagaOrder: 1 },
  { id: "m2", title: "The Well of Ascension", author: "Brandon Sanderson", saga: "Mistborn", sagaOrder: 2 },
  { id: "k1", title: "Kagurabachi v01", author: "Takeru Hokazono", saga: "Kagurabachi", sagaOrder: 1, tipo: "manga" },
  { id: "k2", title: "Kagurabachi v02", author: "Takeru Hokazono", saga: "Kagurabachi", sagaOrder: 2, tipo: "manga" },
  { id: "p1", title: "Piranesi", author: "Susanna Clarke" },
  { id: "h1", title: "Hellboy 01", author: "Mike Mignola", saga: "Hellboy", sagaOrder: 1, tipo: "fumetti" },
];
const sulNas = {
  d1: { pezzi: ["book-companion", "Libri", "Discworld", "01 The Colour of Magic.epub"], byte: 1000 },
  d2: { pezzi: ["book-companion", "Libri", "Discworld", "02 The Light Fantastic.epub"], byte: 2000 },
  d3: { pezzi: ["book-companion", "Libri", "Discworld", "03 Equal Rites.epub"], byte: 3000 },
  d4: { pezzi: ["book-companion", "Libri", "Discworld", "04 Mort.pdf"], byte: 4000 },
  m1: { pezzi: ["book-companion", "Libri", "Mistborn", "01.epub"], byte: 5000 },
  // m2 non e' sul NAS
  k1: { pezzi: ["book-companion", "_Kindle", "fumetti", "k1_9000_k1.cbz"], byte: 900 },
  k2: { pezzi: ["book-companion", "Manga", "Kagurabachi", "v02.cbz"], byte: 9100 },
  p1: { pezzi: ["book-companion", "Libri", "Piranesi.epub"], byte: 6000 },
  h1: { pezzi: ["book-companion", "Fumetti", "Hellboy", "Hellboy 01.cbz"], byte: 7000 },
};
const stati = { d1: "read", d2: "reading", m1: "read", k1: "reading", h1: "reading", p1: "reading" };
const stato = (id) => stati[id] || "unread";
const letto = (id) => ({ d2: 30, k1: 20, h1: 40, p1: 50 })[id] || 0;
const documenti = new Map([
  ["d2", new Map([["2000", "aaaa"]])],
  ["d3", new Map([["2999", "vecchia"]])],
  ["k1", new Map([["9000", "originale"], ["900", "copia"]])],
]);
const fai = (opz = {}) => scaffaleDelKindle(libri, sulNas, { base: BASE, stato, letto, documenti, ...opz });

export default async (t) => {
  const s = fai();
  const per = new Map(s.libri.map((v) => [v.id, v]));
  t.eq("autore sul Kindle", per.get("d2").autore, "Terry Pratchett");
  t.eq("saga sul Kindle", per.get("d2").saga, "Discworld");
  t.eq("ordine sul Kindle", per.get("d2").ordine, 2);
  t.eq("stato sul Kindle", per.get("d2").stato, "reading");
  t.c("download manuale disponibile", per.get("d2").scaricabile);
  t.eq("c'e' la versione", s.versione, 1);
  t.eq("sullo scaffale i libri che il Kindle apre, col file sul NAS", [...per.keys()].sort().join(","), "d1,d2,d3,d4,h1,k1,k2,m1,p1");

  // cosa tenere sul Kindle
  t.eq(
    "da tenere: quelli in lettura dal piu' recente, poi il seguito; mai un fumetto senza la copia per il Kindle",
    s.tenere.join(","),
    "p1,d2,k1,d3"
  );
  t.c("un fumetto senza la sua copia non si scarica da solo, anche in lettura", !s.tenere.includes("h1"));
  t.c("un libro letto non si tiene", !s.tenere.includes("d1") && !s.tenere.includes("m1"));
  t.eq("al piu' quanti ne dice il tetto, i piu' recenti", fai({ max: 2 }).tenere.join(","), "p1,d2");
  t.eq("il tetto di serie", TENERE_MAX, 20);

  // il volume dopo, se finissi adesso quello che hai in mano
  t.eq("il seguito del volume in lettura", s.seguito.d2, "d3");
  t.eq("e il seguito del seguito, che arriva senza l'app", s.seguito.d3, "d4");
  t.c("un seguito che non e' sul NAS non c'e'", !("m1" in s.seguito));
  t.c("un seguito senza la copia per il Kindle non c'e'", !("k1" in s.seguito));
  const tuttiLetti = fai({ stato: (id) => (id === "d3" ? "read" : stato(id)) });
  t.eq("un seguito gia' letto si salta: il passo e' il primo non letto", tuttiLetti.seguito.d2, "d4");
  t.c("niente seguito per chi non ha un volume dopo", !("d4" in s.seguito));

  // UN SEGUITO PER SAGA, quello del filo letto per ultimo: il Mondo Disco
  // numerato per serie (ogni serie dall'1) ha un filo per serie
  // nell'Ingresso, e sul Kindle scendeva un volume per serie
  const perSerie = [
    { id: "r1", title: "The Colour of Magic", saga: "Discworld", series: "Rincewind", sagaOrder: 1 },
    { id: "r2", title: "The Light Fantastic", saga: "Discworld", series: "Rincewind", sagaOrder: 2 },
    { id: "w1", title: "Equal Rites", saga: "Discworld", series: "Witches", sagaOrder: 1 },
    { id: "w2", title: "Wyrd Sisters", saga: "Discworld", series: "Witches", sagaOrder: 2 },
    { id: "x1", title: "Mort", saga: "Discworld", series: "Death", sagaOrder: 1 },
    { id: "x2", title: "Reaper Man", saga: "Discworld", series: "Death", sagaOrder: 2 },
  ];
  const nasSerie = Object.fromEntries(perSerie.map((b, i) => [b.id, { pezzi: ["book-companion", "Libri", "Discworld", `${b.id}.epub`], byte: 100 + i }]));
  const lettiSerie = { r1: 10, w1: 30, x1: 20 };
  const serie = scaffaleDelKindle(perSerie, nasSerie, { base: BASE, stato: (id) => (id in lettiSerie ? "read" : "unread"), letto: (id) => lettiSerie[id] || 0 });
  t.eq("un seguito solo per saga, quello del volume letto per ultimo", serie.tenere.join(","), "w2");

  // come il plugin trova i file
  t.eq("il percorso da `/`, come il catalogo", per.get("d2").percorso, "/libri/book-companion/Libri/Discworld/02%20The%20Light%20Fantastic.epub");
  t.eq("il nome del file", per.get("d2").file, "02 The Light Fantastic.epub");
  t.eq("e il peso", per.get("d2").peso, 2000);
  t.eq("l'impronta del file di adesso", per.get("d2").documento, "aaaa");
  t.eq("un'impronta di un altro peso e' di un altro file", per.get("d3").documento, null);
  t.eq("il fumetto ha l'impronta della sua copia", per.get("k1").documento, "copia");

  // LA COPIA DI UN FUMETTO E IL SUO ORIGINALE: chi ha preso l'originale dal
  // catalogo prima della copia ha gia' quel volume, e la copia si scarica col
  // nome dell'originale (mai «k1_9000_k1»)
  const originali = { ...sulNas, k1: { pezzi: ["book-companion", "Manga", "Kagurabachi", "Kagurabachi v01 [Gruppo].cbz"], byte: 9000 } };
  const conOriginali = new Map(fai({ originali }).libri.map((v) => [v.id, v]));
  t.eq("la copia si scarica col nome dell'originale", conOriginali.get("k1").nome, "Kagurabachi v01 [Gruppo].cbz");
  t.eq("e porta l'originale col suo peso e la sua impronta", JSON.stringify(conOriginali.get("k1").altri), JSON.stringify([{ peso: 9000, documento: "originale" }]));
  t.eq("il file da scaricare resta la copia", conOriginali.get("k1").percorso, "/libri/book-companion/_Kindle/fumetti/k1_9000_k1.cbz");
  t.c("un libro che non e' una copia non ha un altro nome ne' altri file", !("nome" in conOriginali.get("d2")) && !("altri" in conOriginali.get("d2")));
  t.c("senza originali niente nome", !("nome" in per.get("k1")));
  const daCbr = fai({ originali: { ...sulNas, k1: { pezzi: ["book-companion", "Manga", "Kagurabachi", "Kagurabachi v01.cbr"], byte: 9000 } } });
  t.eq("la copia di un CBR e' uno zip, e il nome lo dice", daCbr.libri.find((v) => v.id === "k1").nome, "Kagurabachi v01.cbz");

  // la copertina dell'app, grande, per il plugin
  const conCopertine = new Map(fai({ copertine: new Map([["d2", ["book-companion", "_Kindle", "copertine-grandi", "d2_700.jpg"]]]) }).libri.map((v) => [v.id, v]));
  t.eq("un libro con la copertina grande lassu' ne porta il percorso", conCopertine.get("d2").copertina, "/libri/book-companion/_Kindle/copertine-grandi/d2_700.jpg");
  t.c("chi non ce l'ha non porta niente", !("copertina" in conCopertine.get("d3")));

  // le raccolte e il posto
  t.eq("la raccolta e' il ripiano della Libreria", per.get("d3").raccolta, "Discworld");
  t.eq("e il posto e' l'ordine di lettura", [1, 2, 3, 4].map((i) => per.get(`d${i}`).posto).join(","), "1,2,3,4");
  t.eq("un volume a se' non ha raccolta", per.get("p1").raccolta, null);
  t.eq("ne' posto", per.get("p1").posto, null);
  t.eq("raccolteDei da' nome e posto", JSON.stringify(raccolteDei(libri.slice(0, 2)).get("d2")), JSON.stringify({ nome: "Discworld", posto: 2 }));

  // una raccolta tolta dal Kindle non c'e' da nessuna parte
  const fuori = fai({ fuori: new Set(["d1", "d2", "d3", "d4"]) });
  t.c("una raccolta fuori dal Kindle non c'e' nello scaffale", !fuori.libri.some((v) => v.saga === "Discworld" || v.raccolta === "Discworld" || v.id.startsWith("d")));
  t.c("le saghe non escluse restano consultabili", fuori.libri.some(v => v.saga === "Mistborn"));
  const preferiti = scaffaleDelKindle(libri.map(b => ({ ...b, fav: b.id === "d2" })), sulNas, { base: BASE });
  t.eq("solo i preferiti espliciti", preferiti.libri.filter(v => v.preferito).map(v => v.id).join(","), "d2");
  t.c("ne' da tenere", !fuori.tenere.some((id) => id.startsWith("d")));
  t.c("ne' come seguito", !Object.keys(fuori.seguito).length);

  t.c("solo la copia per il Kindle di un fumetto si scarica da sola", daScaricareDaSolo(sulNas.k1) && !daScaricareDaSolo(sulNas.k2) && !daScaricareDaSolo(sulNas.h1));
  t.c("ePub e PDF si'", daScaricareDaSolo(sulNas.d1) && daScaricareDaSolo(sulNas.d4));
  t.c("un CBR no", !daScaricareDaSolo({ pezzi: ["x", "a.cbr"] }));

  // lo stesso stato da' gli stessi byte, scritti una volta sola
  t.eq("stessi byte", corpoScaffale(fai()), corpoScaffale(s));
  const scritti = [];
  const carica = async (pezzi, blob) => scritti.push({ pezzi, testo: await blob.text() });
  const uno = await scriviLoScaffale(["book-companion"], s, { carica });
  t.c("si scrive la prima volta", uno.scritto && scritti.length === 1);
  t.eq("accanto al catalogo", scritti[0].pezzi.join("/"), `book-companion/_Kindle/${STATO_KINDLE}`);
  t.eq("ed e' lo scaffale", JSON.parse(scritti[0].testo).tenere.join(","), s.tenere.join(","));
  const due = await scriviLoScaffale(["book-companion"], s, { carica, fatta: uno.fatta });
  t.c("uguale non si riscrive", !due.scritto && scritti.length === 1);
  const tre = await scriviLoScaffale(["book-companion"], fai({ max: 1 }), { carica, fatta: uno.fatta });
  t.c("cambiato si riscrive", tre.scritto && scritti.length === 2 && tre.fatta !== uno.fatta);

  // LE COPERTINE GRANDI, PRIMA QUELLE DEI LIBRI IN MANO: se ne mandano 200
  // per giro, e quella di Elantris aspettava dietro a mille altre
  {
    const B = (id) => ({ id });
    const tutti = [B("a"), B("b"), B("c"), B("d"), B("e"), B("f")];
    const quando = { b: 100, d: 300 };
    const ordine = primaLeCopertine(tutti, { tenere: ["f"], seguito: { f: "e" } }, (id) => quando[id] || 0).map((b) => b.id);
    t.eq("prima chi si tiene e il suo seguito, poi i letti da poco, poi gli altri", ordine.join(""), "efdbac");
  }
};
