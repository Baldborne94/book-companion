// IL NAS E L'APP IN PARI (`lib/allineaNas.js`), chiesto dal lettore: «se
// aggiungo o tolgo volumi o altro ci sia aggiornamento tra nas e app e
// viceversa». Qui il verso NAS → app: il NAS di adesso contro quello
// dell'ultimo sguardo, coi file e i controlli veri del disco.
import { allineaDalNas, conICambi, senzaINuovi, fraseAllineamento, numeroDelFile, conNumero, nomeDalTitolo, nomeLibero, nelCestino } from "../src/lib/allineaNas.js";
import { controllaDisco } from "../src/lib/disco.js";
import { blobDalNas, cartellaNas, muoviSulNas, muoviSenzaCoprire, caricaSulNas } from "../src/lib/nas.js";
import { elencaDisco } from "../src/lib/disco.js";

const CASA = ["book-companion"];
const f = (percorso, byte, quando = 0) => {
  const pezzi = percorso.split("/");
  return { cartelle: pezzi.slice(0, -1), nome: pezzi.at(-1), byte, ...(quando ? { quando } : {}) };
};
const tipoDi = (b) => (b.tipo === "manga" ? "manga" : b.tipo === "fumetti" || /cb[zr]/.test(b.fileType) ? "fumetti" : "libri");
const pezzi = (percorso) => [...CASA, ...percorso.split("/")];
const giro = (libri, file, memoria, altro = {}) => allineaDalNas({ libri, esito: controllaDisco(libri, file, { tipoDi }), file, casa: CASA, memoria, tipoDi, ...altro });
const campiDi = (r, id) => JSON.stringify(r.cambi.find((c) => c.id === id)?.campi || null);

export default async (t) => {
  const k12 = { id: "k12", title: "Kingdom v12", saga: "Kingdom", sagaOrder: 12, fileType: "cbz", tipo: "manga" };
  const dune = { id: "du", title: "Dune", author: "Frank Herbert", saga: "Dune", sagaOrder: 1, fileType: "epub" };
  const pir = { id: "pi", title: "Piranesi", author: "Susanna Clarke", fileType: "epub" };
  const libri = [k12, dune, pir];
  const prima = {
    quando: 1000,
    libri: { k12: { pezzi: pezzi("Manga/Kingdom/Kingdom v12.cbz"), byte: 900 }, du: { pezzi: pezzi("Libri/Dune/Dune.epub"), byte: 500 }, pi: { pezzi: pezzi("Libri/Piranesi.epub"), byte: 300 } },
    file: ["Manga/Kingdom/Kingdom v12.cbz", "Libri/Dune/Dune.epub", "Libri/Piranesi.epub"].map((p) => pezzi(p).join("/")),
  };
  const fermo = [f("Manga/Kingdom/Kingdom v12.cbz", 900), f("Libri/Dune/Dune.epub", 500), f("Libri/Piranesi.epub", 300)];

  {
    const r = giro(libri, fermo, prima);
    t.eq("il NAS come l'ultima volta: niente da fare", `${r.cambi.length} ${r.nuovi.length} ${r.spariti.length}`, "0 0 0");
    t.eq("e la memoria ricorda ogni file col percorso intero", r.memoria.file.join(" | "), prima.file.join(" | "));
    t.eq("e ogni scheda col suo file", r.memoria.libri.k12.pezzi.join("/"), "book-companion/Manga/Kingdom/Kingdom v12.cbz");
  }

  // ---- spostato sul NAS: la scheda segue la cartella --------------------
  {
    const r = giro(libri, [f("Manga/Kingdom/Parte 2/Kingdom v12.cbz", 900), fermo[1], fermo[2]], prima);
    t.eq("spostato in una sottocartella: la serie è la cartella", campiDi(r, "k12"), JSON.stringify({ series: "Parte 2" }));
    t.eq("e la scheda la prende", conICambi(libri, r.cambi).find((b) => b.id === "k12").series, "Parte 2");
  }
  {
    const r = giro(libri, [f("Fumetti/Kingdom/Kingdom v12.cbz", 900), fermo[1], fermo[2]], prima);
    t.eq("spostato da Manga a Fumetti: cambia il tipo", campiDi(r, "k12"), JSON.stringify({ tipo: "fumetti" }));
  }
  {
    const altri = [...libri, { id: "fl", title: "The Blade Itself", saga: "The First Law", fileType: "epub" }];
    const r = giro(altri, [fermo[0], f("Libri/the first law/Dune.epub", 500), fermo[2], f("Libri/The First Law/The Blade Itself.epub", 700)], { ...prima, libri: { ...prima.libri, fl: { pezzi: pezzi("Libri/The First Law/The Blade Itself.epub"), byte: 700 } } });
    t.eq("in un'altra saga: la saga, con la grafia della biblioteca", campiDi(r, "du"), JSON.stringify({ saga: "The First Law" }));
  }
  {
    const r = giro(libri, [fermo[0], f("Libri/Dune.epub", 500), fermo[2]], prima);
    t.eq("fuori da ogni saga, nella cartella del tipo: un volume a sé, tolto come a mano", campiDi(r, "du"), JSON.stringify({ saga: "", series: "", parte: "", sagaTolta: true }));
  }

  {
    const r = giro([{ ...k12, series: "Kingdom", tipo: "fumetti" }, dune, pir], [f("Manga/Kingdom/Kingdom v12.cbz", 900), fermo[1], fermo[2]], { ...prima, libri: { ...prima.libri, k12: { pezzi: pezzi("Fumetti/Kingdom/Kingdom v12.cbz"), byte: 900 } } });
    t.eq("la serie che si chiama come la saga non ha cartella: resta", campiDi(r, "k12"), JSON.stringify({ tipo: "manga" }));
  }
  {
    const sciolto = { ...dune, saga: "", sagaTolta: true };
    const r = giro([k12, sciolto, pir], [fermo[0], f("Libri/Dune/Dune.epub", 500), fermo[2]], { ...prima, libri: { ...prima.libri, du: { pezzi: pezzi("Libri/Dune.epub"), byte: 500 } } });
    t.eq("messo nella cartella di una saga una scheda tolta a mano: torna nella saga", campiDi(r, "du"), JSON.stringify({ saga: "Dune", sagaTolta: false }));
  }
  {
    const r = giro(libri, [fermo[0], f("Dune.epub", 500), fermo[2]], prima);
    t.eq("fuori da Libri, Fumetti e Manga la cartella non dice niente", campiDi(r, "du"), "null");
  }

  // ---- rinominato: il numero del nome nuovo ----------------------------
  {
    const r = giro(libri, [f("Manga/Kingdom/Kingdom v13.cbz", 900), fermo[1], fermo[2]], prima);
    t.eq("rinominato col numero nuovo: la scheda prende il numero", campiDi(r, "k12"), JSON.stringify({ sagaOrder: 13 }));
    t.eq("ed è lo stesso volume, non uno nuovo né uno sparito", `${r.nuovi.length} ${r.spariti.length}`, "0 0");
  }
  {
    const r = giro(libri, [fermo[0], fermo[1], f("Libri/La casa dei mille corridoi.epub", 300)], prima);
    t.eq("rinominato del tutto: si ritrova dal peso", r.memoria.libri.pi?.pezzi.at(-1), "La casa dei mille corridoi.epub");
    t.eq("e non entra come nuovo né resta sparito", `${r.nuovi.length} ${r.spariti.length}`, "0 0");
    t.eq("un nome senza numero non tocca il numero", campiDi(r, "pi"), "null");
  }
  {
    const due = [fermo[0], fermo[1], f("Libri/Uno.epub", 300), f("Libri/Due.epub", 300)];
    const r = giro(libri, due, prima);
    t.c("due file con lo stesso peso: nessuno si prende per lui", !r.memoria.libri.pi && r.spariti.some((s) => s.id === "pi"), JSON.stringify(r.memoria.libri.pi));
  }

  // ---- chi ha cambiato per ultimo -----------------------------------------
  {
    const spostato = [f("Manga/Kingdom/Parte 2/Kingdom v12.cbz", 900, 5000), fermo[1], fermo[2]];
    const dopo = giro(libri, spostato, prima, { schedaAt: (id) => (id === "k12" ? 6000 : 0) });
    t.eq("scheda cambiata dopo lo spostamento sul NAS: vince la scheda", campiDi(dopo, "k12"), "null");
    const prima_ = giro(libri, spostato, prima, { schedaAt: (id) => (id === "k12" ? 4000 : 0) });
    t.eq("scheda cambiata prima: vince il NAS", campiDi(prima_, "k12"), JSON.stringify({ series: "Parte 2" }));
    const vecchia = giro(libri, [f("Manga/Kingdom/Parte 2/Kingdom v12.cbz", 900), fermo[1], fermo[2]], prima, { schedaAt: () => 500 });
    t.eq("scheda non toccata dall'ultimo sguardo: vince il NAS, anche senza la data della cartella", campiDi(vecchia, "k12"), JSON.stringify({ series: "Parte 2" }));
  }
  {
    const r = giro([{ ...k12, series: "Parte 3" }, dune, pir], fermo, prima, { schedaAt: () => 9999 });
    t.eq("NAS fermo e scheda diversa: è un cambio dell'app, il NAS non la tocca", campiDi(r, "k12"), "null");
  }

  // ---- i nuovi -----------------------------------------------------------
  {
    const r = giro(libri, [...fermo, f("Manga/Kingdom/Kingdom v14.cbz", 950), f("Manga/_vecchi/Altro.cbz", 123)], prima);
    t.eq("un file che l'ultima volta non c'era è nuovo", r.nuovi.map((x) => x.nome).join(), "Kingdom v14.cbz");
    const ancora = giro(libri, [...fermo, f("Manga/Kingdom/Kingdom v14.cbz", 950)], { ...prima, ...r.memoria });
    t.eq("e al giro dopo non lo è più", ancora.nuovi.length, 0);
    const rimasto = giro(libri, [...fermo, f("Manga/Kingdom/Kingdom v14.cbz", 950)], { ...prima, ...senzaINuovi(r.memoria, r.nuovi, CASA) });
    t.eq("se non è entrato, resta nuovo", rimasto.nuovi.length, 1);
    const primaVolta = giro(libri, [...fermo, f("Manga/Kingdom/Kingdom v14.cbz", 950)], { quando: 1, libri: prima.libri });
    t.eq("la prima volta niente è nuovo", primaVolta.nuovi.length, 0);
  }

  // ---- il file dato per sbaglio a un'altra scheda ---------------------------
  // (il «Legacies of Betrayal» di Erikson preso dall'antologia dell'Eresia:
  // il giro di prima l'aveva dato a lei, ora non lo riconosce piu')
  {
    const eresia = { id: "lob", title: "Legacies of Betrayal", author: "Various", saga: "Warhammer 40K", fileType: "epub" };
    const gardens = { id: "gm", title: "Gardens of the Moon", author: "Steven Erikson", saga: "Malazan universe", fileType: "epub" };
    const witness = f("Libri/Malazan universe/Witness/Legacies of Betrayal (Steven Erikson).epub", 3197);
    const memoria = { quando: 1000, libri: { lob: { pezzi: pezzi("Libri/Malazan universe/Witness/Legacies of Betrayal (Steven Erikson).epub"), byte: 3197 } }, file: [pezzi("Libri/Malazan universe/Witness/Legacies of Betrayal (Steven Erikson).epub").join("/")] };
    const r = giro([eresia, gardens], [witness], memoria);
    t.eq("entra come nuovo, anche se l'ultima volta c'era", r.nuovi.map((x) => x.nome).join(), "Legacies of Betrayal (Steven Erikson).epub");
    t.eq("…e la scheda che lo teneva non è sparita", r.spariti.length, 0);
    t.c("…ne' lo riprende per il peso", !r.memoria.libri.lob, JSON.stringify(r.memoria.libri));

    // e il caso del lettore: l'antologia ha gia' il suo file nell'Eresia, e
    // quello di Erikson il giro di prima lo diceva «un'altra edizione»
    const sua = f("Libri/Warhammer 40K/The Horus Heresy/Legacies of Betrayal.epub", 2000);
    const daIeri = { quando: 1000, libri: { lob: { pezzi: pezzi("Libri/Warhammer 40K/The Horus Heresy/Legacies of Betrayal.epub"), byte: 2000 } }, file: [sua, witness].map((x) => pezzi([...x.cartelle, x.nome].join("/")).join("/")) };
    const ricordo = { ...daIeri, edizioni: { [pezzi("Libri/Malazan universe/Witness/Legacies of Betrayal (Steven Erikson).epub").join("/")]: "lob" } };
    const e = giro([eresia, gardens], [sua, witness], ricordo);
    t.eq("l'altra edizione di ieri, oggi di nessuno, entra come nuova", e.nuovi.map((x) => x.nome).join(), "Legacies of Betrayal (Steven Erikson).epub");
    t.eq("…e l'antologia tiene il suo file", JSON.stringify(e.memoria.libri.lob?.pezzi), JSON.stringify(pezzi("Libri/Warhammer 40K/The Horus Heresy/Legacies of Betrayal.epub")));
    t.eq("ma un file senza scheda gia' visto resta fuori", giro([eresia, gardens], [sua, witness], daIeri).nuovi.length, 0);
    t.eq("…e l'altra edizione di una scheda eliminata non torna", giro([gardens], [witness], ricordo).nuovi.length, 0);
    t.eq("…ne' il file di una scheda eliminata", giro([gardens], [witness], memoria).nuovi.length, 0);
    // il giro ricorda le altre edizioni, per il giro dopo
    const gemella = { ...eresia, author: "" };
    const conEdizione = giro([gemella, gardens], [sua, witness], daIeri);
    t.eq("il giro ricorda di chi era l'altra edizione", JSON.stringify(conEdizione.memoria.edizioni), JSON.stringify({ [pezzi("Libri/Malazan universe/Witness/Legacies of Betrayal (Steven Erikson).epub").join("/")]: "lob" }));
  }

  // ---- gli spariti ---------------------------------------------------------
  {
    const r = giro(libri, [fermo[0], fermo[2]], prima);
    t.eq("un file che non c'è più: la scheda resta e si dice", r.spariti.map((s) => `${s.titolo}@${s.pezzi.join("/")}`).join(), "Dune@book-companion/Libri/Dune/Dune.epub");
    t.c("…e si ricorda", !!r.memoria.spariti.du);
    const dopo = giro(libri, [fermo[0], fermo[2]], { ...prima, ...r.memoria });
    t.eq("al giro dopo non si ridice", dopo.spariti.length, 0);
    t.c("ma resta ricordato", !!dopo.memoria.spariti.du);
    const torna = giro(libri, fermo, { ...prima, ...dopo.memoria });
    t.c("tornato il file, non è più sparito", !torna.memoria.spariti.du);
  }

  // ---- la scheda senza saga nella cartella di una saga ---------------------
  {
    const blame = { id: "b1", title: "0 (1)", fileType: "cbz", tipo: "manga" };
    const r = giro([blame], [f("Manga/BLAME!/0 (1).cbz", 800)], {});
    t.eq("anche la prima volta, la cartella le dà la saga", campiDi(r, "b1"), JSON.stringify({ saga: "BLAME!" }));
    const tolta = giro([{ ...blame, sagaTolta: true }], [f("Manga/BLAME!/0 (1).cbz", 800)], {});
    t.eq("ma una saga tolta a mano resta tolta", campiDi(tolta, "b1"), "null");
  }

  // ---- dall'app al NAS ------------------------------------------------------
  {
    // la memoria di prima ricorda casa, titolo e numero di ogni scheda
    const ricordi = {
      ...prima,
      libri: {
        k12: { ...prima.libri.k12, casa: ["Manga", "Kingdom"], titolo: "Kingdom v12", n: 12 },
        du: { ...prima.libri.du, casa: ["Libri", "Dune"], titolo: "Dune", n: 1 },
        pi: { ...prima.libri.pi, casa: ["Libri"], titolo: "Piranesi", n: null },
      },
    };
    const muovi = (r) => r.daMuovere.map((m) => `${m.id}:${m.da.slice(1).join("/")} -> ${m.a.slice(1).join("/")}`).join(" | ");
    t.eq("niente cambiato nell'app: niente da portare", muovi(giro(libri, fermo, ricordi)), "");
    const serie = giro([{ ...k12, series: "Parte 2" }, dune, pir], fermo, ricordi, { schedaAt: () => 9999 });
    t.eq("serie cambiata nell'app: il file va nella sua cartella", muovi(serie), "k12:Manga/Kingdom/Kingdom v12.cbz -> Manga/Kingdom/Parte 2/Kingdom v12.cbz");
    t.eq("e il NAS non riscrive la scheda", serie.cambi.length, 0);
    t.eq("titolo cambiato nell'app: il file si rinomina", muovi(giro([k12, { ...dune, title: "Dune: la saga" }, pir], fermo, ricordi)), "du:Libri/Dune/Dune.epub -> Libri/Dune/Dune_ la saga.epub");
    t.eq("numero cambiato: il numero nel nome", muovi(giro([{ ...k12, sagaOrder: 13 }, dune, pir], fermo, ricordi)), "k12:Manga/Kingdom/Kingdom v12.cbz -> Manga/Kingdom/Kingdom v13.cbz");
    t.eq("numero cambiato ma il nome non lo dice: il nome resta", muovi(giro([k12, { ...dune, sagaOrder: 2 }, pir], fermo, ricordi)), "");
    t.eq("saga tolta a mano: il volume va nella cartella del tipo", muovi(giro([k12, { ...dune, saga: "", sagaTolta: true }, pir], fermo, ricordi)), "du:Libri/Dune/Dune.epub -> Libri/Dune.epub");
    t.eq("senza ricordi di prima niente si muove (quel che era fuori posto resta a «Riordina»)", muovi(giro([{ ...k12, series: "Parte 2" }, dune, pir], fermo, prima)), "");
    const giaLi = giro([{ ...k12, series: "Parte 2" }, dune, pir], [f("Manga/Kingdom/Parte 2/Kingdom v12.cbz", 900), fermo[1], fermo[2]], { ...ricordi, libri: { ...ricordi.libri, k12: { ...ricordi.libri.k12, pezzi: pezzi("Manga/Kingdom/Parte 2/Kingdom v12.cbz") } } });
    t.eq("il file già nella cartella voluta non si muove", muovi(giaLi), "");
    t.eq("e la memoria ricorda la casa nuova", giaLi.memoria.libri.k12.casa.join("/"), "Manga/Kingdom/Parte 2");
    const conteso = giro([{ ...k12, title: "Kingdom 12" }, dune, pir], [f("Manga/Kingdom/Parte 2/Kingdom v12.cbz", 900, 5000), fermo[1], fermo[2]], ricordi, { schedaAt: (id) => (id === "k12" ? 6000 : 0) });
    t.eq("conteso e vince la scheda: il nome dal titolo, nella cartella dove l'hai messo sul NAS", muovi(conteso), "k12:Manga/Kingdom/Parte 2/Kingdom v12.cbz -> Manga/Kingdom/Parte 2/Kingdom 12.cbz");
    const vinceNas = giro([{ ...k12, title: "Kingdom 12" }, dune, pir], [f("Manga/Kingdom/Parte 2/Kingdom v12.cbz", 900, 7000), fermo[1], fermo[2]], ricordi, { schedaAt: (id) => (id === "k12" ? 6000 : 0) });
    t.eq("conteso e vince il NAS: lassù non si tocca niente", muovi(vinceNas), "");

    // i volumi entrati nell'app
    const nuovo = { id: "nw", title: "Il secondo", fileType: "epub", saga: "Dune", addedAt: 2000 };
    const vecchio = { id: "ol", title: "Vecchio", fileType: "epub", addedAt: 10 };
    const senzaFile = { id: "sf", title: "Senza", fileType: "epub", fileTolto: true, addedAt: 2000 };
    const tutti = [...libri, nuovo, vecchio, senzaFile];
    const sale = giro(tutti, fermo, ricordi, { qui: new Set(["nw", "ol", "sf"]) });
    t.eq("entrato nell'app dopo l'ultimo sguardo, coi byte qui: sale nella sua casa", sale.daCaricare.map((c) => `${c.id}:${c.a.slice(1).join("/")}`).join(" | "), "nw:Libri/Dune/Il secondo.epub");
    t.eq("senza byte qui niente", giro(tutti, fermo, ricordi, { qui: new Set() }).daCaricare.length, 0);
    t.eq("la prima volta niente sale", giro(tutti, fermo, { quando: 1, libri: prima.libri }, { qui: new Set(["nw"]) }).daCaricare.length, 0);
    t.eq("uno non salito resta in attesa e si riprova", giro(tutti, fermo, { ...ricordi, quando: 99999, daCaricare: ["ol"] }, { qui: new Set(["ol"]) }).daCaricare.map((c) => c.id).join(), "ol");
    const occupato = giro([...libri, { ...nuovo, title: "Dune" }], fermo, ricordi, { qui: new Set(["nw"]) });
    t.eq("un nome già preso lassù non si copre", occupato.daCaricare[0]?.a.at(-1), "Dune (2).epub");
  }
  t.eq("il numero nel nome", [conNumero("Kingdom v12 (2020).cbz", 12, 13), conNumero("Vol. 009.cbz", 9, 10), conNumero("2012 Story 12.cbz", 12, 13), conNumero("Dio the Invader.cbz", 1, 2)].join(" | "), "Kingdom v13 (2020).cbz | Vol. 010.cbz | 2012 Story 13.cbz | ");
  t.eq("un numero che il nome dice ma non è il volume non si tocca", [conNumero("Catch-22.epub", 22, 23), conNumero("Fahrenheit 451.epub", 451, 2)].join(" | "), " | ");
  t.eq("il nome dal titolo, senza i segni che un disco non vuole, con l'estensione di prima", nomeDalTitolo('Dune: "Messia"?', "x.EPUB"), "Dune_ _Messia__.EPUB");
  t.eq("un nome libero", nomeLibero(["a", "b.cbz"], new Set(["a/b.cbz", "a/b (2).cbz"])).join("/"), "a/b (3).cbz");
  t.eq("il cestino tiene le cartelle", nelCestino(["book-companion", "Manga", "K", "v1.cbz"], ["book-companion"]).join("/"), "book-companion/_Eliminati/Manga/K/v1.cbz");

  // ---- scrivere sul NAS -----------------------------------------------------
  {
    const viste = [];
    const occupati = new Set(["/libri/book-companion/Manga/K/v1.cbz"]);
    const nas = async (url, opz = {}) => {
      viste.push(`${opz.method} ${decodeURIComponent(new URL(url).pathname)}${opz.headers?.Destination ? ` -> ${decodeURIComponent(opz.headers.Destination)} ${opz.headers.Overwrite || ""}` : ""}`.trim());
      if (opz.method === "MOVE") return occupati.has(decodeURIComponent(opz.headers.Destination)) ? { ok: false, status: 412 } : { ok: true, status: 201 };
      return { ok: true, status: 201 };
    };
    const BASE = "https://nas.ts.net/libri/";
    await muoviSulNas(BASE, ["book-companion", "Manga", "v1.cbz"], ["book-companion", "Manga", "K", "v 2.cbz"], { chiedi: nas });
    t.eq("lo spostamento dice la destinazione come percorso, e mai sopra un file", viste.at(-1), "MOVE /libri/book-companion/Manga/v1.cbz -> /libri/book-companion/Manga/K/v 2.cbz F");
    const fin = await muoviSenzaCoprire(BASE, ["book-companion", "x.cbz"], ["book-companion", "Manga", "K", "v1.cbz"], { chiedi: nas });
    t.eq("un nome preso: si prova il prossimo", fin.join("/"), "book-companion/Manga/K/v1 (2).cbz");
    let chiuso = null;
    await muoviSulNas(BASE, ["a.cbz"], ["b.cbz"], { chiedi: async () => ({ ok: false, status: 405 }) }).catch((e) => (chiuso = e.motivo));
    t.eq("un NAS che non lascia scrivere lo dice", chiuso, "solaLettura");
    await caricaSulNas(BASE, ["book-companion", "Libri", "Dune.epub"], new Blob(["x"]), { chiedi: nas });
    t.eq("un volume sale col PUT", viste.at(-1), "PUT /libri/book-companion/Libri/Dune.epub");
  }
  t.eq("la frase dice anche cosa è salito", fraseAllineamento({ mossi: 2, saliti: 1 }), "Sul NAS: 2 volumi spostati o rinominati, un volume aggiunto.");
  t.c("e il NAS chiuso", /non lascia ancora scrivere/.test(fraseAllineamento({ chiuso: true })));

  t.eq("il numero dal nome del file", [numeroDelFile("Kingdom v12 (2020) (Digital).cbz"), numeroDelFile("v03.cbz"), numeroDelFile("Dio the Invader.cbz")].join(), "12,3,");
  t.eq("la frase del giro", fraseAllineamento({ cambi: [{ titolo: "Kingdom v12" }], entrati: 2, spariti: [{ titolo: "Dune" }] }), "Dal NAS: 2 volumi nuovi, «Kingdom v12» spostato, «Dune» non è più sul NAS.");
  t.eq("niente da dire, niente frase", fraseAllineamento({}), "");

  // ---- il file del NAS letto a pezzi --------------------------------------
  {
    const dati = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));
    const chieste = [];
    const nas = async (url, opz = {}) => {
      const m = /^bytes=(\d+)-(\d+)$/.exec(opz.headers?.Range || "");
      chieste.push(opz.headers?.Range || "tutto");
      if (!m) return { ok: false, status: 416 };
      const pezzo = dati.slice(Number(m[1]), Number(m[2]) + 1);
      return { ok: true, status: 206, arrayBuffer: async () => pezzo.buffer.slice(pezzo.byteOffset, pezzo.byteOffset + pezzo.byteLength) };
    };
    const b = blobDalNas("https://nas/libri/", ["book-companion", "a.cbz"], 100, { chiedi: nas });
    const fetta = b.slice(90).slice(2, 5);
    t.eq("una fetta di una fetta chiede solo i suoi byte", `${fetta.size} ${[...new Uint8Array(await fetta.arrayBuffer())]} ${chieste.at(-1)}`, "3 92,93,94 bytes=92-94");
    t.eq("e dalla fine, coi numeri negativi", [...new Uint8Array(await b.slice(-2).arrayBuffer())].join(), "98,99");
    const tutto = async () => ({ ok: true, status: 200, arrayBuffer: async () => dati.buffer.slice(0) });
    t.eq("un server che i pezzi non li dà: la fetta si taglia qui", [...new Uint8Array(await blobDalNas("https://nas/", ["x"], 100, { chiedi: tutto }).slice(10, 12).arrayBuffer())].join(), "10,11");
    const s = await new Response(b.slice(0, 3).stream()).arrayBuffer();
    t.eq("e si legge anche come flusso", [...new Uint8Array(s)].join(), "0,1,2");
  }

  // ---- la cartella del NAS sa quando è cambiata ----------------------------
  {
    const albero = {
      "book-companion/": [{ name: "Manga", type: "directory", mtime: "Sat, 29 Nov 2026 09:00:00 GMT" }],
      "book-companion/Manga/": [{ name: "Kingdom", type: "directory", mtime: "Sat, 29 Nov 2026 10:00:00 GMT" }],
      "book-companion/Manga/Kingdom/": [{ name: "Kingdom v12.cbz", type: "file", size: 900 }],
    };
    const nas = async (url) => ({ ok: true, status: 200, json: async () => albero[url.slice("https://nas/".length)] || [] });
    const [file] = await elencaDisco(cartellaNas("https://nas/", ["book-companion"], { chiedi: nas }));
    t.eq("ogni file porta la data della sua cartella", file.quando, Date.parse("Sat, 29 Nov 2026 10:00:00 GMT"));
  }
};
