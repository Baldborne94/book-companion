// COSA MANCA ALLE TUE SAGHE (`lib/cosaManca.js`), chiesto dal lettore dopo il
// resoconto fatto a mano: «riportami questa cosa anche nell'app… e che si
// aggiorni ogni volta che aggiungo o tolgo qualcosa». E i due difetti delle
// guide che il resoconto ha trovato (Witness, Night Lords).
import { cosaManca, idDellaVoce, dalleGuide, daChiedere, daRicordare, buchi, nomiDaCercare, aggiornaDaHardcover, SCADE_MS } from "../src/lib/cosaManca.js";
import { camminoDellaGuida } from "../src/lib/cammino.js";
import { TAVOLE } from "../src/lib/sagaBooks.js";
import { ChiaveRifiutata } from "../src/lib/hardcover.js";

let id = 0;
const libro = (title, extra = {}) => ({ id: `b${++id}`, title, fileType: "epub", ...extra });
const titoli = (r) => r.manca.map((v) => v.titolo).join(" | ");
const riga = (righe, saga) => righe.find((r) => r.saga === saga);
const mem = (nome, volumi, quando = 1) => ({ quando, nome, volumi: volumi.map(([n, t, a = "", annunciato = false]) => ({ n, t, a, annunciato })) });
const guida = (nome) => TAVOLE.find((t) => t.saga === nome);

export default async (t) => {
  // ---- le guide ----------------------------------------------------------------
  {
    const W = "Warhammer 40K";
    const omnibus = libro("Eisenhorn Omnibus", { author: "Dan Abnett", saga: W, series: "Eisenhorn" });
    const prima = cosaManca([omnibus], {});
    t.eq("dalla guida: chi ha l'omnibus di Eisenhorn manca solo del quarto", titoli(riga(prima, W)), "The Magos");
    t.eq("…e lo dice la guida", riga(prima, W).fonte, "guida");
    const dopo = cosaManca([omnibus, libro("The Magos", { author: "Dan Abnett", saga: W, series: "Eisenhorn" })], {});
    t.eq("aggiunto il libro, la saga esce dalla lista", riga(dopo, W), undefined);
  }
  {
    // la tavola di JoJo non e' una guida intera: non sa cosa manca
    const jojo = [libro("Volume 05 - Savage Garden Strategy Head for the Courtyard", { saga: "JoJo's Bizarre Adventure", fileType: "cbz", sagaOrder: 5, series: "Parte 6" })];
    t.eq("una tavola che non e' una guida intera non fa la lista", dalleGuide(jojo).size, 0);
  }
  {
    // il prologo dell'Eresia e le letture di sfondo non mancano a nessuno
    const r = riga(cosaManca([libro("Horus Rising", { author: "Dan Abnett", saga: "Warhammer 40K", series: "The Horus Heresy" })], {}), "Warhammer 40K");
    t.c("l'Eresia manca dei suoi romanzi…", /False Gods/.test(titoli(r)));
    t.c("…non del prologo", !/Angels of Darkness/.test(titoli(r)));
  }
  {
    // una guida che dice la sua raccolta sta li' anche a zero volumi
    const elan = [libro("Theft of Swords", { author: "Michael J. Sullivan", saga: "The World of Elan", series: "The Riyria Revelations" })];
    const r = riga(cosaManca(elan, {}), "The World of Elan");
    t.c("The World of Elan elenca le altre serie del mondo", /The Crown Tower/.test(titoli(r)) && /Age of Myth/.test(titoli(r)) && /Nolyn/.test(titoli(r)));
  }
  {
    // un titolo scritto male, ma serie e numero giusti: e' lui
    const fl = [
      libro("Abercrombie, Joe - The First Law 01", { author: "Joe Abercrombie", saga: "Circle of the World", series: "The First Law Trilogy", sagaOrder: 1 }),
      libro("Before They Are Hanged", { author: "Joe Abercrombie", saga: "Circle of the World", series: "The First Law Trilogy", sagaOrder: 2 }),
      libro("Last Arugment Of Kings", { author: "Joe Abercrombie", saga: "Circle of the World", series: "The First Law Trilogy", sagaOrder: 3 }),
    ];
    const r = riga(cosaManca(fl, {}), "Circle of the World");
    t.c("un titolo storto con serie e numero della guida non manca", !r || !/The Blade Itself|Last Argument of Kings/.test(titoli(r)));
  }

  // ---- le due guide corrette -----------------------------------------------------
  {
    const witness = [
      libro("The God Is not Willing", { author: "Steven Erikson", saga: "Malazan Universe" }),
      libro("No Life Forsaken", { author: "Steven Erikson", saga: "Malazan Universe" }),
      libro("Legacies of Betrayal", { author: "Various", saga: "Warhammer 40K", series: "The Horus Heresy" }),
    ];
    const c = camminoDellaGuida(guida("Witness"), witness);
    t.eq("l'antologia dell'Eresia non e' il terzo di Witness", `${c.tue}/${c.volumi}`, "2/3");
    const suo = camminoDellaGuida(guida("Witness"), [...witness.slice(0, 2), libro("Legacies of Betrayal", { author: "Steven Erikson", saga: "Malazan Universe" })]);
    t.eq("quello di Erikson si'", `${suo.tue}/${suo.volumi}`, "3/3");
  }
  {
    const nl = camminoDellaGuida(guida("Night Lords"), [libro("Night Lords Omnibus", { author: "Aaron Dembski-Bowden", saga: "Warhammer 40K", series: "The Horus Heresy" })]);
    t.eq("chi ha il Night Lords Omnibus ha la trilogia", `${nl.tue}/${nl.volumi}`, "3/3");
  }

  // ---- Hardcover ---------------------------------------------------------------
  {
    const k = [1, 2, 3, 5].map((n) => libro(`Kingdom v0${n}`, { author: "Yasuhisa Hara", saga: "Kingdom", fileType: "cbz", sagaOrder: n }));
    const m = { kingdom: mem("Kingdom", [[1, "Kingdom, Vol. 1", "Yasuhisa Hara"], [2, "Kingdom, Vol. 2", "Yasuhisa Hara"], [3, "Kingdom, Vol. 3", "Yasuhisa Hara"], [4, "Kingdom, Vol. 4", "Yasuhisa Hara"], [5, "Kingdom, Vol. 5", "Yasuhisa Hara"], [6, "Kingdom, Vol. 6", "Yasuhisa Hara"], [7, "Kingdom, Vol. 7", "Yasuhisa Hara", true]]) };
    const r = riga(cosaManca(k, m), "Kingdom");
    t.eq("da Hardcover: i numeri che non hai, gia' usciti", titoli(r), "Kingdom, Vol. 4 | Kingdom, Vol. 6");
    t.eq("…e l'annunciato a parte", r.inArrivo.map((v) => v.numero).join(), "7");
    t.eq("aggiunto il 4, non manca piu'", titoli(riga(cosaManca([...k, libro("Kingdom v04", { author: "Yasuhisa Hara", saga: "Kingdom", fileType: "cbz", sagaOrder: 4 })], m), "Kingdom")), "Kingdom, Vol. 6");
  }
  {
    const mon = [1, 2].map((n) => libro(`Monster v0${n}`, { author: "Naoki Urasawa", saga: "Monster", sagaOrder: n }));
    const m = { monster: mem("Monster", [[1, "Monster, Vol. 1", "Naoki Urasawa"], [2, "Monster, Vol. 2", "Naoki Urasawa"], [24, "Lady Monster has a plan", "Ellen Blance"]]) };
    t.eq("un altro autore e' un altro libro", riga(cosaManca(mon, m), "Monster"), undefined);
    const be = [1, 2].map((n) => libro(`Berserk v0${n}`, { author: "Kentaro Miura", saga: "Berserk", sagaOrder: n }));
    const mb = { berserk: mem("Berserk", [[1, "Berserk, Vol. 1", "Kentaro Miura"], [2, "Berserk, Vol. 2", "Kentaro Miura"], [3, "Berserk, Vol. 3", "Studio Gaga"]]) };
    t.eq("…ma il nome della serie col numero e' la serie (Studio Gaga dopo Miura)", titoli(riga(cosaManca(be, mb), "Berserk")), "Berserk, Vol. 3");
  }
  {
    const sand = [1, 2, 3].map((n) => libro(`The Sandman - The Deluxe Edition Book 0${n}`, { author: "Neil Gaiman", saga: "The Sandman", fileType: "cbz", sagaOrder: n }));
    const m = { "the sandman": mem("The Sandman", [1, 2, 3, 4, 5].map((n) => [n, `The Sandman #${n}`, "Neil Gaiman"])) };
    t.eq("i tuoi Deluxe non si contano con gli albi", riga(cosaManca(sand, m), "The Sandman"), undefined);
  }
  {
    const bc = [libro("The Black Company", { author: "Glen Cook", saga: "Black Company", sagaOrder: 1 }), libro("Lies Weeping", { author: "Glen Cook", saga: "Black Company", sagaOrder: 11 })];
    const m = { "black company": mem("The Chronicles of the Black Company", [[1, "The Black Company", "Glen Cook"], [12, "Lies Weeping: A Chronicle of the Black Company", "Glen Cook"], [13, "They Cry", "Glen Cook"]]) };
    t.eq("il titolo prima dei due punti e' il tuo («Lies Weeping»)", titoli(riga(cosaManca(bc, m), "Black Company")), "They Cry");
    const rw = [libro("Ringworld", { author: "Larry Niven", saga: "Ringworld", sagaOrder: 1 }), libro("Protector", { author: "Larry Niven", saga: "Ringworld" })];
    const mr = { ringworld: mem("Ringworld", [[1, "Ringworld", "Larry Niven"], [2, "The Ringworld Engineers", "Larry Niven"]]) };
    t.eq("…ma il tuo «Ringworld» non e' «The Ringworld Engineers»", titoli(riga(cosaManca(rw, mr), "Ringworld")), "The Ringworld Engineers");
  }
  {
    const g = [1, 2].map((n) => libro(`The Girl From the Other Side Siúil, a Rún v0${n}`, { author: "Nagabe", saga: "The Girl From the Other Side", sagaOrder: n }));
    const m = { "the girl from the other side": mem("The Girl from the Other Side: Siúil A Rún", [1, 2, 3].map((n) => [n, `The Girl from the Other Side: Siúil, a Rún, Vol. ${n}`, "Nagabe"])) };
    t.eq("prima dei due punti il solo nome della serie non e' un titolo", titoli(riga(cosaManca(g, m), "The Girl From the Other Side")), "The Girl from the Other Side: Siúil, a Rún, Vol. 3");
    const man = [libro("Manacled", { author: "SenLinYu", saga: "Manacled" }), libro("Manacled 2", { author: "SenLinYu", saga: "Manacled" })];
    const mm = { manacled: mem("Manacled", [1, 2, 3].map((n) => [n, `Manacled: Volume ${n}`, "SenLinYu"])) };
    t.eq("senza numero sulla scheda vale quello del titolo, e il nome solo e' il primo", titoli(riga(cosaManca(man, mm), "Manacled")), "Manacled: Volume 3");
  }
  {
    // due serie che si numerano da se': il numero non dice quale volume
    const due = [1, 2].flatMap((n) => [libro(`A ${n}`, { saga: "Doppia", series: "A", sagaOrder: n }), libro(`B ${n}`, { saga: "Doppia", series: "B", sagaOrder: n })]);
    const r = riga(cosaManca(due, { doppia: mem("Doppia", [1, 2, 3].map((n) => [n, `Doppia, Vol. ${n}`, ""])) }), "Doppia");
    t.eq("con due serie si confrontano i titoli, non i numeri", r.manca.length, 3);
  }
  {
    const fr = [3, 4, 5, 6].map((n) => libro(`v0${n}`, { saga: "Freesia", fileType: "cbz", sagaOrder: n }));
    const r = riga(cosaManca(fr, { freesia: mem("Freesia", [[1, "Freesia, Tome 1", ""]]) }), "Freesia");
    t.eq("i buchi che Hardcover non dice si aggiungono", `${titoli(r)} / ${r.buchi.join()}`, "Freesia, Tome 1 / 2");
    const dr = [libro("Storm Front", { saga: "Dresden", sagaOrder: 1 }), libro("Fool Moon", { saga: "Dresden", sagaOrder: 2 }), libro("Blood Rites", { saga: "Dresden" }), libro("Dead Beat", { saga: "Dresden", sagaOrder: 4 })];
    const md = { dresden: mem("The Dresden Files", [[1, "Storm Front"], [2, "Fool Moon"], [3, "Blood Rites"], [4, "Dead Beat"]]) };
    t.eq("un buco che Hardcover conosce, col libro trovato per titolo, non e' un buco", riga(cosaManca(dr, md), "Dresden"), undefined);
  }
  {
    const maus = [libro("The Complete Maus", { author: "Art Spiegelman", saga: "Maus" })];
    t.eq("un volume unico senza numero e' una raccolta: Hardcover non si chiede", daChiedere(maus, {}).length, 0);
    t.eq("…e non fa la lista", cosaManca(maus, { maus: mem("Maus", [[1, "Maus I", "Art Spiegelman"]]) }).length, 0);
  }
  {
    const op = [libro("Vol. 01", { author: "Eiichiro Oda", saga: "One Piece", fileType: "cbz", sagaOrder: 1 })];
    const k = [1, 2].map((n) => libro(`Kingdom v0${n}`, { author: "Yasuhisa Hara", saga: "Kingdom", fileType: "cbz", sagaOrder: n }));
    const m = { "one piece": mem("One Piece", [1, 2, 3, 4, 5].map((n) => [n, `One Piece, Vol. ${n}`, "Eiichiro Oda"])), kingdom: mem("Kingdom", [1, 2, 3].map((n) => [n, `Kingdom, Vol. ${n}`, "Yasuhisa Hara"])) };
    t.eq("la saga di cui hai un volume solo sta in fondo", cosaManca([...op, ...k], m).map((r) => r.saga).join(), "Kingdom,One Piece");
  }

  {
    // il caso del lettore: lo Hobbit sotto «Tolkienverse», la serie «Middle
    // Earth», e la trilogia in un volume solo
    const tk = [
      libro("The Hobbit", { author: "J.R.R. Tolkien", saga: "Tolkienverse" }),
      libro("The Lord of the Rings", { author: "J.R.R. Tolkien", saga: "Middle Earth" }),
      libro("Beren e Lúthien", { author: "J. R. R. Tolkien", saga: "Middle Earth" }),
    ];
    const m = { "middle earth": mem("Middle Earth", [[1, "The Hobbit, or There and Back Again", "J.R.R. Tolkien"], [2, "The Fellowship of the Ring", "J.R.R. Tolkien"], [3, "The Two Towers: The Ring Goes East", "J.R.R. Tolkien"]]) };
    const r = riga(cosaManca(tk, m), "Middle Earth");
    t.eq("lo Hobbit in un'altra raccolta, dello stesso autore, e' tuo", titoli(r), "The Fellowship of the Ring | The Two Towers: The Ring Goes East");
    const dAltri = [libro("The Hobbit", { author: "Qualcun Altro", saga: "Parodie" }), ...tk.slice(1)];
    t.c("…ma non lo stesso titolo di un altro autore", /The Hobbit/.test(titoli(riga(cosaManca(dAltri, m), "Middle Earth"))));
    const giaTuoi = new Set(r.manca.map((v) => idDellaVoce("Middle Earth", v)));
    const segnato = riga(cosaManca(tk, m, { giaTuoi }), "Middle Earth");
    t.eq("«✓ Ce l'ho» toglie i volumi dalla lista", segnato.manca.length, 0);
    t.eq("…e si contano, per poterli rimettere", segnato.segnati.length, 2);
    const guida = riga(cosaManca([libro("Eisenhorn Omnibus", { author: "Dan Abnett", saga: "Warhammer 40K" })], {}, { giaTuoi: new Set([idDellaVoce("Warhammer 40K", { titolo: "The Magos", autore: "Dan Abnett" })]) }), "Warhammer 40K");
    t.eq("anche dalle guide", `${guida.manca.length} ${guida.segnati.length}`, "0 1");
  }

  // ---- i buchi --------------------------------------------------------------
  t.eq("pochi buchi si dicono", buchi({ libri: [1, 2, 4, 5].map((n) => ({ sagaOrder: n })) }).join(), "3");
  t.eq("i pacchetti di capitoli non fanno buchi", buchi({ libri: [10, 20, 30, 40].map((n) => ({ sagaOrder: n })) }).length, 0);
  t.eq("con due serie i numeri non si confrontano", buchi({ libri: [1, 3, 4].map((n, i) => ({ sagaOrder: n, series: i ? "B" : "A" })) }).length, 0);

  // ---- cosa chiedere --------------------------------------------------------------
  {
    const dune = [1, 2].map((n) => libro(`Dune ${n}`, { author: "Frank Herbert", saga: "Dune", sagaOrder: n }));
    const ora = 10 * SCADE_MS;
    t.eq("una saga mai chiesta si chiede", daChiedere(dune, {}, { ora }).map((v) => v.saga).join(), "Dune");
    t.eq("chiesta da poco no", daChiedere(dune, { dune: { quando: ora - 1000 } }, { ora }).length, 0);
    t.eq("chiesta da piu' di un mese si'", daChiedere(dune, { dune: { quando: ora - SCADE_MS - 1 } }, { ora }).length, 1);
    t.eq("una saga con la guida non si chiede", daChiedere([libro("Eisenhorn Omnibus", { author: "Dan Abnett", saga: "Warhammer 40K" }), libro("x", { saga: "Warhammer 40K" })], {}).length, 0);
    t.eq("si cerca anche col nome della sua serie", nomiDaCercare({ saga: "Belgariad & Malloreon", libri: [{ series: "The Belgariad" }] }).join(" | "), "Belgariad & Malloreon | The Belgariad");
  }
  {
    // il giro: una saga alla volta, la memoria scritta man mano
    const risposte = { A: [[1, "A1"], [2, "A2"]], B: [] };
    const chiedi = async (q, v) => {
      if (/search/.test(q)) return risposte[v.q]?.length ? { search: { results: { hits: [{ document: { id: v.q === "A" ? "1" : "2", name: v.q, readers_count: 3 } }] } } } : { search: { results: { hits: [] } } };
      return { series_by_pk: { id: v.id, name: "A", book_series: risposte.A.map(([p, title]) => ({ position: p, book: { id: p, title, release_date: "2000-01-01", users_count: 3, contributions: [] } })) } };
    };
    const scritte = [];
    const m = await aggiornaDaHardcover([{ k: "a", nomi: ["A"] }, { k: "b", nomi: ["B"] }], chiedi, { memoria: {}, salva: (x) => scritte.push(Object.keys(x).join()), aspetta: async () => {}, ora: () => 5 });
    t.eq("la serie trovata si ricorda coi suoi volumi", m.a.volumi.map((v) => v.t).join(), "A1,A2");
    t.eq("anche il «non c'e'» si ricorda", JSON.stringify(m.b), JSON.stringify({ quando: 5, nome: null, volumi: [] }));
    t.eq("e la memoria si scrive a ogni saga", scritte.join(" | "), "a | a,b");
    let fatte = 0;
    await aggiornaDaHardcover([{ k: "a", nomi: ["A"] }, { k: "b", nomi: ["B"] }], chiedi, { memoria: {}, salva: () => {}, aspetta: async () => {}, vivo: () => fatte < 1, passo: (n) => (fatte = n) });
    t.eq("fermato, il giro smette", fatte, 1);
    let rifiutata = false;
    try {
      await aggiornaDaHardcover([{ k: "a", nomi: ["A"] }], async () => { throw new ChiaveRifiutata("no"); }, { memoria: {}, salva: () => {}, aspetta: async () => {} });
    } catch (e) {
      rifiutata = e instanceof ChiaveRifiutata;
    }
    t.c("una chiave rifiutata ferma il giro e si dice", rifiutata);
    const dopoGuasto = await aggiornaDaHardcover([{ k: "x", nomi: ["X"] }, { k: "a", nomi: ["A"] }], async (q, v) => { if (v.q === "X") throw new Error("rete"); return chiedi(q, v); }, { memoria: {}, salva: () => {}, aspetta: async () => {} });
    t.c("un intoppo di rete e' di quella saga: le altre vanno avanti", !dopoGuasto.x && !!dopoGuasto.a);
  }
  t.eq("si ricordano solo i volumi interi", JSON.stringify(daRicordare({ nome: "S", volumi: [{ numero: 1, titolo: "a", autore: "x" }, { numero: 1.5, titolo: "b", novella: true }] }, 7).volumi), JSON.stringify([{ n: 1, t: "a", a: "x", annunciato: false }]));
};
