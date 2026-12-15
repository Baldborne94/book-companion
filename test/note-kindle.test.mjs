// LE EVIDENZIAZIONI E LE PAROLE DEL KINDLE NELL'APP (`src/lib/noteKindle.js`):
// quel che il plugin di KOReader manda al NAS diventa evidenziazioni del libro
// e parole del Quaderno, deciso sullo stato. Le righe sono la forma che il
// plugin manda davvero (provata con KOReader vero: `kosync-evidenziazioni`).
import {
  coloreDalKindle,
  oraDelKindle,
  idDellaNota,
  evidenziazioniDelKindle,
  daTradurre,
  fondiDalKindle,
  libroDelTitolo,
  paroleDalKindle,
  paroleDaCompletare,
  completaParola,
  completaParoleDelKindle,
  giroNoteKindle,
  fraseNoteKindle,
  ultimoDelleNote,
  CHIAVE_VISTE,
  CHIAVE_PAROLE,
  CHIAVE_ULTIMO,
  TESTO_MAX,
} from "../src/lib/noteKindle.js";

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

const EP = (dt, xp0, xp1, extra = {}) => ({ datetime: dt, text: "un pezzo", color: "yellow", drawer: "lighten", chapter: "Uno", xp0, xp1, ...extra });
const A = EP("2026-12-06 18:00:00", "/body/DocFragment[2]/body/p[1]/text().0", "/body/DocFragment[2]/body/p[1]/text().8");
const B = EP("2026-12-06 18:05:00", "/body/DocFragment[3]/body/p[2]/text().4", "/body/DocFragment[3]/body/p[3]/text().2", { color: "green", note: "  da ricordare " });
const PDF1 = { datetime: "2026-12-06 19:00:00", text: "riga", color: "red", drawer: "lighten", pages: [{ page: 2, rects: [{ x: 0.25, y: 0.08, w: 0.14, h: 0.02 }] }] };
const PDF2 = {
  datetime: "2026-12-06 19:01:00",
  text: "a cavallo",
  color: "blue",
  drawer: "underscore",
  pages: [
    { page: 3, rects: [{ x: 0.1, y: 0.9, w: 0.5, h: 0.02 }] },
    { page: 4, rects: [{ x: 0.1, y: 0.05, w: 0.3, h: 0.02 }, { x: "no", y: 0, w: 1, h: 1 }] },
    { page: 0, rects: [{ x: 0, y: 0, w: 1, h: 1 }] },
  ],
};

export default async (t) => {
  // --- colori e ore ---
  t.eq("giallo del Kindle e' l'oro dell'app", coloreDalKindle("yellow"), "#d9a94e");
  t.eq("rosso", coloreDalKindle("Red"), "#c26565");
  t.eq("verde", coloreDalKindle("olive"), "#5fae7e");
  t.eq("blu e viola sono l'arcano", coloreDalKindle("blue"), "#9b7fd4");
  t.eq("un colore che l'app non ha e' l'oro", coloreDalKindle("chartreuse"), "#d9a94e");
  t.eq("senza colore, l'oro", coloreDalKindle(undefined), "#d9a94e");
  t.eq("l'ora del Kindle e' l'ora di qui", oraDelKindle("2026-12-06 18:21:05"), new Date(2026, 11, 6, 18, 21, 5).getTime());
  t.eq("un'ora storta e' zero", oraDelKindle("ieri"), 0);

  // --- l'id: uguale su due dispositivi, diverso per documento, ora e inizio ---
  t.eq("lo stesso id da due giri", idDellaNota("d1", A), idDellaNota("d1", { ...A }));
  t.c("comincia col prefisso del Kindle", idDellaNota("d1", A).startsWith("ko:"));
  t.c("un altro documento, un altro id", idDellaNota("d1", A) !== idDellaNota("d2", A));
  t.c("un'altra ora, un altro id", idDellaNota("d1", A) !== idDellaNota("d1", { ...A, datetime: "2026-12-06 18:00:01" }));
  t.c("un altro inizio, un altro id", idDellaNota("d1", A) !== idDellaNota("d1", { ...A, xp0: B.xp0 }));
  t.eq("spostarne la fine non la fa nascere", idDellaNota("d1", A), idDellaNota("d1", { ...A, xp1: B.xp1 }));
  t.c("una pagina in piu' nell'id del PDF a cavallo", idDellaNota("d1", PDF2, 4).endsWith(":4"));

  // --- le evidenziazioni di un ePub ---
  const ev = evidenziazioniDelKindle([A, B, { ...A, xp1: null }, null, "x", { datetime: "x" }], "d1");
  t.eq("un'evidenziazione per nota con i due capi", ev.length, 2);
  t.eq("ancora senza CFI", ev[0].cfi, null);
  t.eq("coi capi del Kindle", ev[0].kindle.xp0 + "|" + ev[0].kindle.xp1, A.xp0 + "|" + A.xp1);
  t.eq("e il documento", ev[0].kindle.doc, "d1");
  t.eq("nata quando e' nata sul Kindle", ev[0].createdAt, oraDelKindle(A.datetime));
  t.eq("col colore dell'app", ev[1].color, "#5fae7e");
  t.eq("con la nota, ripulita", ev[1].note, "da ricordare");
  t.c("senza nota, niente nota", !("note" in ev[0]));
  t.eq("un testo lunghissimo si accorcia", evidenziazioniDelKindle([{ ...A, text: "x".repeat(TESTO_MAX + 50) }], "d1")[0].text.length, TESTO_MAX);
  t.c("e aspetta di essere tradotta", daTradurre(ev[0]));
  t.c("una gia' tradotta no", !daTradurre({ ...ev[0], cfi: "epubcfi(/6/4!/4/2/1:0,/1:0,/1:8)" }));
  t.c("una tolta no", !daTradurre({ ...ev[0], deleted: true }));
  t.c("una dell'app no", !daTradurre({ id: "h1", cfi: null, text: "x" }));
  t.eq("in un PDF una nota senza pagine non c'e'", evidenziazioniDelKindle([A], "d1", { pdf: true }).length, 0);

  // --- e di un PDF ---
  const pv = evidenziazioniDelKindle([PDF1, PDF2], "p1", { pdf: true });
  t.eq("una per pagina toccata, le pagine storte fuori", pv.map((h) => h.cfi).join(","), "2,3,4");
  t.eq("coi riquadri come li tiene l'app", JSON.stringify(pv[0].rects), JSON.stringify(PDF1.pages[0].rects));
  t.eq("un riquadro storto non passa", pv[2].rects.length, 1);
  t.eq("su una pagina sola l'id e' quello della nota", pv[0].id, idDellaNota("p1", PDF1));
  t.c("a cavallo, un id per pagina", pv[1].id !== pv[2].id && pv[1].id.endsWith(":3") && pv[2].id.endsWith(":4"));
  t.c("un PDF non si traduce", !pv.some(daTradurre));

  // --- lo stato del Kindle su un libro ---
  const prima = fondiDalKindle([], [A, B], "d1");
  t.eq("tutte nuove", `${prima.nuove}/${prima.cambiate}/${prima.tolte}`, "2/0/0");
  const tradotte = prima.lista.map((h, i) => ({ ...h, cfi: `epubcfi(/6/${i})` }));
  const mia = { id: "h-mia", cfi: "epubcfi(/6/9)", text: "dell'app", color: "#c26565", createdAt: 1 };
  const altroDoc = { ...evidenziazioniDelKindle([A], "d-vecchio")[0], cfi: "epubcfi(/6/1)" };
  const ferme = fondiDalKindle([...tradotte, mia, altroDoc], [A, B], "d1");
  t.eq("niente di cambiato, niente da fare", `${ferme.nuove}/${ferme.cambiate}/${ferme.tolte}`, "0/0/0");
  t.eq("e i CFI tradotti restano", ferme.lista.find((h) => h.id === tradotte[0].id).cfi, "epubcfi(/6/0)");

  const ritoccata = { ...A, updated: "2026-12-06 20:00:00", color: "red" };
  const r1 = fondiDalKindle([...tradotte, mia], [ritoccata, B], "d1");
  const h1 = r1.lista.find((h) => h.id === tradotte[0].id);
  const arretrate = fondiDalKindle(r1.lista, [A, B], "d1");
  t.eq("il vecchio stato arrivato offline non annulla il ritocco", arretrate.cambiate, 0);
  t.eq("resta il colore più recente", arretrate.lista.find((h) => h.id === h1.id).color, h1.color);
  t.eq("cambiata sul Kindle: si aggiorna", r1.cambiate, 1);
  t.eq("col colore nuovo", h1.color, "#c26565");
  t.eq("e coi capi uguali il CFI resta", h1.cfi, "epubcfi(/6/0)");
  const spostata = { ...A, xp1: "/body/DocFragment[2]/body/p[2]/text().3", updated: "2026-12-06 20:00:00" };
  const r2 = fondiDalKindle([...tradotte, mia], [spostata, B], "d1");
  const h2 = r2.lista.find((h) => h.id === tradotte[0].id);
  t.eq("allungata sul Kindle (stessa ora): si aggiorna", fondiDalKindle(tradotte, [{ ...A, xp1: spostata.xp1 }, B], "d1").cambiate, 1);
  t.eq("e il CFI si rifa'", h2.cfi, null);
  t.c("e si ritraduce", daTradurre(h2));

  const r3 = fondiDalKindle([...tradotte, mia, altroDoc], [B], "d1");
  t.eq("tolta sul Kindle: se ne va", r3.tolte, 1);
  t.c("proprio quella", !r3.lista.some((h) => h.id === tradotte[0].id));
  t.c("quelle fatte nell'app restano", r3.lista.some((h) => h.id === "h-mia"));
  t.c("quelle di un altro documento del libro restano", r3.lista.some((h) => h.id === altroDoc.id));
  t.c("lo stesso ordine di prima", r3.lista[0].id === tradotte[1].id && r3.lista[1].id === "h-mia");

  const lapide = { id: tradotte[0].id, deleted: true, updatedAt: 5 };
  const r4 = fondiDalKindle([lapide, tradotte[1]], [A, B], "d1");
  t.eq("tolta nell'app: resta tolta", `${r4.nuove}/${r4.cambiate}`, "0/0");
  t.c("e la lapide non torna viva", !r4.lista.some((h) => h.id === lapide.id));
  t.eq("una nota cambiata sul Kindle vince", fondiDalKindle([{ ...tradotte[0], note: "mia" }, tradotte[1]], [{ ...A, note: "sua", updated: "2026-12-07 08:00:00" }, B], "d1").lista[0].note, "sua");
  t.eq("una nota scritta nell'app su un'evidenziazione del Kindle resta", fondiDalKindle([{ ...tradotte[0], note: "mia" }, tradotte[1]], [A, B], "d1").lista[0].note, "mia");

  const p1 = fondiDalKindle([], [PDF1], "p1", { pdf: true });
  const pr = fondiDalKindle(p1.lista, [{ ...PDF1, updated: "2026-12-06 21:00:00", pages: [{ page: 5, rects: PDF1.pages[0].rects }] }], "p1", { pdf: true });
  t.eq("nel PDF una cambiata prende la pagina nuova", pr.lista[0].cfi, "5");

  // --- di che libro e' una parola ---
  const libri = [
    { id: "b1", title: "Il Nome della Rosa" },
    { id: "b2", title: "Mort" },
    { id: "b3", title: "Mort" },
    { id: "b4", title: "La Città e le Stelle" },
  ];
  t.eq("dal documento visto dal plugin", libroDelTitolo("Qualsiasi", { titoli: { Qualsiasi: "dX" }, libroDelDocumento: (d) => (d === "dX" ? libri[1] : null), libri })?.id, "b2");
  t.eq("se no dal titolo, senza maiuscole ne' accenti", libroDelTitolo("il nome della rosa", { libri })?.id, "b1");
  t.eq("anche con gli accenti scritti diversi", libroDelTitolo("La Citta e le stelle", { libri })?.id, "b4");
  t.eq("due schede con quel titolo: nessuna", libroDelTitolo("Mort", { libri }), null);
  t.eq("senza titolo nessuna", libroDelTitolo("", { libri }), null);

  // --- le parole ---
  const R = (word, time, extra = {}) => ({ word, title: "Il Nome della Rosa", time, prev: "Il monaco guardo' la", next: "e tacque a lungo.", ...extra });
  const libroDi = (titolo) => libroDelTitolo(titolo, { libri });
  const q1 = paroleDalKindle([], [R("Biblioteca", 200), R("labirinto", 100), R("  ", 50), { word: "x" }, null], { libroDi, adesso: 9000 });
  t.eq("due parole nuove", q1.nuove, 2);
  const bib = q1.quaderno.find((v) => v.id === "biblioteca");
  t.c("nel quaderno, con la chiave dell'app", !!bib);
  t.eq("col libro", bib.incontri[0].libroId, "b1");
  t.eq("con la frase attorno", bib.incontri[0].frase, "Il monaco guardo' la Biblioteca e tacque a lungo.");
  t.eq("quando e' stata cercata", bib.incontri[0].quando, 200000);
  t.eq("ricorda la ricerca del Kindle", bib.kindle, 200);
  t.eq("e l'ora in cui e' entrata", bib.updatedAt, 9000);
  t.eq("la forma evidenziata, se c'e'", paroleDalKindle([], [R("rosa", 10, { highlight: "Rose" })], { libroDi }).quaderno[0].incontri[0].forma, "Rose");
  const senzaLibro = paroleDalKindle([], [R("abbazia", 10, { title: "Un libro che non ho" })], { libroDi }).quaderno[0];
  t.eq("senza scheda resta il titolo del Kindle", senzaLibro.incontri[0].titolo, "Un libro che non ho");
  t.eq("e nessun libro", senzaLibro.incontri[0].libroId, null);

  const q2 = paroleDalKindle(q1.quaderno, [R("Biblioteca", 200), R("labirinto", 100)], { libroDi });
  t.eq("lo stesso elenco di nuovo: niente", q2.nuove, 0);
  const q3 = paroleDalKindle(q1.quaderno, [R("Biblioteca", 200), R("Biblioteca", 300, { prev: "Entro' nella", next: "di notte." }), R("labirinto", 100)], { libroDi });
  t.eq("una ricerca nuova della stessa parola si conta", q3.nuove, 1);
  const bib3 = q3.quaderno.find((v) => v.id === "biblioteca");
  t.eq("una volta in piu'", bib3.volte, 2);
  t.eq("con l'ora nuova", bib3.kindle, 300);
  const disordine = paroleDalKindle([], [R("cella", 300), R("cella", 200)], { libroDi }).quaderno[0];
  t.eq("le ricerche arrivate in disordine si contano tutte", disordine.volte, 2);
  t.eq("e si ricorda la piu' nuova", disordine.kindle, 300);
  const tante = Array.from({ length: 30 }, (_, i) => R("monaco", 1000 + i));
  const q4 = paroleDalKindle([], tante, { libroDi });
  t.eq("trenta ricerche, trenta volte", q4.quaderno[0].volte, 30);
  t.eq("e al giro dopo nessuna in piu'", paroleDalKindle(q4.quaderno, tante, { libroDi }).nuove, 0);

  const tolta = q1.quaderno.map((v) => (v.id === "biblioteca" ? { id: v.id, deleted: true, updatedAt: 250000 } : v));
  t.eq("tolta dopo la ricerca: resta tolta", paroleDalKindle(tolta, [R("Biblioteca", 200)], { libroDi }).nuove, 0);
  const torna = paroleDalKindle(tolta, [R("Biblioteca", 200), R("Biblioteca", 400)], { libroDi });
  t.eq("cercata di nuovo dopo averla tolta: torna", torna.nuove, 1);
  t.c("viva", !torna.quaderno.find((v) => v.id === "biblioteca").deleted);
  t.eq("e conta da capo", torna.quaderno.find((v) => v.id === "biblioteca").volte, 1);

  // --- il dizionario per le parole arrivate ---
  const manuale = { id: "abate", parola: "abate", resa: "", definizione: "", updatedAt: 99999 };
  const daFare = paroleDaCompletare([...q3.quaderno, manuale, { id: "x", deleted: true, kindle: 5 }]);
  t.eq("le parole del Kindle senza definizione, la piu' recente prima", daFare.map((v) => v.id).join(","), "biblioteca,labirinto");
  const fatta = completaParola(q3.quaderno, "labirinto", { resa: "maze", definizione: "un intrico", pos: "noun" }, 7);
  const lab = fatta.find((v) => v.id === "labirinto");
  t.eq("prende la resa", lab.resa, "maze");
  t.c("e si segna chiesta", lab.cercata && lab.updatedAt === 7);
  const muta = completaParola(q3.quaderno, "labirinto", null);
  t.c("un dizionario che non la conosce: chiesta, senza resa", muta.find((v) => v.id === "labirinto").cercata && !muta.find((v) => v.id === "labirinto").resa);
  t.c("e non si chiede di nuovo", !paroleDaCompletare(muta).some((v) => v.id === "labirinto"));
  t.eq("una resa scritta non si copre", completaParola([{ id: "a", parola: "a", kindle: 1, resa: "mia" }], "a", { resa: "altra" })[0].resa, "mia");

  let quad = q3.quaderno;
  const chieste = [];
  const fatte = await completaParoleDelKindle({
    cerca: async (p) => {
      chieste.push(p);
      if (p === "Biblioteca") throw new Error("rete giu'");
      return { resa: "maze" };
    },
    leggiQuaderno: () => quad,
    scriviQuaderno: (q) => (quad = q),
  });
  t.eq("chiede le parole al dizionario", chieste.join(","), "Biblioteca,labirinto");
  t.eq("una che non ha avuto risposta (rete) non conta", fatte, 1);
  t.c("e resta da chiedere", paroleDaCompletare(quad).some((v) => v.id === "biblioteca"));
  t.eq("ferma quando non c'e' piu' nessuno a guardare", await completaParoleDelKindle({ cerca: async () => ({}), leggiQuaderno: () => quad, scriviQuaderno: () => {}, vivo: () => false }), 0);

  // --- il giro, con la rete e la memoria finte ---
  const st = memoria();
  const libriMap = new Map([
    ["L1", { id: "L1", title: "Il Nome della Rosa", fileType: "epub" }],
    ["L2", { id: "L2", title: "Scansione", fileType: "pdf" }],
    ["L3", { id: "L3", title: "Un fumetto", fileType: "cbz" }],
  ]);
  const docDi = { d1: "L1", p1: "L2", c1: "L3" };
  let righe = [
    { documento: "d1", ora: 10, note: [A, B] },
    { documento: "p1", ora: 10, note: [PDF1] },
    { documento: "c1", ora: 10, note: [A] },
    { documento: "ignoto", ora: 10, note: [A] },
  ];
  const evid = new Map();
  let lette = [];
  let paroleOra = 1;
  let paroleLette = 0;
  let quaderno = [];
  const giro = (adesso = 1_000_000_000) =>
    giroNoteKindle({
      leggiOre: async () => righe.map(({ documento, ora }) => ({ documento, ora })),
      leggiNote: async (docs) => {
        lette.push(...docs);
        return righe.filter((r) => docs.includes(r.documento));
      },
      oraParole: async () => paroleOra,
      leggiParole: async () => {
        paroleLette += 1;
        return { parole: [R("rosa", 5, { title: "Rosa (KOReader)" })], titoli: { "Rosa (KOReader)": "d1" } };
      },
      documentiPer: async ({ documenti }) => documenti.filter((d) => docDi[d]).map((d) => ({ documento: d, libro: docDi[d] })),
      libri: libriMap,
      intere: (id) => evid.get(id) || [],
      cambia: (id, lista) => evid.set(id, lista),
      leggiQuaderno: () => quaderno,
      scriviQuaderno: (q) => (quaderno = q),
      st,
      adesso,
    });
  const e1 = await giro();
  t.eq("prima volta: le evidenziazioni dei libri che l'app conosce", `${e1.nuove}/${e1.libri}`, "3/2");
  t.eq("nell'ePub", evid.get("L1")?.length, 2);
  t.eq("nel PDF", evid.get("L2")?.[0]?.cfi, "2");
  t.c("un fumetto no", !evid.has("L3"));
  t.eq("la parola nel quaderno, col libro dal documento", quaderno[0]?.incontri?.[0]?.libroId, "L1");
  t.eq("e si dice l'ultimo arrivo", JSON.stringify(ultimoDelleNote(st)), JSON.stringify({ ...e1, ora: 1_000_000 }));
  t.eq("un documento che l'app non sa di chi e' resta da prendere", JSON.parse(st.getItem(CHIAVE_VISTE)).ignoto, undefined);
  t.eq("uno di un libro che non si evidenzia si e' visto", JSON.parse(st.getItem(CHIAVE_VISTE)).c1, 10);

  lette = [];
  const e2 = await giro();
  t.eq("al giro dopo, niente di cambiato: non si rilegge niente (e chi non ha un libro nemmeno)", lette.join(","), "");
  t.eq("niente di nuovo", `${e2.nuove}/${e2.parole}`, "0/0");
  t.eq("le parole ferme non si rileggono", paroleLette, 1);

  righe = righe.map((r) => (r.documento === "d1" ? { ...r, ora: 11, note: [B] } : r));
  lette = [];
  const prima3 = st.getItem(CHIAVE_ULTIMO);
  const e3 = await giro(2_000_000_000);
  t.eq("una riga cambiata si rilegge", lette.join(","), "d1");
  t.eq("tolta sul Kindle", e3.tolte, 1);
  t.eq("e tolta dal libro", evid.get("L1").length, 1);
  t.eq("solo tolte non sono un arrivo da dire", st.getItem(CHIAVE_ULTIMO), prima3);
  docDi.ignoto = "L1";
  lette = [];
  const e3b = await giro();
  t.eq("un documento che ora ha un libro si prende", lette.join(","), "ignoto");
  t.eq("e porta la sua evidenziazione nello stesso libro", `${e3b.nuove}/${evid.get("L1").length}`, "1/2");

  paroleOra = 2;
  const e4 = await giro();
  t.eq("le parole cambiate si rileggono", paroleLette, 2);
  t.eq("ma la stessa ricerca non entra due volte", e4.parole, 0);
  t.eq("e si ricorda l'ora", st.getItem(CHIAVE_PAROLE), "2");

  const st2 = memoria();
  await giroNoteKindle({
    leggiOre: async () => [],
    leggiNote: async () => [],
    oraParole: async () => null,
    leggiParole: async () => ({}),
    documentiPer: async () => [],
    intere: () => [],
    cambia: () => {},
    leggiQuaderno: () => [],
    scriviQuaderno: () => {},
    st: st2,
  });
  t.eq("senza parole lassu' niente da segnare", st2.getItem(CHIAVE_PAROLE), null);
  t.eq("e niente arrivo", ultimoDelleNote(st2), null);

  // --- la frase delle Impostazioni ---
  const ora = Date.UTC(2026, 11, 6, 12) / 1000;
  t.c("dice evidenziazioni, libri e parole", /^Ultimo arrivo dal Kindle, .+: 3 evidenziazioni in 2 libri, 4 parole nel Quaderno\.$/.test(fraseNoteKindle({ nuove: 2, cambiate: 1, libri: 2, parole: 4, ora }, ora * 1000)), fraseNoteKindle({ nuove: 2, cambiate: 1, libri: 2, parole: 4, ora }, ora * 1000));
  t.c("al singolare", /: un'evidenziazione, una parola nel Quaderno\.$/.test(fraseNoteKindle({ nuove: 1, libri: 1, parole: 1, ora }, ora * 1000)));
  t.eq("gli zeri non si dicono", fraseNoteKindle({ nuove: 0, parole: 0, ora }), "");
  t.eq("mai arrivato niente, niente frase", fraseNoteKindle(null), "");
};
