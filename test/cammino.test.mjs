// IL CAMMINO DI UNA SAGA: la guida per intero, e dentro i tuoi libri.
//
// Chiesto dal lettore con in mano la guida di Polygon all'Eresia di Horus:
// «basandoti sulla guida completa e quello che ho in libreria, riesci a
// farmi una cronologia dei libri nell'ordine della guida?».
//
// Quello che sbaglia in silenzio qui è l'ORDINE: una guida rimescolata non
// alza nessun errore, si legge e basta — e su settantuno tappe nessuno se
// ne accorge. L'altra metà è il RICONOSCIMENTO: una tappa data per tua che
// non è tua ti fa saltare un libro, una tua data per mancante te lo fa
// ricomprare.
import { banco } from "./aiuto.mjs";
import { camminiDi, camminoDellaGuida, guideAccanto, guideIntere, perParte, accantoInVista } from "../src/lib/cammino.js";
import { TAVOLE } from "../src/lib/sagaBooks.js";
import HORUS, { SAGA as SAGA_HH } from "../src/data/horusHeresy.js";

// il primo dei cammini del ripiano, quello che comanda
const camminoDi = (libri, opzioni) => camminiDi(libri, opzioni)[0] || null;

// una guida finta con dentro tutte le forme che contano: una voce senza
// numero in TESTA (il prologo), una in MEZZO fra due numerate (un'antologia)
// e due parti
const FINTA = {
  saga: "Finta",
  libri: [
    { o: null, t: "Prologo Uno", c: "Prologo", nota: "percorso A" },
    { o: 1, t: "Alfa", a: "Autrice", c: "Parte 1" },
    { o: null, t: "Antologia", c: "Parte 1", nota: "antologia" },
    { o: 2, t: "Beta", a: "Autrice", c: "Parte 1" },
    { o: 3, t: "Gamma", c: "Parte 2" },
  ],
};
const ALTRA = { saga: "Altra", libri: [{ o: 1, t: "Zeta", c: "Unica" }] };
const TAVOLE_FINTE = [FINTA, ALTRA];

const L = (id, title) => ({ id, title });
// il riconoscimento finto: la stessa forma di `riconosci`, che è quel che
// il vero passa al cammino
const sa = (mappa) => (b) => mappa[b.title] || null;
const titoli = (c) => c.tappe.map((t) => t.voce.t).join(" › ");

export default async (t) => {
  // ── L'ORDINE È QUELLO DELLA GUIDA ─────────────────────────────────────
  {
    const c = camminoDi([L("a", "Alfa")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({ Alfa: { saga: "Finta", titolo: "Alfa" } }),
    });
    t.eq("le tappe escono nell'ordine della guida", titoli(c), "Prologo Uno › Alfa › Antologia › Beta › Gamma");
    // LA RIGA CHE CONTA: riordinare per numero butterebbe in fondo tutto
    // quello che un numero non ce l'ha — il prologo, le antologie, i 40K —
    // cioè metà della guida vera.
    t.eq("la voce senza numero in testa resta in testa", c.tappe[0].voce.t, "Prologo Uno");
    t.eq("e quella in mezzo resta in mezzo", c.tappe[2].voce.t, "Antologia");
    t.eq("il cammino le tiene tutte, numerate o no", c.tappe.length, 5);
  }

  // ── I TUOI LIBRI DENTRO LA GUIDA ──────────────────────────────────────
  {
    const c = camminoDi([L("a", "Alfa"), L("g", "Gamma")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({ Alfa: { saga: "Finta", titolo: "Alfa" }, Gamma: { saga: "Finta", titolo: "Gamma" } }),
    });
    t.eq("le tappe tue si contano", c.tue, 2);
    t.eq("e sono quelle giuste", c.tappe.filter((x) => x.libro).map((x) => x.voce.t).join("+"), "Alfa+Gamma");
    t.eq("la tappa porta il TUO libro, non solo un sì", c.tappe[1].libro.id, "a");
    t.eq("quella che non hai resta vuota", c.tappe[3].libro, null);
    t.eq("e non hai libri fuori dal cammino", c.fuori, 0);
  }

  // due copie dello stesso volume sono UNA tappa, e vince la prima: sono
  // due edizioni, non due passi del percorso
  {
    const c = camminoDi([L("uno", "Alfa"), L("due", "Alfa (altra edizione)")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({
        Alfa: { saga: "Finta", titolo: "Alfa" },
        "Alfa (altra edizione)": { saga: "Finta", titolo: "Alfa" },
      }),
    });
    t.eq("due copie non fanno due tappe", c.tue, 1);
    t.eq("e comanda la prima", c.tappe[1].libro.id, "uno");
  }

  // ── LA TAVOLA SI SCEGLIE A MAGGIORANZA ────────────────────────────────
  {
    const c = camminoDi([L("z", "Zeta"), L("a", "Alfa"), L("b", "Beta")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({
        Zeta: { saga: "Altra", titolo: "Zeta" },
        Alfa: { saga: "Finta", titolo: "Alfa" },
        Beta: { saga: "Finta", titolo: "Beta" },
      }),
    });
    t.eq("comanda la tavola con più riscontri", c.saga, "Finta");
    // e «più riscontri» non è «la prima che ne ha uno»: qui la tavola
    // dell'altra saga è dichiarata PRIMA, e un cammino che si accontenta
    // del primo riscontro mostrerebbe la guida sbagliata su un ripiano
    // dove quel volume è uno solo
    t.eq(
      "…anche quando l'altra è dichiarata per prima",
      camminoDi([L("z", "Zeta"), L("a", "Alfa"), L("b", "Beta")], {
        tavole: [ALTRA, FINTA],
        riconosce: sa({
          Zeta: { saga: "Altra", titolo: "Zeta" },
          Alfa: { saga: "Finta", titolo: "Alfa" },
          Beta: { saga: "Finta", titolo: "Beta" },
        }),
      }).saga,
      "Finta"
    );
    // il volume dell'altra saga non è una tappa di QUESTO cammino, ed è
    // un'informazione: su un ripiano da trenta volumi dice quanti stanno
    // fuori dalla guida invece di lasciarli contare a mano
    t.eq("e l'altro si conta fra i tuoi libri fuori dal cammino", c.fuori, 1);
  }
  // ── E I LIBRI SI CERCANO IN TUTTA LA BIBLIOTECA ───────────────────────
  //
  // Il tasto vive sull'intestazione di un RIPIANO, e i ripiani li fa la
  // saga: basta che un volume stia sotto un'altra grafia perché finisca su
  // un altro ripiano. Preso al banco sulla scena del lettore — dieci
  // volumi dell'Eresia in casa e «hai 1 delle 71 tappe», perché il tasto
  // vedeva solo i libri del suo ripiano. Ora `scaffale` serve alla sola
  // riga «altri N dei tuoi libri»: contata su tutta la biblioteca direbbe
  // «altri 242», che non è un'informazione, è rumore.
  {
    const tutti = [L("a", "Alfa"), L("b", "Beta"), L("z", "Zeta"), L("x", "Un romanzo qualunque")];
    const sapere = sa({
      Alfa: { saga: "Finta", titolo: "Alfa" },
      Beta: { saga: "Finta", titolo: "Beta" },
      Zeta: { saga: "Altra", titolo: "Zeta" },
    });
    const c = camminoDi(tutti, {
      tavole: TAVOLE_FINTE,
      riconosce: sapere,
      // il ripiano ne contiene uno solo: gli altri stanno altrove
      scaffale: [L("a", "Alfa"), L("x", "Un romanzo qualunque")],
    });
    t.eq("le tappe si trovano in tutta la biblioteca", c.tue, 2);
    t.eq("…anche quelle che stanno su un altro ripiano", !!c.tappe[3].libro, true);
    t.eq("ma «altri N» si conta sul ripiano", c.fuori, 1);
    // e il tasto sta dove ci sono i suoi volumi: `tue` da solo lo farebbe
    // comparire su OGNI ripiano, anche su quello di un romanzo che col
    // percorso non c'entra niente
    t.eq("il ripiano dice quanti ne ha lui", c.dalRipiano, 1);
    const altrove = camminoDi(tutti, {
      tavole: TAVOLE_FINTE,
      riconosce: sapere,
      scaffale: [L("x", "Un romanzo qualunque")],
    });
    // la guida si sceglie sul ripiano: uno senza tappe non ha cammino (e
    // quindi niente tasto), anche se la biblioteca ne ha eccome
    t.eq("un ripiano senza tappe non ha cammino", altrove, null);
  }
  // ── UN CAMMINO PER GUIDA, CONTATE SUL RIPIANO ─────────────────────────
  //
  // Prima vinceva una guida sola, contata su TUTTA la biblioteca: preso al
  // banco, un ripiano del Mondo Disco in una biblioteca con piu' volumi
  // dell'Eresia riceveva il cammino dell'Eresia, con zero volumi li' — e il
  // tasto spariva. E sul ripiano «Warhammer 40K» del lettore, dove accanto
  // all'Eresia stanno i Gaunt's Ghosts, la seconda guida non si apriva mai.
  {
    const tutti = [L("a", "Alfa"), L("b", "Beta"), L("g", "Gamma"), L("z", "Zeta")];
    const sapere = sa({
      Alfa: { saga: "Finta", titolo: "Alfa" },
      Beta: { saga: "Finta", titolo: "Beta" },
      Gamma: { saga: "Finta", titolo: "Gamma" },
      Zeta: { saga: "Altra", titolo: "Zeta" },
    });
    const suo = camminoDi(tutti, { tavole: TAVOLE_FINTE, riconosce: sapere, scaffale: [L("z", "Zeta")] });
    t.eq("il ripiano di una guida meno grande ha la SUA guida", suo?.saga, "Altra");
    t.eq("…col suo volume", suo?.dalRipiano, 1);
    const misto = camminiDi(tutti, { tavole: TAVOLE_FINTE, riconosce: sapere, scaffale: [L("z", "Zeta"), L("a", "Alfa"), L("b", "Beta")] });
    t.eq("un ripiano con due guide ha due cammini, prima la piu' piena", misto.map((c) => `${c.saga}:${c.dalRipiano}`).join(" "), "Finta:2 Altra:1");
    const pari = camminiDi(tutti, { tavole: TAVOLE_FINTE, riconosce: sapere, scaffale: [L("z", "Zeta"), L("a", "Alfa")] });
    t.eq("a parita' la prima dichiarata, non il primo libro", pari.map((c) => c.saga).join(" "), "Finta Altra");
  }
  // ── LA GUIDA INTERA ANCHE SENZA VOLUMI ────────────────────────────────
  // Gaunt's Ghosts sul tablet del lettore: zero volumi, e la guida va
  // aperta lo stesso, da «Da prendere»
  {
    const vuota = camminoDellaGuida(FINTA, [L("z", "Zeta")], { riconosce: sa({ Zeta: { saga: "Altra", titolo: "Zeta" } }) });
    t.eq("una guida senza volumi tuoi si apre lo stesso", vuota.saga, "Finta");
    t.eq("…con tutte le tappe, nessuna tua", `${vuota.tappe.length} ${vuota.tue}`, "5 0");
    const una = camminoDellaGuida(FINTA, [L("b", "Beta")], { riconosce: sa({ Beta: { saga: "Finta", titolo: "Beta" } }) });
    t.eq("…e quelle che hai ci sono", una.tue, 1);
    t.eq("le guide intere: JoJo no, le altre si'", guideIntere().map((g) => g.saga).includes("JoJo's Bizarre Adventure"), false);
    t.eq("…e Gaunt's Ghosts c'e'", guideIntere().some((g) => g.saga === "Gaunt's Ghosts"), true);
  }
  // ── LE GUIDE DELLO STESSO UNIVERSO, ACCANTO ───────────────────────────
  // la foto del lettore: «Warhammer 40K» col solo cammino dell'Eresia, e la
  // domanda «dove vedo le saghe che mi mancano?»
  {
    const libri = [{ id: "h", title: "Horus Rising", author: "Dan Abnett" }, { id: "m", title: "Mort", author: "Terry Pratchett" }];
    const qui = camminiDi(libri, { scaffale: [libri[0]] });
    const accanto = guideAccanto(qui, libri);
    // da quando ci sono le saghe di `data/warhammer40k.js` sono venti: si
    // guardano le prime, nell'ordine della tavola, e il conto
    t.eq("accanto all'Eresia le altre guide del 40K", accanto.slice(0, 4).map((c) => c.saga).join(", "), "Gaunt's Ghosts, Eisenhorn, Ravenor, Ciaphas Cain");
    t.eq("…tutte", accanto.length, 20);
    t.eq("…a zero volumi, col loro conto", accanto.slice(0, 4).map((c) => `${c.tue}/${c.volumi}`).join(" "), "0/15 0/4 0/3 0/11");
    // e sul ripiano non sono venti tasti: oltre `ACCANTO_IN_VISTA` stanno
    // dietro un tasto solo, che le apre
    t.eq("oltre quattro, chiuse dietro un tasto", accantoInVista(accanto, false).length, 0);
    t.eq("…aperte, tutte", accantoInVista(accanto, true).length, 20);
    t.eq("fino a quattro si vedono sempre", accantoInVista(accanto.slice(0, 4), false).length, 4);
    const disco = camminiDi(libri, { scaffale: [libri[1]] });
    t.eq("accanto al Mondo Disco niente: un universo suo non lo dichiara", guideAccanto(disco, libri).length, 0);
    t.eq("e senza cammini niente", guideAccanto([], libri).length, 0);
    const conGaunt = [...libri, { id: "g", title: "First and Only", author: "Dan Abnett" }];
    const due = camminiDi(conGaunt, { scaffale: [libri[0], conGaunt[2]] });
    t.eq("una guida gia' sul ripiano non si ripete accanto", guideAccanto(due, conGaunt).some((c) => c.saga === "Gaunt's Ghosts"), false);
  }
  {
    // senza ripiano si conta su quel che si è ricevuto, com'era prima
    const c = camminoDi([L("a", "Alfa"), L("x", "Altro")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({ Alfa: { saga: "Finta", titolo: "Alfa" } }),
    });
    t.eq("senza ripiano il conto è su tutti i libri dati", c.fuori, 1);
  }
  {
    // due edizioni dello stesso volume sono una tappa sola, quindi «hai N
    // tappe» non è «hai N libri»: si contano le TAPPE
    const c = camminoDi([L("uno", "Alfa"), L("due", "Alfa (altra edizione)")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({
        Alfa: { saga: "Finta", titolo: "Alfa" },
        "Alfa (altra edizione)": { saga: "Finta", titolo: "Alfa" },
      }),
    });
    t.eq("due copie fanno una tappa", c.tue, 1);
    t.eq("…e la copia scartata sta fra i libri fuori dal percorso", c.fuori, 1);
  }

  {
    // a parità vince la PRIMA dichiarata: un criterio che dipendesse
    // dall'ordine dei libri cambierebbe cammino a ogni import
    const libri = [L("z", "Zeta"), L("a", "Alfa")];
    const sapere = sa({ Zeta: { saga: "Altra", titolo: "Zeta" }, Alfa: { saga: "Finta", titolo: "Alfa" } });
    t.eq("a parità comanda la prima tavola", camminoDi(libri, { tavole: TAVOLE_FINTE, riconosce: sapere }).saga, "Finta");
    t.eq(
      "…e non l'ordine dei libri",
      camminoDi([...libri].reverse(), { tavole: TAVOLE_FINTE, riconosce: sapere }).saga,
      "Finta"
    );
  }

  // ── QUANDO NON C'È NIENTE DA MOSTRARE ─────────────────────────────────
  {
    t.eq(
      "nessun riscontro, nessun cammino",
      camminoDi([L("x", "Un romanzo qualunque")], { tavole: TAVOLE_FINTE, riconosce: () => null }),
      null
    );
    t.eq("e una biblioteca vuota nemmeno", camminoDi([], { tavole: TAVOLE_FINTE, riconosce: () => null }), null);
    // `riconosci` risponde anche col SOLO autore («questo è un Pratchett»):
    // senza titolo non sappiamo di quale volume si tratti, e una tappa non
    // si può dare per tua a caso
    t.eq(
      "il solo autore non basta a riempire una tappa",
      camminoDi([L("p", "Un titolo mai visto")], {
        tavole: TAVOLE_FINTE,
        riconosce: () => ({ saga: "Finta", titolo: null }),
      }),
      null
    );
  }

  // ── LE PARTI ──────────────────────────────────────────────────────────
  {
    const c = camminoDi([L("a", "Alfa")], {
      tavole: TAVOLE_FINTE,
      riconosce: sa({ Alfa: { saga: "Finta", titolo: "Alfa" } }),
    });
    const parti = perParte(c.tappe);
    t.eq("le parti escono nell'ordine in cui la guida le incontra", parti.map((p) => p.parte).join(" › "), "Prologo › Parte 1 › Parte 2");
    t.eq("e ognuna tiene le sue tappe in ordine", parti[1].tappe.map((x) => x.voce.t).join("+"), "Alfa+Antologia+Beta");
    // filtrando PRIMA di raggruppare, una parte dove non resta niente non
    // lascia un'intestazione vuota
    const soloTue = perParte(c.tappe.filter((x) => x.libro));
    t.eq("filtrando, le parti vuote spariscono", soloTue.length, 1);
    t.eq("…e resta quella giusta", soloTue[0].parte, "Parte 1");
  }

  // ── LA GUIDA VERA ─────────────────────────────────────────────────────
  //
  // Qui il valore è nei DATI, quindi si guarda la tavola vera: è la
  // trascrizione del percorso CD8D ripreso da Polygon, ed è l'unica cosa
  // che il lettore vedrà.
  {
    const hh = TAVOLE.find((tv) => tv.saga === SAGA_HH);
    t.c("la tavola dell'Eresia è fra quelle esportate", !!hh);
    t.eq("e il cammino è la guida intera", HORUS.length, 110);
    // i conti della guida, uno per uno: 71 sono FILE (13 di prologo, 39
    // romanzi, 12 antologie, 7 titoli 40K) e 39 sono racconti, che file
    // non sono. Il patto dei numeri vive su questa riga: se le righe-file
    // diventano 72, ogni numero già scritto in biblioteca è una bugia.
    const conta = (f) => HORUS.filter(f).length;
    t.eq("tredici libri di prologo", conta((b) => b.tipo === "prologo"), 13);
    t.eq("dodici antologie", conta((b) => b.tipo === "antologia"), 12);
    t.eq("sette titoli fuori dall'Eresia", conta((b) => b.tipo === "fuori"), 7);
    t.eq("trentanove racconti e audiodrammi", conta((b) => b.tipo === "racconto"), 39);
    t.eq("trentanove romanzi numerati", conta((b) => b.o != null), 39);
    t.eq("e settantuno FILE in tutto", conta((b) => b.tipo !== "racconto"), 71);
    t.eq("si apre col prologo", HORUS[0].c, "Prologo · 40K Foundation");
    const primo = HORUS.findIndex((b) => b.o === 1);
    t.eq("il primo romanzo è Horus Rising", HORUS[primo].t, "Horus Rising");
    // OGNI RACCONTO SA DOVE TROVARLO, o è un passo che non puoi eseguire.
    // L'unico senza antologia è dichiarato dalla guida stessa come mai
    // stampato, e la scheda lo dice a parole invece di tacere.
    const orfani = HORUS.filter((b) => b.tipo === "racconto" && !b.in);
    t.eq("i racconti dicono da quale antologia si pescano", orfani.length, 1);
    t.eq("…e l'unico che non c'è è quello mai stampato", orfani[0].t, "Two Metaphysical Blades");
    const eretico = HORUS.find((b) => b.t === "The First Heretic");
    t.eq("il numero è quello del CAMMINO", eretico.o, 6);
    t.eq("…non quello della collana", eretico.n, 14);
  }

  // E IL LIBRO SI RICONOSCE PER TITOLO, QUALUNQUE SAGA GLI ABBIA SCRITTO
  // ADDOSSO IL LETTORE: sul suo tablet questi volumi stanno sotto una saga
  // scritta a mano («Warhammer 40K») che nessuna tavola conosce, e un
  // cammino legato al nome della saga non sarebbe mai comparso.
  {
    const suoi = [
      { id: "1", title: "Horus Rising", author: "", saga: "Warhammer 40K" },
      { id: "2", title: "False Gods", author: "", saga: "Warhammer 40K" },
      { id: "3", title: "Un romanzo qualunque", author: "Tizio", saga: "Warhammer 40K" },
    ];
    const c = camminoDi(suoi);
    t.eq("il cammino si trova lo stesso", c.saga, SAGA_HH);
    t.eq("e riconosce i suoi due volumi", c.tue, 2);
    t.eq("l'altro sta fuori dal percorso", c.fuori, 1);
    t.eq("le tappe sono la guida intera", c.tappe.length, 110);
    t.eq("…ma i VOLUMI da avere restano settantuno", c.volumi, 71);
    t.c("e «Horus Rising» è segnata come tua", !!c.tappe.find((x) => x.voce.t === "Horus Rising")?.libro);
  }
};
