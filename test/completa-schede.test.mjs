// COMPLETA LE SCHEDE: autore, genere e saga da Hardcover, proposti e mai
// scritti sopra la mano del lettore.
//
// Chiesto dal lettore: «puoi identificare tu l'autore, il genere, la saga e
// distinguere tra serie e libri singoli?». Le risposte qui sotto sono prese
// dal vero Hardcover (28 novembre), ridotte ai campi che servono: tre
// errori del primo giro stanno qui perché non tornino («Dune» preso per «God
// Emperor of Dune», «A Game of Thrones» per la sua graphic novel, «The Last
// Unicorn» per una serie).
const memoria = {};
globalThis.localStorage = {
  getItem: (k) => (k in memoria ? memoria[k] : null),
  setItem: (k, v) => (memoria[k] = String(v)),
  removeItem: (k) => delete memoria[k],
};

const { daCompletare, sceltaDelLibro, genereDa, propostaDa, applica, proposteVive, completaSchede, titoloDaCercare, rigaDelPannello } = await import("../src/lib/completaSchede.js");
const { ChiaveRifiutata } = await import("../src/lib/hardcover.js");

const autore = (name, contribution = "Author") => ({ author: { name }, contribution });
const serie = (name, position, primary = 5, collection = false) => ({ series: { name, primary_books_count: primary }, position, collection });
const doc = (title, { autori = [], genres = [], fs = null, users = 100 } = {}) => ({ title, contributions: autori.map((a) => (typeof a === "string" ? autore(a) : a)), author_names: autori.map((a) => (typeof a === "string" ? a : a.author.name)), genres, featured_series: fs, users_count: users });

const DUNE = [
  doc("God Emperor of Dune", { autori: ["Frank Herbert"], genres: ["Science Fiction"], fs: serie("Dune", 4, 6), users: 2791 }),
  doc("Frank Herbert's Dune Saga Collection", { autori: ["Frank Herbert"], genres: ["Science Fiction"], fs: serie("Dune", 1, 6), users: 114 }),
  doc("Dune", { autori: ["Frank Herbert"], genres: ["Science Fiction", "Space Opera", "Classics"], fs: serie("Dune", 1, 6), users: 9000 }),
];
const TRONO = [
  doc("A Game Of Thrones #5", { autori: ["George R.R. Martin"], genres: ["Fantasy"], fs: serie("A Game of Thrones: The Graphic Novel", 5, 14), users: 15 }),
  doc("Game of Thrones Collection George R.R. Martin", { autori: ["George R.R. Martin"], users: 19 }),
];
const UNICORNO = [doc("The Last Unicorn", { autori: ["Peter S. Beagle"], genres: ["Fantasy"], fs: serie("The Last Unicorn", 1, 1), users: 1320 })];
const BERSERK = [
  doc("Berserk Deluxe Edition, Vol. 1", { autori: ["Kentaro Miura"], genres: ["Dark Fantasy", "Manga"], fs: serie("Berserk Deluxe Edition", 1, 14), users: 251 }),
  doc("Berserk of Gluttony (Light Novel), Vol. 1", { autori: ["Isshiki Ichika"], genres: ["Fantasy"], fs: serie("Berserk of Gluttony (Light Novel)", 1, 6), users: 18 }),
  doc("Berserk, Vol. 1", { autori: ["Kentaro Miura", autore("Jason DeAngelis", "Translator")], genres: ["Fantasy", "Manga", "Comics", "Horror"], fs: serie("Berserk", 1, 42), users: 753 }),
];
const CLAYMORE = [doc("Claymore, Vol. 1: Silver-eyed Slayer", { autori: ["Norihiro Yagi"], genres: ["Fantasy", "Young Adult"], fs: serie("クレイモア / Claymore", 1, 27), users: 130 })];
const SANGUE = [doc("Blood Song", { autori: ["Anthony Ryan"], genres: ["Fantasy", "Science Fiction", "Adventure"], fs: serie("Raven's Shadow", 1, 3), users: 1325 })];

let n = 0;
const L = (title, extra = {}) => ({ id: `l${++n}`, title, author: "", genre: "", fileType: "epub", ...extra });

export default async function (t) {
  // ---- il titolo da cercare ------------------------------------------------
  t.eq("via l'etichetta di chi ha impacchettato il file, e v01 è 1", titoloDaCercare("Berserk v01 (2019) (Digital) (aKraa)"), "Berserk 1");
  t.eq("i trattini bassi dei nomi da disco sono spazi", titoloDaCercare("Fullmetal_Alchemist_v03"), "Fullmetal Alchemist 3");

  // ---- chi si cerca, e quante volte -------------------------------------------
  {
    const libri = [
      ...[3, 1, 2].map((o) => L(`Berserk v0${o}`, { saga: "Berserk", sagaOrder: o, fileType: "cbz" })),
      L("Berserk extra", { saga: "berserk", fileType: "cbz" }),
      L("Blood Song", { author: "Anthony Ryan" }),
      L("A posto", { author: "Qualcuno", genre: "Fantasy · Epico", saga: "X" }),
      L("Senza saga ma tolta a mano", { author: "Qualcuno", genre: "Fantasy · Epico", sagaTolta: true }),
      L("", { author: "" }),
    ];
    const g = daCompletare(libri);
    t.eq("una domanda per saga, una per libro sciolto, niente per chi è a posto", g.length, 2);
    const ber = g.find((x) => x.saga);
    t.eq("la saga si cerca col suo primo volume", ber?.titolo, "Berserk v01");
    t.eq("e porta con sé tutti i suoi volumi, scritta come sia", ber?.libri.length, 4);
    t.eq("prima il solo titolo, poi col nome", g.find((x) => !x.saga)?.domande.join(" | "), "Blood Song | Blood Song Anthony Ryan");
    t.eq("un gruppo già visto non torna", daCompletare(libri, { [ber.chiave]: 1 }).length, 1);
    const blood = libri.find((b) => b.title === "Blood Song");
    t.eq("e un libro già cercato non torna perché ha cambiato gruppo", daCompletare([{ ...blood, saga: "Raven's Shadow" }], { [`libro:${blood.id}`]: 1 }).length, 0);
  }

  // ---- il libro giusto fra i risultati -------------------------------------------
  {
    t.eq("«Dune» è Dune, non un libro che lo contiene", sceltaDelLibro(DUNE, { titolo: "Dune", autore: "Frank Herbert" })?.users_count, 9000);
    t.eq("una raccolta non è il libro", sceltaDelLibro(DUNE.slice(0, 2), { titolo: "Dune" }), null);
    t.eq("«A Game of Thrones» non è la sua graphic novel n. 5", sceltaDelLibro(TRONO, { titolo: "A Game of Thrones", autore: "George R.R. Martin" }), null);
    t.eq("con un autore scritto, solo i suoi libri", sceltaDelLibro(DUNE, { titolo: "Dune", autore: "Brian Herbert Anderson" }), null);
    t.eq("«Herbert» basta", sceltaDelLibro(DUNE, { titolo: "Dune", autore: "Herbert" })?.title, "Dune");
    t.eq("per una saga: la serie col suo nome, non un'altra edizione né un altro Berserk", sceltaDelLibro(BERSERK, { titolo: "Berserk v01", saga: "Berserk" })?.title, "Berserk, Vol. 1");
    t.eq("«クレイモア / Claymore» è Claymore", sceltaDelLibro(CLAYMORE, { titolo: "Claymore v01", saga: "Claymore" })?.title, "Claymore, Vol. 1: Silver-eyed Slayer");
    t.eq("niente risultati, niente libro", sceltaDelLibro([], { titolo: "Il nome della rosa" }), null);
    t.eq("un cofanetto col titolo uguale non è il libro", sceltaDelLibro([...DUNE, doc("Dune: The Complete Collection", { autori: ["Frank Herbert"], users: 99999 })], { titolo: "Dune" })?.users_count, 9000);
    t.eq("un'edizione deluxe più letta non è la serie scritta", sceltaDelLibro([{ ...BERSERK[0], users_count: 5000 }, BERSERK[2]], { titolo: "Berserk v01", saga: "Berserk" })?.title, "Berserk, Vol. 1");
    t.eq("una serie che non è la saga scritta non vale", sceltaDelLibro(SANGUE, { titolo: "Berserk v01", saga: "Berserk" }), null);
  }

  // ---- i generi ------------------------------------------------------------------
  {
    t.eq("il primo che dice la storia, col suo sottogenere", genereDa(["Science Fiction", "Space Opera", "Classics"]), "Fantascienza · Space opera");
    t.eq("Adventure e Manga non battono Fantasy", genereDa(["Adventure", "Manga", "Fantasy", "Grimdark"]), "Fantasy · Grimdark");
    t.eq("il manga è un tipo, non un genere: Berserk è Fantasy", genereDa(["Fantasy", "Manga", "Comics", "Horror"]), "Fantasy");
    t.eq("solo avventura: Avventura", genereDa(["Adventure", "Young Adult"]), "Avventura");
    t.eq("un giallo", genereDa(["Mystery", "Crime", "Police Procedural"]), "Giallo · Poliziesco");
    t.eq("niente che si capisca, niente genere", genereDa(["Comics", "Graphic Novels"]), "");
    t.eq("e nessun genere da nessun genere", genereDa(undefined), "");
  }

  // ---- la proposta ------------------------------------------------------------------
  {
    const libri = [L("Blood Song", { author: "Anthony Ryan" }), L("Tower Lord", { saga: "Raven's Shadow" })];
    const [g] = daCompletare([libri[0]]);
    const p = propostaDa(g, SANGUE[0], libri);
    t.eq("l'autore scritto resta", p.righe[0].dopo.author, undefined);
    t.eq("il genere vuoto si riempie", p.righe[0].dopo.genre, "Fantasy");
    t.eq("la saga con la grafia della raccolta che c'è già", p.righe[0].dopo.saga, "Raven's Shadow");
    t.eq("col numero", p.righe[0].dopo.sagaOrder, 1);
    t.eq("e la riga lo dice", rigaDelPannello(p).a, "Fantasy · Raven's Shadow n. 1");
    const casa = [L("Tower Lord", { saga: "The Raven's Shadow Series" })];
    t.eq("una raccolta col nucleo dello stesso nome: la sua grafia", propostaDa(daCompletare([L("Blood Song")])[0], SANGUE[0], casa).righe[0].dopo.saga, "The Raven's Shadow Series");
    const tolta = L("Blood Song", { sagaTolta: true });
    t.eq("a chi ha la saga tolta a mano si propone l'autore, non la saga", JSON.stringify(propostaDa(daCompletare([tolta])[0], SANGUE[0], []).righe[0].dopo), JSON.stringify({ author: "Anthony Ryan", genre: "Fantasy" }));

    const [u] = daCompletare([L("The Last Unicorn", { author: "Peter S. Beagle" })]);
    const pu = propostaDa(u, UNICORNO[0], []);
    t.eq("una serie con un romanzo solo non è una serie", pu.righe[0].dopo.saga, undefined);
    t.eq("è un libro singolo, e si dice", pu.singolo && rigaDelPannello(pu).nota.includes("singolo"), true);

    const ber = daCompletare([1, 2].map((o) => L(`Berserk v0${o}`, { saga: "Berserk", sagaOrder: o, fileType: "cbz" })))[0];
    const pb = propostaDa(ber, BERSERK[2], []);
    t.eq("l'autore va a tutti i volumi della saga", pb.righe.filter((r) => r.dopo.author === "Kentaro Miura").length, 2);
    t.eq("l'autore, non il traduttore", pb.righe[0].dopo.author, "Kentaro Miura");
    t.eq("e la saga scritta non si tocca", pb.righe.some((r) => r.dopo.saga), false);

    const [c] = daCompletare([L("Claymore v01", { author: "Norihiro Yagi", genre: "Fantasy" })]);
    t.eq("una serie scritta in due alfabeti si scrive in quello che si legge", propostaDa(c, CLAYMORE[0], []).righe[0].dopo.saga, "Claymore");

    // la guida dell'app vince: Gardens of the Moon è Malazan, lo dice lei
    const [m] = daCompletare([L("Gardens of the Moon", { author: "Steven Erikson" })]);
    const pm = propostaDa(m, doc("Gardens of the Moon", { autori: ["Steven Erikson"], genres: ["Fantasy"], fs: serie("Malazan Book of the Fallen", 1, 10) }), []);
    t.eq("un libro che una guida riconosce non prende la saga da Hardcover", pm.righe[0].dopo.saga, undefined);
    t.eq("non trovato: nessuna riga", propostaDa(m, null, []).righe.length, 0);

    // IL SOTTOGENERE: un «Fantasy» scritto si completa nella sua famiglia
    const grim = doc("The Blade Itself", { autori: ["Joe Abercrombie"], genres: ["Fantasy", "Grimdark"], users: 900 });
    const solo = L("The Blade Itself", { author: "Joe Abercrombie", genre: "Fantasy", saga: "The First Law" });
    t.c("un genere senza sottogenere è da completare", daCompletare([solo]).length === 1, "");
    t.eq("e prende il sottogenere della sua famiglia", propostaDa(daCompletare([solo])[0], grim, []).righe[0]?.dopo.genre, "Fantasy · Grimdark");
    const altra = L("The Blade Itself", { author: "Joe Abercrombie", genre: "Horror", saga: "The First Law" });
    t.eq("mai un'altra famiglia", propostaDa(daCompletare([altra])[0], grim, []).righe.length, 0);
    const giaSotto = L("The Blade Itself", { author: "Joe Abercrombie", genre: "Fantasy · Epico", saga: "The First Law" });
    t.eq("e un sottogenere scritto resta", daCompletare([giaSotto]).length, 0);
    const soloFam = L("The Blade Itself", { author: "Joe Abercrombie", genre: "Fantasy", saga: "The First Law" });
    t.eq("Hardcover senza sottogenere: niente da proporre", propostaDa(daCompletare([soloFam])[0], doc("The Blade Itself", { autori: ["Joe Abercrombie"], genres: ["Fantasy"] }), []).righe.length, 0);
  }

  // ---- applicare il sottogenere -------------------------------------------------------
  {
    const a = L("Uno", { genre: "Fantasy" });
    const b = L("Due", { genre: "Horror" });
    const proposte = [{ chiave: "s", righe: [{ id: a.id, dopo: { genre: "Fantasy · Grimdark" } }, { id: b.id, dopo: { genre: "Fantasy · Grimdark" } }] }];
    const r = applica([a, b], proposte, new Set(["s"]));
    t.eq("il genere si raffina nella sua famiglia, e un'altra famiglia resta", r.libri.map((x) => x.genre).join(" | "), "Fantasy · Grimdark | Horror");
    t.eq("e la proposta resta viva finché non è scritta", proposteVive(proposte, [a]).length, 1);
    t.eq("scritta, non più", proposteVive(proposte, r.libri.slice(0, 1)).length, 0);
  }
  {
    const { leggiMemoria } = await import("../src/lib/completaSchede.js");
    const m = new Map([["bc_completa", JSON.stringify({ visti: { "libro:x": 1 }, proposte: [] })]]);
    const st = { getItem: (k) => m.get(k) ?? null };
    t.eq("i gruppi visti prima dei sottogeneri si riguardano", Object.keys(leggiMemoria(st).visti).length, 0);
    m.set("bc_completa", JSON.stringify({ versione: 2, visti: { "libro:x": 1 }, proposte: [] }));
    t.eq("quelli visti dopo no", Object.keys(leggiMemoria(st).visti).length, 1);
  }

  // ---- applicare: solo dove è ancora vuoto ---------------------------------------------
  {
    const a = L("Uno", {});
    const b = L("Due", { saga: "Scelta mia" });
    const c = L("Tre", {});
    const proposte = [
      { chiave: "x", righe: [{ id: a.id, dopo: { author: "Autore", genre: "Fantasy", saga: "Serie", sagaOrder: 2 } }, { id: b.id, dopo: { author: "Autore", saga: "Serie", sagaOrder: 1 } }] },
      { chiave: "y", righe: [{ id: c.id, dopo: { author: "Altro" } }] },
    ];
    // il lettore, mentre il giro girava, ha scritto a mano il genere di Uno
    const ora = [{ ...a, genre: "Horror" }, b, c];
    const { libri, cambiati } = applica(ora, proposte, new Set(["x"]));
    t.eq("un campo scritto nel frattempo resta", libri[0].genre, "Horror");
    t.eq("quello vuoto si riempie", libri[0].author, "Autore");
    t.eq("saga e numero insieme", `${libri[0].saga} ${libri[0].sagaOrder}`, "Serie 2");
    t.eq("una saga scritta non si copre", libri[1].saga, "Scelta mia");
    t.eq("una proposta non spuntata non si applica", libri[2].author, "");
    t.eq("si timbrano solo i cambiati", cambiati.join(), [a.id, b.id].join());
    t.eq("e una saga tolta a mano resta tolta", applica([{ ...c, sagaTolta: true }], [{ chiave: "z", righe: [{ id: c.id, dopo: { saga: "Serie" } }] }], new Set(["z"])).libri[0].saga, undefined);
    t.eq("le proposte che non toccano più niente spariscono", proposteVive(proposte, libri).map((p) => p.chiave).join(), "y");
  }

  // ---- il giro ------------------------------------------------------------------------
  {
    const libri = [L("Dune", { author: "Frank Herbert" }), L("Il nome della rosa", { author: "Umberto Eco" }), L("Rotto", {})];
    const risposte = { Dune: DUNE, "Il nome della rosa": [], "Il nome della rosa Umberto Eco": [] };
    const chieste = [];
    const chiedi = async (_q, { q }) => {
      chieste.push(q);
      if (q === "Rotto") throw new Error("rete");
      return { search: { results: { hits: (risposte[q] || []).map((d) => ({ document: d })) } } };
    };
    const m = { visti: {}, proposte: [] };
    let salvato = 0;
    const esito = await completaSchede(libri, { chiedi, memoria: m, salva: () => (salvato += 1) });
    t.eq("trovati e non trovati si contano", `${esito.trovati} ${esito.nonTrovati} ${esito.guasti}`, "1 1 1");
    t.eq("un non trovato si riprova col nome", chieste.includes("Il nome della rosa Umberto Eco"), true);
    t.eq("una proposta per chi ha qualcosa da ricevere", m.proposte.length, 1);
    t.eq("un guasto di rete non è visto: si riprova", Object.keys(m.visti).length, 2);
    const saga = { visti: {}, proposte: [] };
    const vol = L("Berserk v01", { saga: "Berserk", genre: "Fantasy", author: "Kentaro Miura" });
    await completaSchede([vol], { chiedi, memoria: saga });
    t.c("i volumi di una saga cercata si ricordano anche da soli", !!saga.visti[`libro:${vol.id}`], Object.keys(saga.visti).join());
    t.eq("la memoria si salva a ogni gruppo", salvato, 2);
    const di = await completaSchede(libri, { chiedi, memoria: m });
    t.eq("al giro dopo solo quello rimasto", di.totale, 1);
    const { fraseGiro } = await import("../src/lib/completaSchede.js");
    const finito = await completaSchede(libri, { chiedi: async () => ({ search: { results: { hits: [] } } }), memoria: m });
    await completaSchede(libri, { chiedi: async () => ({ search: { results: { hits: [] } } }), memoria: m });
    const nulla = await completaSchede(libri, { chiedi, memoria: m });
    t.c("niente di nuovo non è «tutto a posto»: le incomplete si contano e si dice", nulla.totale === 0 && /già cercate/.test(fraseGiro(nulla)), `${finito.totale} ${fraseGiro(nulla)}`);
    t.eq("e una biblioteca davvero a posto si dice a posto", fraseGiro(await completaSchede([L("A", { author: "X", genre: "Y · W", saga: "Z" })], { chiedi, memoria: { visti: {}, proposte: [] } })), "Le schede hanno già autore, genere e saga");

    let vivo = true;
    const fermo = await completaSchede([L("A"), L("B")], { chiedi: async () => ((vivo = false), { search: { results: { hits: [] } } }), memoria: { visti: {}, proposte: [] }, vivo: () => vivo });
    t.eq("si ferma quando gli si dice", fermo.fermato && fermo.fatti, 1);

    let preso = null;
    try {
      await completaSchede([L("A")], { chiedi: async () => { throw new ChiaveRifiutata("no"); }, memoria: { visti: {}, proposte: [] } });
    } catch (e) {
      preso = e;
    }
    t.c("una chiave rifiutata ferma il giro e si dice", preso instanceof ChiaveRifiutata);
  }
}
