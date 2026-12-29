// LA SALA: ogni libro ha il suo posto, e fra gli scaffali non si passa.
//
// Chiesto dal lettore: «vedo la mia libreria e ci entro, con tutti gli
// scaffali divisi per genere ed autore». La scena è disegnata da three.js
// e in Node non gira, ma quel che può sbagliare in silenzio sta nella
// pianta: un libro lasciato fuori, due libri nello stesso punto, un
// autore spezzato fra due reparti, uno scaffale che si attraversa
// camminando. Niente di tutto questo alza un errore: si vedrebbe e basta.
import {
  MODI,
  modoDellaSala,
  ricordaModo,
  inLettere,
  letteraDi,
  SOGLIA_LETTERE,
  cartelliDelleCorsie,
  ALBERO,
  RAGGIO_ROTONDA,
  arcoDi,
  posaSullArco,
  ARREDI,
  arrediDi,
  ALTO_SHOJI,
  CAMINO,
  TRAVE_SHOJI,
  LIBRI_SINGOLI,
  ZONE,
  VOLUMI_A_SE,
  FUORI_PERCORSO,
  SAGA_GRANDE,
  righeDelCartiglio,
  CORPO_MIN_CARTIGLIO,
  targheDelleSaghe,
  scrittaDellaTarga,
  CORPO_MIN_TARGA,
  targhetteDi,
  scrittaDellaTarghetta,
  etichettaDelPuntato, aggiornaDorsi,
  COSA_TARGA,
  STANZA,
  decoriSovrapposti,
  NOMI_DELLE_STANZE,
  ombreDelPavimento,
  nelMondo,
  OMBRA,
  CORSIA,
  LATI_WARHAMMER,
  ROMANZI_A_SE,
  latoWarhammer,
  portaToccata,
  PORTA,
  pianta,
  repartiDi,
  riempi,
  ripianiServono,
  muovi,
  misureDelLibro,
  scrittaDelDorso,
  postoDelLibro,
  quotaRipiano,
  UTILE,
  STACCO,
  RAGGIO,
  SCAFFALE,
  SENZA_GENERE,
  SENZA_AUTORE,
  CORPO_MIN_DORSO,
  ALTEZZA_PIANO,
  NAVATA,
  SENZA_SOTTOGENERE,
} from "../src/lib/sala.js";
import { salaPossibile, rigaSala } from "../src/lib/salaPossibile.js";
import { disponi } from "../src/lib/ripiani.js";
import { nucleoSerie } from "../src/lib/sagaBooks.js";
import { tipiDi, tipoDi } from "../src/lib/library.js";
// i soli romanzi: la sala dei Libri non tiene fumetti né manga
const soloRomanzi = (libri) => {
  const tipi = tipiDi(libri);
  return libri.filter((b) => tipoDi(b, tipi) === "libri");
};

let conto = 0;
const libro = (title, author, genre = "", altro = {}) => ({ id: `l${++conto}`, title, author, genre, fileType: "epub", ...altro });

// una biblioteca grande abbastanza da riempire più moduli e più corsie
function biblioteca(quanti = 900) {
  const generi = ["Fantasy · Epico", "Fantasy · Grimdark", "Fantascienza", "Horror", "", "Giallo · Noir"];
  const out = [];
  for (let i = 0; i < quanti; i++) {
    const a = i % 97;
    out.push({
      id: `b${i}`,
      title: `Titolo ${i}`,
      author: `Nome${a} Cognome${a}`,
      genre: generi[a % generi.length],
      saga: i % 2 ? `Saga ${a}` : "",
      sagaOrder: i % 2 ? Math.floor(i / 97) + 1 : null,
      fileType: a % 13 === 12 ? "cbz" : "epub",
    });
  }
  return out;
}

const larga = (testo, corpo) => testo.length * corpo * 0.5;

export default async function (t) {
  {
    const dorso = {id:"x", titolo:"Prima", x:12};
    const modulo = {libri:[dorso]};
    const catalogo = new Map([["x", {title:"Dopo", author:"Ada"}]]);
    t.c("il titolo cambia senza spostare il volume", aggiornaDorsi(modulo, catalogo) && dorso.titolo === "Dopo" && dorso.x === 12);
    catalogo.get("x").author = "Lia";
    t.c("il cambio autore non rigenera la texture", !aggiornaDorsi(modulo, catalogo) && dorso.autore === "Lia");
    t.c("il libro eliminato non è selezionabile", aggiornaDorsi(modulo, new Map()) && dorso.assente);
    t.c("il ripristino riattiva il libro", aggiornaDorsi(modulo, catalogo) && !dorso.assente);
  }
  // ---- i reparti: la famiglia del genere, e i fumetti a parte ------------
  {
    const r = repartiDi([
      libro("A", "Uno", "Fantasy · Epico"),
      libro("B", "Due", "Fantasy · Grimdark"),
      libro("C", "Tre", "fantasy"),
      libro("D", "Quattro", "Horror"),
      libro("E", "Cinque", ""),
      libro("F", "Sei", "Fantasy", { fileType: "cbz" }),
      libro("G", "Sette", "Avventura", { tipo: "manga" }),
    ]);
    t.eq("epico, grimdark e «fantasy» minuscolo sono un reparto solo", r.filter((x) => x.nome.toLowerCase() === "fantasy").length, 1);
    t.eq("e ci stanno tutti e tre", r.find((x) => x.nome === "Fantasy")?.quanti, 3);
    t.eq("prima i libri (i generi in ordine, poi chi non ne ha), poi fumetti e manga", r.map((x) => x.nome).join(" > "), `Fantasy > Horror > ${SENZA_GENERE} > Fumetti > Manga`);
    t.eq("un fumetto fantasy sta fra i fumetti", r.find((x) => x.nome === "Fumetti")?.quanti, 1);
  }

  // ---- gli autori: ognuno col suo nome, in ordine, la saga in fila -------
  {
    const r = repartiDi([
      libro("Last Argument of Kings", "Joe Abercrombie", "Fantasy", { saga: "First Law", sagaOrder: 3 }),
      libro("The Blade Itself", "Abercrombie, Joe", "Fantasy", { saga: "First Law", sagaOrder: 1 }),
      libro("Before They Are Hanged", "Joe Abercrombie", "Fantasy", { saga: "First Law", sagaOrder: 2 }),
      libro("Small Gods", "Terry Pratchett", "Fantasy"),
      libro("Anonimo", "", "Fantasy"),
      libro("Piranesi", "Susanna Clarke", "Fantasy"),
    ])[0];
    const nomi = r.gruppi.map((a) => a.nome);
    t.eq("un autore da un libro solo ha comunque il suo nome", nomi.includes("Terry Pratchett") && nomi.includes("Susanna Clarke"), true);
    t.eq("chi non ha autore chiude la fila", nomi[nomi.length - 1], SENZA_AUTORE);
    t.eq("gli altri in ordine alfabetico", nomi.slice(0, -1).join(" > "), [...nomi.slice(0, -1)].sort((a, b) => a.localeCompare(b, "it")).join(" > "));
    const joe = r.gruppi.filter((a) => /abercrombie/i.test(a.nome));
    t.eq("«Abercrombie, Joe» e «Joe Abercrombie» sono un autore", joe.length, 1);
    t.eq("e la sua saga sta in ordine di lettura", joe[0]?.libri.map((v) => v.libro.sagaOrder).join(""), "123");
  }

  // ---- le tre disposizioni ---------------------------------------------------
  {
    const libri = [
      libro("Before They Are Hanged", "Joe Abercrombie", "Fantasy", { saga: "The First Law", sagaOrder: 2 }),
      libro("The Blade Itself", "Joe Abercrombie", "Fantasy", { saga: "The First Law", sagaOrder: 1 }),
      libro("Red Country", "Joe Abercrombie", "Fantasy"),
      libro("The Black Company", "Glen Cook", "Fantasy", { saga: "The Black Company", sagaOrder: 1 }),
      libro("Dune", "Frank Herbert", "Fantascienza", { saga: "Dune", sagaOrder: 1 }),
      libro("Piranesi", "Susanna Clarke", ""),
      libro("Anonimo", "", ""),
      libro("Berserk v01", "", "", { saga: "Berserk", sagaOrder: 1, fileType: "cbz" }),
      libro("Watchmen", "Alan Moore", "", { fileType: "cbz" }),
      libro("Akira v01", "Katsuhiro Otomo", "", { saga: "Akira", sagaOrder: 1, tipo: "manga", fileType: "cbz" }),
    ];
    const nomiDi = (modo) => repartiDi(libri, modo).map((r) => r.nome).join(" > ");
    const targheDi = (modo, nome) => repartiDi(libri, modo).find((r) => r.nome === nome)?.gruppi.map((g) => g.nome).join(" > ");
    t.eq("tre disposizioni", MODI.map((m) => m.id).join(), "genere,autore,saga");
    t.eq("per autore: le lettere, chi non ha autore, poi fumetti e manga", nomiDi("autore"), `Autori F–S > ${SENZA_AUTORE} > Fumetti > Manga`);
    t.eq("per autore: una targa per autore, saghe in fila", targheDi("autore", "Autori F–S"), "Frank Herbert > Glen Cook > Joe Abercrombie > Susanna Clarke");
    t.eq("per saga: per tipo, e in ogni tipo le saghe poi i singoli", nomiDi("saga"), `Saghe B–F > ${LIBRI_SINGOLI} > Fumetti B > Fumetti singoli > Manga A`);
    t.eq("ogni reparto sa il suo tipo", repartiDi(libri, "saga").map((r) => r.tipo).join(), "libri,libri,fumetti,fumetti,manga");
    t.eq("per saga: una targa per saga, senza l'articolo («The Black Company» alla B)", targheDi("saga", "Saghe B–F"), "The Black Company > Dune > The First Law");
    t.eq("i libri singoli per autore, chi non ne ha in fondo", targheDi("saga", LIBRI_SINGOLI), `Joe Abercrombie > Susanna Clarke > ${SENZA_AUTORE}`);
    t.eq("fra i fumetti per saga: le serie, poi i singoli per autore", `${targheDi("saga", "Fumetti B")} / ${targheDi("saga", "Fumetti singoli")}`, "Berserk / Alan Moore");
    t.eq("i volumi della saga in ordine di lettura", repartiDi(libri, "saga")[0].gruppi.find((g) => g.nome === "The First Law")?.libri.map((v) => v.libro.sagaOrder).join(), "1,2");
    for (const m of MODI) t.eq(`${m.nome}: nessun libro perso`, repartiDi(libri, m.id).reduce((n, r) => n + r.quanti, 0), libri.length);
    t.eq("un modo sconosciuto è per genere", nomiDi("boh"), nomiDi("genere"));
    // sul ripiano il libro porta il suo autore vero, la targa la saga
    const m = riempi(repartiDi(libri, "saga"))[0];
    const bc = m.libri.find((b) => b.titolo === "The Black Company");
    t.eq("in una saga la targa è la saga", bc?.gruppo, "The Black Company");
    t.eq("ma il libro dice chi l'ha scritto", bc?.autore, "Glen Cook");
  }

  // ---- le grandi saghe hanno uno scaffale loro ------------------------------------------
  {
    const quaranta = [];
    const serie = ["The Horus Heresy", "Gaunt's Ghosts", ""];
    // l'ultimo ha per serie il nome della saga stessa: non è un'altra targa
    for (let i = 1; i <= 20; i++) quaranta.push(libro(`Volume ${i}`, "Vari", "Fantascienza", { saga: "Warhammer 40K", sagaOrder: i, series: i === 20 ? "The Warhammer 40K Series" : serie[i <= 8 ? 0 : i <= 14 ? 1 : 2] }));
    const piece = [];
    for (let i = 1; i <= SAGA_GRANDE; i++) piece.push(libro(`One Piece v${i}`, "Eiichiro Oda", "", { saga: "One Piece", sagaOrder: i, tipo: "manga", fileType: "cbz" }));
    const piccole = [
      libro("The Blade Itself", "Joe Abercrombie", "Fantasy", { saga: "The First Law", sagaOrder: 1 }),
      libro("Dune", "Frank Herbert", "", { saga: "Dune", sagaOrder: 1 }),
      libro("Akira v01", "Katsuhiro Otomo", "", { saga: "Akira", sagaOrder: 1, tipo: "manga", fileType: "cbz" }),
      libro("Piranesi", "Susanna Clarke", ""),
    ];
    const r = repartiDi([...quaranta, ...piece, ...piccole], "saga");
    t.eq(
      "in ogni tipo prima le grandi saghe, poi le altre, poi i singoli",
      r.map((x) => x.nome).join(" > "),
      `Warhammer 40K > Saghe D–F > ${LIBRI_SINGOLI} > One Piece > Manga A`
    );
    t.eq("dentro, i sotto-ripiani della Libreria, coi suoi nomi", r[0].gruppi.map((g) => g.nome).join(" > "), `The Horus Heresy > Gaunt's Ghosts > ${VOLUMI_A_SE}`);
    const libreria = disponi(quaranta, null, "saga")[0].cicli.map((c) => c.nome ?? VOLUMI_A_SE).join(" > ");
    t.eq("gli stessi della Libreria", r[0].gruppi.map((g) => g.nome).join(" > "), libreria);
    t.eq("e i volumi in fila", r[0].gruppi[0].libri.map((v) => v.libro.sagaOrder).join(), "1,2,3,4,5,6,7,8");
    t.eq("una saga sotto la soglia resta fra le altre", r.find((x) => x.nome === "Manga A")?.gruppi.map((g) => g.nome).join(), "Akira");
    const sotto = repartiDi([...quaranta.slice(0, SAGA_GRANDE - 1), ...piccole], "saga");
    t.c("sotto la soglia nessuno scaffale suo", !sotto.some((x) => x.nome === "Warhammer 40K"), sotto.map((x) => x.nome).join(" > "));
    t.c("e per genere niente scaffali dedicati", !repartiDi([...quaranta, ...piccole], "genere").some((x) => x.nome === "Warhammer 40K"), "");
    t.eq("nessun libro perso", r.reduce((n, x) => n + x.quanti, 0), quaranta.length + piece.length + piccole.length);
  }

  // ---- i capitoli della guida, come in Libreria ------------------------------------
  {
    const titoli = ["Horus Rising", "False Gods", "Galaxy in Flames", "The Flight of the Eisenstein", "Fulgrim", "Descent of Angels", "Legion", "Mechanicum", "Tales of Heresy", "Fallen Angels", "A Thousand Sons", "The First Heretic", "Prospero Burns", "Age of Darkness", "Know No Fear"];
    const eresia = titoli.map((x, i) => libro(x, "", "Fantascienza", { saga: "Warhammer 40K", sagaOrder: i + 1, series: "The Horus Heresy" }));
    const r = repartiDi(eresia, "saga");
    const targhe = r[0]?.gruppi.map((g) => g.nome) || [];
    t.c("la serie che si chiama come la saga lascia salire i capitoli", targhe.some((x) => /^Part 1/.test(x)) && targhe.some((x) => /^Part 7/.test(x)), targhe.join(" > "));
    t.c("e chi un capitolo non ce l'ha sta «fuori dal percorso», in fondo", targhe[targhe.length - 1] === FUORI_PERCORSO, targhe.join(" > "));
    const parti = r[0]?.gruppi.map((g) => g.nome).filter((x) => /^Part/.test(x)).map((x) => Number(x.match(/\d+/)[0]));
    t.eq("i capitoli nell'ordine della guida", parti.join(), [...parti].sort((a, b) => a - b).join());
    t.c("l'indice tiene le serie, non i capitoli", (pianta(eresia, "saga", STANZA.libri).indice[0]?.serie || []).every((x) => !/^Part/.test(x.nome)), "");
  }

  // ---- ogni tipo nelle sue corsie, e la mappa ------------------------------------
  {
    const molti = [];
    for (let i = 1; i <= 30; i++) molti.push(libro(`Romanzo ${i}`, `Autore ${i}`, "Fantasy", { saga: `Saga ${String.fromCharCode(65 + (i % 20))}`, sagaOrder: i }));
    // tanti volumi: le serie proseguono su più ripiani, con la targa ripetuta
    for (let i = 1; i <= 120; i++) molti.push(libro(`Kingdom v${i}`, "Yasuhisa Hara", "", { saga: "Kingdom", sagaOrder: i, series: i <= 60 ? "Prima parte" : "Seconda parte", tipo: "manga", fileType: "cbz" }));
    for (let i = 1; i <= 16; i++) molti.push(libro(`One Piece v${i}`, "Eiichiro Oda", "", { saga: "One Piece", sagaOrder: i, tipo: "manga", fileType: "cbz" }));
    molti.push(libro("Watchmen", "Alan Moore", "", { fileType: "cbz" }));
    const p = pianta(molti, "saga", STANZA.libri);
    const pm = pianta(molti, "saga", STANZA.manga);
    const pf = pianta(molti, "saga", STANZA.fumetti);
    t.eq("ogni tipo nella sua stanza: i Libri, i Fumetti, i Manga", [p, pf, pm].map((q) => q.sezioni.map((z) => z.nome).join()).join(" / "), "Libri / Fumetti / Manga");
    t.c("e una stanza tiene il suo tipo solo", [[p, "libri"], [pf, "fumetti"], [pm, "manga"]].every(([q, tipo]) => q.moduli.every((m) => !m.tipo || m.tipo === tipo)), "");
    const kingdom = pm.indice.find((r) => r.nome === "Kingdom");
    t.eq("una grande saga porta alle sue serie", kingdom?.serie.map((x) => x.nome).join(), "Prima parte,Seconda parte");
    t.eq("una grande saga senza serie è una voce sola", pm.indice.find((r) => r.nome === "One Piece")?.serie.length, 0);
    t.c("e le altre voci non hanno serie", pm.indice.filter((r) => r.nome !== "Kingdom").every((r) => !r.serie.length), "");
    t.c("ognuna al modulo della sua prima targa", kingdom?.serie.every((x) => pm.moduli[x.modulo].targhe.some((g) => g.serie === x.nome)), "");
    t.c("nella stanza dei Manga la pastiglia non ripete il tipo", !pm.moduli[kingdom.modulo].dove.startsWith("Manga · "), pm.moduli[kingdom.modulo].dove);
    t.c("né sulla pastiglia della sala dei Libri", p.moduli.filter((m) => m.reparto).every((m) => m.dove === m.reparto), "");
    t.c("né sulle insegne", p.insegne.length > 0 && p.insegne.every((i) => i.zona === null), "");
    t.eq("i conti tornano, stanza per stanza", [p, pf, pm].reduce((n, q) => n + q.indice.reduce((k, r) => k + r.quanti, 0), 0), molti.length);
  }

  // ---- il cartiglio: i reparti dello scaffale, su una riga o su due ---------
  {
    const misura = (testo, corpo) => testo.length * corpo * 0.5;
    t.eq("un nome solo su una riga, grande", JSON.stringify(righeDelCartiglio(["Malazan"], 600, misura)), JSON.stringify({ corpo: 60, righe: ["Malazan"] }));
    const due = righeDelCartiglio(["Malazan Universe", "The Realm of the Elderlings"], 600, misura);
    t.eq("due nomi lunghi vanno su due righe", due.righe.join("|"), "Malazan Universe|The Realm of the Elderlings");
    t.c("e ogni riga entra", due.righe.every((r) => misura(r, due.corpo) <= 600) && due.corpo > CORPO_MIN_CARTIGLIO, String(due.corpo));
    const corti = righeDelCartiglio(["Dune", "Hyperion"], 600, misura);
    t.eq("due nomi corti stanno su una riga", corti.righe.join("|"), "Dune · Hyperion");
    const tre = righeDelCartiglio(["Alfa Beta Gamma", "Delta", "Epsilon Zeta Eta Theta"], 400, misura);
    t.eq("tre nomi: la divisione più pari", tre.righe.join("|"), "Alfa Beta Gamma · Delta|Epsilon Zeta Eta Theta");
    const lungo = righeDelCartiglio(["Un nome lunghissimo che non entra in nessun modo nel cartiglio dello scaffale"], 300, misura);
    t.c("quel che non entra si accorcia coi puntini", lungo.corpo === CORPO_MIN_CARTIGLIO && lungo.righe[0].endsWith("…") && misura(lungo.righe[0], lungo.corpo) <= 300, lungo.righe[0]);
    t.eq("niente reparti, niente scritta", righeDelCartiglio([], 300, misura).righe.length, 0);
  }

  // ---- la targa d'ottone di ogni saga, dove comincia ---------------------
  {
    // un albo è il libro più alto: anche lui ci passa sotto
    const libri = [];
    for (let i = 1; i <= 150; i++) libri.push({ id: `h${i}`, title: `Hellboy ${i}`, author: "Mike Mignola", saga: "Hellboy", sagaOrder: i, fileType: "cbz" });
    for (let i = 1; i <= 150; i++) libri.push({ id: `b${i}`, title: `Bprd ${i}`, author: "Mike Mignola", saga: "B.P.R.D.", sagaOrder: i, fileType: "cbz" });
    for (let i = 1; i <= 30; i++) libri.push({ id: `m${i}`, title: `Malazan ${i}`, author: "Steven Erikson", saga: "Malazan", sagaOrder: i });
    const p = pianta(libri, "saga", STANZA.fumetti);
    const pieni = p.moduli.filter((m) => m.reparti.length);
    const targhe = pieni.flatMap((m) => targheDelleSaghe(m).map((t) => ({ m, t })));
    t.eq("una targa per ogni reparto di ogni scaffale", targhe.length, pieni.reduce((n, m) => n + m.reparti.length, 0));
    const coperti = targhe.filter(({ m, t }) => m.libri.some((b) => b.ripiano === t.ripiano && quotaRipiano(b.ripiano) + b.alto > t.y0 - 1e-9));
    t.eq("la targa sta sopra i libri del suo ripiano", coperti.length, 0);
    const nellAsse = targhe.filter(({ t }) => t.y1 > quotaRipiano(t.ripiano) + SCAFFALE.passo - SCAFFALE.asse + 1e-9);
    t.eq("e sotto l'asse di sopra", nellAsse.length, 0);
    t.c("sul ripiano dove il reparto comincia", targhe.every(({ m, t }) => {
      const r = m.reparti.find((x) => x.ripiano === t.ripiano);
      return r && Math.min(...m.libri.filter((b) => b.reparto === r.nome).map((b) => b.ripiano)) === t.ripiano;
    }), "");
    // su uno scaffale che continua il reparto, lo stesso nome e niente «segue»
    const [seguita] = targheDelleSaghe({ reparti: [{ nome: "Malazan Universe", ripiano: 0, seguito: true }] });
    t.c("su uno scaffale che continua la targa dice lo stesso nome, senza «segue»", seguita.nome === "Malazan Universe" && !/segue/i.test(Object.values(seguita).join(" ")) && targhe.every(({ m, t }) => t.nome === m.reparti.find((x) => x.ripiano === t.ripiano).nome && !/segue/i.test(Object.values(t).join(" "))), "");

    // le targhette delle serie: sotto i volumi del gruppo, larghe quanto
    // loro, e mai addosso alla targa della saga del ripiano di sotto
    const targhette = pieni.flatMap((m) => targhetteDi(m).map((x) => ({ m, x })));
    // niente due volte lo stesso nome: dove la targa della saga lo dice gia',
    // la targhetta uguale non c'e'; sui ripiani dopo resta, unica scritta
    const stessoNome = (m, g) => m.reparti.some((r) => r.ripiano === g.ripiano && nucleoSerie(r.nome) === nucleoSerie(g.nome));
    t.c("una targhetta per serie e ripiano", targhette.length === pieni.reduce((n, m) => n + m.targhe.filter((g) => g.largo >= 0.07 && !stessoNome(m, g)).length, 0) && targhette.length > 3, `${targhette.length}`);
    t.eq("mai lo stesso nome sopra e sotto gli stessi volumi", targhette.filter(({ m, x }) => stessoNome(m, x)).length, 0);
    t.c("sui ripiani dopo il primo la saga ha la sua targhetta", targhette.some(({ m, x }) => x.nome === "Hellboy" && !m.reparti.some((r) => r.ripiano === x.ripiano)), "");
    const dueNomi = targhetteDi({ reparti: [{ nome: "Warhammer 40K", ripiano: 0, n: 0 }], targhe: [{ ripiano: 0, x: 0, largo: 0.3, nome: "Gaunt's Ghosts" }] });
    t.eq("una serie con un altro nome sotto la sua saga resta", dueNomi.length, 1);
    t.c("larga quanto i volumi della serie", targhette.every(({ m, x }) => {
      const suoi = m.libri.filter((b) => b.ripiano === x.ripiano && b.gruppo === x.nome && SCAFFALE.fianco + b.x >= x.x0 - 1e-9 && SCAFFALE.fianco + b.x + b.spesso <= x.x1 + 1e-9);
      return suoi.length && Math.abs(SCAFFALE.fianco + suoi[0].x - x.x0) < 1e-9;
    }), "");
    const addosso = targhette.filter(({ m, x }) => targheDelleSaghe(m).some((g) => g.ripiano === x.ripiano + 1 && g.y1 > x.y0 - 1e-9));
    t.eq("mai addosso alla targa del ripiano di sotto", addosso.length, 0);
    t.c("e appena sopra l'asse, davanti al piede dei dorsi", targhette.every(({ x }) => x.y1 > quotaRipiano(x.ripiano) && x.y1 - quotaRipiano(x.ripiano) < 0.01), "");
    t.c("le serie non sono autori", targhette.every(({ x }) => !x.autore), "");
    const perAutore = pianta(libri, "autore", STANZA.libri).moduli.flatMap((m) => targhetteDi(m));
    t.c("per autore la targhetta sa che è un autore (il cognome vale solo per lui)", perAutore.some((x) => x.autore && x.nome === "Steven Erikson"), "");
    t.c("una serie larga meno di un dito resta senza", targhetteDi({ targhe: [{ ripiano: 0, x: 0, largo: 0.05, nome: "x" }] }).length === 0, "");

    const misura = (testo, corpo) => testo.length * corpo * 0.6;
    const corta = scrittaDellaTarga("Gaunt's Ghosts", 900, 47, misura);
    t.eq("in maiuscolo", corta.testo, "GAUNT'S GHOSTS");
    t.eq("grande quanto la targa lascia", corta.corpo, Math.floor(47 * 0.62));
    const lunga = scrittaDellaTarga("The Realm of the Elderlings and Something Else", 600, 47, misura);
    t.c("una lunga scende finché entra", lunga.corpo < 29 && lunga.corpo >= CORPO_MIN_TARGA && misura(lunga.testo, lunga.corpo) <= 600 && misura(lunga.testo, lunga.corpo + 1) > 600, String(lunga.corpo));
    const troppo = scrittaDellaTarga("x".repeat(200), 300, 47, misura);
    t.c("quel che non entra mai si accorcia coi puntini", troppo.corpo === CORPO_MIN_TARGA && troppo.testo.endsWith("…") && misura(troppo.testo, troppo.corpo) <= 300, troppo.testo.length);
    t.eq("niente nome, niente scritta", scrittaDellaTarga("", 300, 47, misura).corpo, 0);
  }

  // ---- l'etichetta di quel che si punta: i nomi interi -------------------
  {
    const libro = { titolo: "Forge of Darkness", autore: "Steven Erikson", gruppo: "The Kharkanas Trilogy" };
    t.eq("un libro dice titolo, autore e la sua serie intera", JSON.stringify(etichettaDelPuntato({ libro })), JSON.stringify({ titolo: "Forge of Darkness", righe: ["Steven Erikson", "The Kharkanas Trilogy"] }));
    t.eq("ma non l'autore due volte (per autore il gruppo è lui)", etichettaDelPuntato({ libro: { ...libro, gruppo: "steven erikson " } }).righe.join("|"), "Steven Erikson");
    t.eq("né il titolo due volte", etichettaDelPuntato({ libro: { ...libro, gruppo: "Forge of Darkness" } }).righe.join("|"), "Steven Erikson");
    t.eq("senza titolo lo dice", etichettaDelPuntato({ libro: { autore: "X" } }).titolo, "Senza titolo");
    t.eq("una targhetta puntata dice il nome intero", JSON.stringify(etichettaDelPuntato({ targa: { nome: "The Kharkanas Trilogy", cosa: COSA_TARGA.serie } })), JSON.stringify({ titolo: "The Kharkanas Trilogy", righe: ["Serie"] }));
    t.eq("niente puntato, niente etichetta", etichettaDelPuntato(null), null);
  }

  // ---- la stanza di Warhammer: 40K a sinistra, Fantasy a destra ---------
  {
    const W = (id, title, author, extra = {}) => ({ id, title, author, fileType: "epub", ...extra });
    const eresia = ["Horus Rising", "False Gods", "Galaxy in Flames"].map((t, i) => W(`h${i}`, t, "Dan Abnett", { saga: "Warhammer 40K", series: "The Horus Heresy", sagaOrder: i + 1 }));
    const fantasmi = [];
    for (let i = 1; i <= 40; i++) fantasmi.push(W(`g${i}`, `Ghosts ${i}`, "Dan Abnett", { saga: "Warhammer 40K", series: "Gaunt's Ghosts", sagaOrder: i }));
    const solo40k = W("s1", "Helsreach", "Aaron Dembski-Bowden", { saga: "Warhammer 40K" });
    const gotrek = [1, 2, 3].map((i) => W(`f${i}`, `Gotrek ${i}`, "William King", { saga: "Warhammer Fantasy", series: "Gotrek & Felix", sagaOrder: i }));
    const sigmar = W("a1", "Realmgate Wars", "Josh Reynolds", { saga: "Age of Sigmar" });
    const altro = W("x1", "The Name of the Wind", "Patrick Rothfuss", { saga: "Kingkiller" });
    const tutti = [...eresia, ...fantasmi, solo40k, ...gotrek, sigmar, altro];

    t.eq("l'Eresia è del 40K", latoWarhammer(eresia[0]), "40k");
    t.eq("anche senza la saga scritta, dal titolo", latoWarhammer(W("y", "Horus Rising", "Dan Abnett")), "40k");
    t.eq("Gotrek è del Fantasy, anche se «Warhammer»", latoWarhammer(gotrek[0]), "fantasy");
    t.eq("Age of Sigmar pure", latoWarhammer(sigmar), "fantasy");
    t.eq("un libro qualunque no", latoWarhammer(altro), null);

    const kingdom = { id: "kg1", title: "Kingdom v1", author: "Yasuhisa Hara", saga: "Kingdom", tipo: "manga", fileType: "cbz" };
    const grande = pianta([...tutti, kingdom], "saga", STANZA.libri);
    const mangaQui = pianta([...tutti, kingdom], "saga", STANZA.manga);
    t.eq("nella sala grande i libri di Warhammer non ci sono più", grande.moduli.flatMap((m) => m.libri.map((b) => b.id)).join(), "x1");
    // LA ROTONDA D'INGRESSO (il lettore: «una grossa sala circolare e poi 4
    // porte per Warhammer, Manga, Libri, Fumetti»)
    const ro = pianta([...tutti, kingdom], "saga");
    t.eq("la rotonda ha le quattro porte: i Libri di fronte, i Manga a destra, i Fumetti alle spalle, Warhammer a sinistra", ro.porte.map((x) => `${x.verso}${Math.sign(x.x)}${Math.sign(x.z)}`).join(), "libri0-1,manga10,fumetti01,warhammer-10");
    t.eq("e le ha sempre, anche senza libri", pianta([], "saga").porte.length, 4);
    t.c("nessuno scaffale nella rotonda, e tutti i libri contati", ro.moduli.length === 0 && ro.libri === tutti.length + 1, `${ro.libri}`);
    t.c("al centro l'albero dei libri, e attorno i leggii della biblioteca", ro.arredi[0].tipo === "albero" && ro.arredi[0].x === 0 && ro.arredi[0].z === 0 && ro.arredi.filter((a) => a.tipo === "leggio").length === 3, "");
    t.c("si parte di fronte all'albero, voltati verso la porta dei Libri", ro.partenza.z > ALBERO.raggio && ro.partenza.x === 0 && ro.partenza.verso === 0, JSON.stringify(ro.partenza));
    // il muro tondo non si passa, e l'albero nemmeno
    let fuoriDalTondo = { ...ro.partenza };
    for (let i = 0; i < 400; i++) fuoriDalTondo = muovi(fuoriDalTondo, 0.04, 0.04, ro);
    t.c("il muro tondo non si attraversa", Math.hypot(fuoriDalTondo.x, fuoriDalTondo.z) <= RAGGIO_ROTONDA - RAGGIO + 1e-9, JSON.stringify(fuoriDalTondo));
    let versoAlbero = { ...ro.partenza };
    for (let i = 0; i < 400; i++) versoAlbero = muovi(versoAlbero, 0, -0.04, ro);
    t.c("e l'albero nemmeno", versoAlbero.z >= ALBERO.raggio + RAGGIO - 1e-9, JSON.stringify(versoAlbero));
    // quelli dell'entrata di ogni stanza stanno contro il muro, gli altri lontani
    t.c("gli arredi della rotonda stanno dentro il muro tondo", ro.arredi.every((a) => Math.hypot(a.x, a.z) + Math.hypot(a.mezzo, a.lungo || a.mezzo) < RAGGIO_ROTONDA - (a.porta ? 0 : 0.5)), "");
    const tocchi = ro.ostacoli.filter((a, i) => ro.ostacoli.some((b, j) => j > i && a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1));
    t.eq("e non si toccano fra loro", tocchi.map((a) => a.arredo).join(), "");
    for (const x of ro.porte) {
      const davanti = ro.arredi.filter((a) => {
        // la distanza dell'arredo dal passaggio della porta, due metri verso il centro
        const lungo = -((a.x - x.x) * x.nx + (a.z - x.z) * x.nz);
        const accanto = Math.abs((a.x - x.x) * x.nz - (a.z - x.z) * x.nx);
        return lungo > -a.mezzo && lungo < 2 + a.mezzo && accanto < x.largo / 2 + (a.lungo || a.mezzo);
      });
      t.eq(`nella rotonda davanti alla porta ${x.verso}, per due metri, niente arredi`, davanti.map((a) => a.tipo).join(), "");
    }
    t.eq("e la sala grande li tiene tutti", pianta([altro], "saga", STANZA.libri).libri, 1);

    const wh = pianta(tutti, "saga", STANZA.warhammer);
    const messi = wh.moduli.flatMap((m) => m.libri.map((b) => b.id));
    t.eq("nella stanza tutti i libri di Warhammer, una volta", messi.length + "|" + new Set(messi).size, `${tutti.length - 1}|${tutti.length - 1}`);
    t.c("il 40K negli scaffali di sinistra", wh.moduli.filter((m) => m.tipo === "40k").every((m) => m.lato < 0) && wh.moduli.some((m) => m.tipo === "40k"), "");
    t.c("il Fantasy in quelli di destra", wh.moduli.filter((m) => m.tipo === "fantasy").every((m) => m.lato > 0) && wh.moduli.some((m) => m.tipo === "fantasy"), "");
    t.eq("le due metà, coi loro nomi", wh.sezioni.map((x) => `${x.nome} ${x.dove}`).join("|"), LATI_WARHAMMER.map((l) => `${l.nome} ${l.dove}`).join("|"));
    const nomi = wh.indice.map((r) => r.nome);
    t.c("per serie: ogni serie un reparto", nomi.includes("The Horus Heresy") && nomi.includes("Gaunt's Ghosts") && nomi.includes("Gotrek & Felix"), nomi.join("|"));
    t.c("e i romanzi a sé in fondo al loro lato", nomi.indexOf(ROMANZI_A_SE) > nomi.indexOf("Gaunt's Ghosts") && nomi.indexOf(ROMANZI_A_SE) < nomi.indexOf("Gotrek & Felix"), nomi.join("|"));
    const her = wh.indice.find((r) => r.nome === "The Horus Heresy");
    const targheEresia = wh.moduli.flatMap((m) => m.targhe.filter((g) => g.n === wh.moduli[her.modulo].reparti.find((r) => r.nome === her.nome)?.n).map((g) => g.nome));
    t.c("l'Eresia ha le sue parti sulle targhette", targheEresia.some((n) => /^Part 1/.test(n)), targheEresia.join("|"));
    t.c("e la mappa porta alle parti", her.serie.some((x) => /^Part 1/.test(x.nome)), her.serie.map((x) => x.nome).join("|"));
    t.c("la pastiglia dice il lato", wh.moduli.filter((m) => m.reparto).every((m) => m.dove.startsWith(m.tipo === "40k" ? "40K · " : "Fantasy · ")), "");
    t.eq("la porta riporta alla biblioteca", wh.porte.map((x) => x.verso).join(), STANZA.biblioteca);
    const arrivo = wh.arrivi.biblioteca;
    t.c("chi arriva sta davanti alla porta, voltato verso la stanza", arrivo.x === wh.porte[0].x && arrivo.z < wh.porte[0].z - 0.5 && arrivo.verso === 0, JSON.stringify(arrivo));
    t.c("e non la tocca appena entrato", portaToccata(arrivo, wh) === null, "");
    for (const [chi, q] of [["nella stanza", wh], ["nella sala dei Libri", grande], ["nella stanza dei Manga", mangaQui]]) {
      for (const x of q.porte) {
        const davanti = q.arredi.filter((a) => Math.abs(a.x - x.x) < x.largo / 2 + a.mezzo && a.z + (a.lungo || a.mezzo) > x.z - 2);
        t.eq(`${chi} davanti alla porta ${x.verso}, per due metri, niente arredi`, davanti.map((a) => a.tipo).join(), "");
      }
    }
    t.c("nella stanza di Warhammer niente mappamondi", wh.arredi.some((a) => a.tipo === "colori") && !wh.arredi.some((a) => a.tipo === "mappamondo"), "");

    // la porta: chi spinge contro il muro davanti a lei la attraversa
    const soglia = { x: wh.porte[0].x, z: wh.porte[0].z - RAGGIO - 0.01, y: 0 };
    t.eq("spingendo contro la porta la si attraversa", portaToccata(soglia, wh)?.verso, STANZA.biblioteca);
    t.eq("accanto alla porta no", portaToccata({ ...soglia, x: soglia.x + PORTA.largo }, wh), null);
    t.eq("un passo prima no", portaToccata({ ...soglia, z: soglia.z - 0.3 }, wh), null);
    let { x, z } = arrivo;
    for (let i = 0; i < 40; i++) ({ x, z } = muovi({ x, z }, 0, 0.05, wh));
    t.eq("e ci si arriva camminando", portaToccata({ x, z }, wh)?.verso, STANZA.biblioteca);
    // anche nella sala grande, dove accanto c'è il mappamondo, e dalla
    // stanza dei Manga, fra le lanterne di pietra e il portale
    const cammini = [...ro.porte.map((x) => [ro, x.verso, x.verso]), [grande, STANZA.biblioteca, STANZA.biblioteca], [mangaQui, STANZA.biblioteca, STANZA.biblioteca]];
    for (const [q, verso, torna] of cammini) {
      let a = { ...q.arrivi[verso] };
      const x = q.porte.find((d) => d.verso === verso);
      t.c(`${q.stanza} da ${verso}: chi arriva non tocca la porta`, portaToccata(a, q) === null, "");
      t.vicino(`${q.stanza} da ${verso}: e guarda dentro la stanza`, Math.cos(a.verso) * -x.nz + Math.sin(a.verso) * -x.nx, -1, 1e-9);
      for (let i = 0; i < 40; i++) a = { ...a, ...muovi(a, x.nx * 0.05, x.nz * 0.05, q) };
      t.eq(`${q.stanza} da ${verso}: e ci torna camminando`, portaToccata(a, q)?.verso, torna);
    }

    // un lato solo: tutti gli scaffali per lui
    const soloQuaranta = pianta([...eresia, ...fantasmi], "saga", STANZA.warhammer);
    t.c("col solo 40K la metà Fantasy c'è lo stesso, vuota", soloQuaranta.sezioni.length === 2 && soloQuaranta.sezioni[1].vuota && !soloQuaranta.sezioni[0].vuota, JSON.stringify(soloQuaranta.sezioni));
    t.c("e la pastiglia dice il lato", soloQuaranta.moduli.filter((m) => m.reparto).every((m) => m.dove.startsWith("40K · ")), "");
    const tanti = [];
    for (let i = 1; i <= 900; i++) tanti.push(W(`t${i}`, `Space Marine ${i}`, "Autore", { saga: "Warhammer 40K", series: `Serie ${i % 30}`, sagaOrder: i }));
    const pieno = pianta(tanti, "saga", STANZA.warhammer);
    t.c("anche se sono tanti, il 40K resta a sinistra: la stanza si allunga", pieno.moduli.filter((m) => m.reparto).every((m) => m.lato < 0) && pieno.libri === tanti.length, `${pieno.libri}`);
  }

  // ---- i decori dei muri: nessuno ne tocca un altro ---------------------
  {
    const W = (id, title, extra = {}) => ({ id, title, author: "Dan Abnett", fileType: "epub", saga: "Warhammer 40K", ...extra });
    const libri = [W("a", "Horus Rising"), { id: "x", title: "Mort", author: "Terry Pratchett", fileType: "epub" }];
    const stanze = [
      ["la sala grande", pianta([...libri, { id: "c", title: "Hellboy 1", saga: "Hellboy", fileType: "cbz" }, { id: "m", title: "Kingdom v1", saga: "Kingdom", tipo: "manga", fileType: "cbz" }], "saga", STANZA.libri)],
      ["la stanza di Warhammer", pianta(libri, "saga", STANZA.warhammer)],
      ["la stanza dei Manga", pianta([...libri, { id: "m", title: "Kingdom v1", saga: "Kingdom", tipo: "manga", fileType: "cbz" }], "saga", STANZA.manga)],
    ];
    for (const [chi, q] of stanze) {
      t.eq(`${chi}: nessun decoro ne tocca un altro`, decoriSovrapposti(q.decori).map(([a, b]) => `${a.cosa}/${b.cosa}`).join(), "");
      // né gli scaffali col dorso sul muro
      const muri = new Set(q.ingombri);
      t.eq(`${chi}: nessun decoro tocca uno scaffale`, decoriSovrapposti([...q.ingombri, ...q.decori]).filter(([a, b]) => !(muri.has(a) && muri.has(b))).map(([a, b]) => `${a.cosa}/${b.cosa}`).join(), "");
      // sui muri di lato `x` corre lungo il muro, da z0 a z1
      const lungo = (d) => (d.muro === "sinistra" || d.muro === "destra" ? [q.confini.z0, q.confini.z1] : [q.confini.x0, q.confini.x1]);
      const fuori = q.decori.filter((d) => d.y - d.h / 2 < 0 || d.y + d.h / 2 > q.soffitto || d.x - d.w / 2 < lungo(d)[0] || d.x + d.w / 2 > lungo(d)[1]);
      t.eq(`${chi}: tutti dentro il muro`, fuori.map((d) => d.cosa).join(), "");
      t.c(`${chi}: la porta sta dove la pianta la apre`, q.porte.every((x) => q.decori.some((d) => d.cosa === "porta" && d.x === x.x && d.muro === "ingresso")), "");
    }
    const [, grande3] = stanze[0];
    const [, wh] = stanze[1];
    const [, mg] = stanze[2];
    t.c("nella stanza dei Manga la finestra in fondo, e sopra l'emblema", mg.decori.find((d) => d.cosa === "emblema")?.y > mg.decori.find((d) => d.cosa === "finestra")?.y, mg.decori.map((d) => d.cosa).join());
    t.c("e le pareti tappezzate come nella stanza di Warhammer", ["sinistra", "destra", "fondo", "ingresso"].every((m) => mg.decori.some((d) => d.cosa === "poster" && d.muro === m)), "");
    t.c("e niente icona dell'app", !mg.decori.some((d) => d.cosa === "ritratto"), "");
    t.c("nella stanza di Warhammer il divisorio in fondo, con l'insegna e l'emblema di ogni metà", wh.decori.some((d) => d.cosa === "divisorio") && [-1, 1].every((l) => wh.decori.some((d) => d.cosa === "insegna" && d.lato === l) && wh.decori.some((d) => d.cosa === "emblema" && d.lato === l)), wh.decori.map((d) => d.cosa).join());
    t.c("e l'emblema sopra l'insegna", [-1, 1].every((l) => wh.decori.find((d) => d.cosa === "emblema" && d.lato === l).y > wh.decori.find((d) => d.cosa === "insegna" && d.lato === l).y), "");
    const ro = pianta(libri, "saga");
    t.c("l'icona dell'app sta nella rotonda, non nelle stanze", ro.decori.some((d) => d.cosa === "ritratto") && [grande3, wh, mg].every((q) => !q.decori.some((d) => d.cosa === "ritratto")), "");
    t.eq("nella rotonda nessun decoro ne tocca un altro", decoriSovrapposti(ro.decori).map(([a, b]) => `${a.cosa}/${b.cosa}`).join(), "");
    t.c("dall'arco si torna al punto del muro, voltati verso il centro", ro.porte.every((x) => {
      const q = posaSullArco(arcoDi(x.x, x.z), 0);
      return Math.abs(q.x - x.x) < 1e-9 && Math.abs(q.z - x.z) < 1e-9 && Math.abs(Math.sin(q.ry) + x.nx) < 1e-9 && Math.abs(Math.cos(q.ry) + x.nz) < 1e-9;
    }), "");
    t.eq("sopra ogni porta il nome della sua stanza", ro.porte.map((x) => ro.decori.find((d) => d.cosa === "insegna" && Math.abs(d.x - arcoDi(x.x, x.z)) < 1e-9 && d.y > ro.decori.find((e) => e.cosa === "porta" && e.verso === x.verso).y)?.nome).join(), ro.porte.map((x) => NOMI_DELLE_STANZE[x.verso]).join());
    // LO ZOCCOLO SI FERMA ALLE PORTE (il lettore: «le porte le lascerei libere
    // senza la striscia sotto»): nessun pezzo passa davanti a una porta, e fra
    // una porta e l'altra c'e'
    {
      const giro = 2 * Math.PI * RAGGIO_ROTONDA;
      const dentro = (s, z) => [s, s + giro].some((x) => x > z.da && x < z.a);
      const coperte = ro.porte.filter((x) => ro.zoccolo.some((z) => [-0.5, 0, 0.5].some((k) => dentro(arcoDi(x.x, x.z) + k * x.largo, z))));
      t.eq("lo zoccolo non passa davanti a nessuna porta", coperte.map((x) => x.verso).join(), "");
      t.eq("un pezzo di zoccolo fra una porta e l'altra", ro.zoccolo.length, ro.porte.length);
      const lungo = ro.zoccolo.reduce((n, z) => n + z.a - z.da, 0);
      t.c("e lo zoccolo gira quasi tutto il muro", lungo > giro * 0.8 && ro.zoccolo.every((z) => z.a > z.da), `${lungo.toFixed(1)} di ${giro.toFixed(1)}`);
    }
    // e in ogni stanza il nome sopra la porta che porta via
    for (const st of [STANZA.libri, STANZA.fumetti, STANZA.manga, STANZA.warhammer]) {
      const q = pianta([], "saga", st);
      const nomi = q.porte.map((x) => {
        const porta = q.decori.find((d) => d.cosa === "porta" && d.verso === x.verso);
        return q.decori.find((d) => d.cosa === "insegna" && d.nome && Math.abs(d.x - porta.x) < 1e-9 && d.y - d.h / 2 >= porta.y + porta.h / 2)?.nome;
      });
      t.eq(`${st}: sopra la porta il nome della stanza dove porta`, nomi.join(), q.porte.map((x) => NOMI_DELLE_STANZE[x.verso]).join());
    }
    t.c("e ogni porta ha il suo arco sul muro tondo", ro.porte.every((x) => ro.decori.some((d) => d.cosa === "porta" && d.muro === "giro" && d.verso === x.verso && Math.abs(d.x - arcoDi(x.x, x.z)) < 1e-9)), "");
    t.c("tutti dentro il muro tondo, sotto la cupola, e nessuno a cavallo di dove l'arco ricomincia", ro.decori.every((d) => d.y - d.h / 2 >= 0 && d.y + d.h / 2 <= ro.soffitto && d.x - d.w / 2 >= 0 && d.x + d.w / 2 <= 2 * Math.PI * RAGGIO_ROTONDA), ro.decori.map((d) => `${d.cosa} ${d.x.toFixed(2)}`).join(" | "));
    t.c("niente finestra dietro il divisorio", !wh.decori.some((d) => d.cosa === "finestra"), "");
    // i quadri della stanza (il lettore: «io tappezzerei le pareti»)
    const quadri = (muro) => wh.decori.filter((d) => d.cosa === "poster" && d.muro === muro);
    t.c("quadri su ogni muro della stanza di Warhammer, e uguali per le due metà", ["sinistra", "destra", "fondo", "ingresso"].every((m) => quadri(m).length) && quadri("sinistra").length === quadri("destra").length && quadri("sinistra").length >= 3, wh.decori.filter((d) => d.cosa === "poster").map((d) => d.muro).join());
    t.c("ogni quadro è della metà del suo muro", wh.decori.filter((d) => d.cosa === "poster").every((d) => (d.muro === "sinistra" ? d.lato < 0 : d.muro === "destra" ? d.lato > 0 : Math.sign(d.x) === d.lato)), "");
    t.c("due file di quadri sui muri lunghi (le pareti tappezzate)", new Set(quadri("sinistra").map((d) => d.y)).size === 2, quadri("sinistra").map((d) => d.y).join());
    t.c("anche la sala dei Libri ha le pareti tappezzate", ["sinistra", "destra", "fondo", "ingresso"].every((m) => grande3.decori.some((d) => d.cosa === "poster" && d.muro === m)), "");
    // in fondo alla navata il camino del vecchio mago, e sopra l'emblema
    const camino = grande3.decori.find((d) => d.cosa === "camino");
    t.c("in fondo alla sala dei Libri il camino al posto della finestra", camino && camino.muro === "fondo" && camino.x === 0 && camino.y - camino.h / 2 === 0 && !grande3.decori.some((d) => d.cosa === "finestra"), grande3.decori.filter((d) => d.muro === "fondo").map((d) => d.cosa).join());
    t.c("e l'emblema sopra il camino", !!camino && grande3.decori.find((d) => d.cosa === "emblema")?.y - 0.65 > camino.y + camino.h / 2, "");
    // nella fumetteria l'insegna al neon, e i quadri anche lì
    const fu = pianta(Array.from({ length: 30 }, (_, i) => ({ id: `hb${i}`, title: `Hellboy ${i + 1}`, author: "Mike Mignola", saga: "Hellboy", sagaOrder: i + 1, tipo: "fumetti", fileType: "cbz" })), "saga", STANZA.fumetti);
    const neon = fu.decori.find((d) => d.cosa === "neon");
    t.c("in fondo alla fumetteria l'insegna al neon, sotto l'emblema", neon?.muro === "fondo" && fu.decori.find((d) => d.cosa === "emblema")?.y > neon.y && !fu.decori.some((d) => d.cosa === "finestra" || d.cosa === "camino"), fu.decori.filter((d) => d.muro === "fondo").map((d) => d.cosa).join());
    t.c("e le pareti tappezzate", ["sinistra", "destra", "fondo", "ingresso"].every((m) => fu.decori.some((d) => d.cosa === "poster" && d.muro === m)), "");
    t.eq("e i decori della fumetteria non si toccano", decoriSovrapposti([...fu.ingombri, ...fu.decori]).filter(([a, b]) => !(fu.ingombri.includes(a) && fu.ingombri.includes(b))).map(([a, b]) => `${a.cosa}/${b.cosa}`).join(), "");
    // un quadro largo quanto la corsia toccherebbe i fianchi delle file, da tutt'e due i lati
    const largo = (muro) => ({ muro, cosa: "prova", x: (wh.file[0] + wh.file[1]) / 2, y: 2.4, w: CORSIA, h: 1.6 });
    t.c("i fianchi delle file contro i muri di lato sono ingombri", ["sinistra", "destra"].every((m) => decoriSovrapposti([...wh.ingombri, largo(m)]).filter(([, b]) => b.cosa === "prova").length === 2), "");
    t.c("in fondo gli scaffali col dorso sul muro ci sono", wh.ingombri.some((d) => d.muro === "fondo" && d.cosa === "scaffale"), "");
    t.c("una coppia che si tocca si vede", decoriSovrapposti([{ muro: "fondo", x: 0, y: 1, w: 1, h: 1 }, { muro: "fondo", x: 0.9, y: 1, w: 1, h: 1 }]).length === 1 && decoriSovrapposti([{ muro: "fondo", x: 0, y: 1, w: 1, h: 1 }, { muro: "ingresso", x: 0, y: 1, w: 1, h: 1 }]).length === 0, "");
  }

  // ---- lettera per lettera ------------------------------------------------------------
  {
    t.eq("la lettera senza accenti", letteraDi("Émile Zola"), "E");
    t.eq("e un numero sta sotto #", letteraDi("20th Century Boys"), "#");
    const g = (nome, n) => ({ nome, libri: Array(n).fill(0) });
    const tanti = SOGLIA_LETTERE;
    const r = inLettere([g("Asimov", tanti), g("Bova", 3), g("Brin", 3), g("Clarke", tanti), g("Quinn", 2), g("Zelazny", 2)], "Autori");
    t.eq("le lettere piene stanno da sole, le povere insieme", r.map((x) => x.nome).join(" | "), "Autori A | Autori B–C | Autori Q–Z");
    t.eq("una lettera non si spezza fra due reparti", r.flatMap((x) => x.gruppi.map((y) => letteraDi(y.nome))).join(""), "ABBCQZ");
    t.eq("niente gruppi, niente reparti", inLettere([], "Autori").length, 0);
  }

  // ---- la scelta si ricorda; la prima volta, come la Libreria -------------------------
  {
    const memoria = {};
    const st = { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => (memoria[k] = String(v)) };
    t.eq("senza niente: per genere", modoDellaSala(st), "genere");
    memoria.bc_vista = JSON.stringify({ group: "shelf" });
    t.eq("la Libreria a «Saga e autore»: per saga", modoDellaSala(st), "saga");
    memoria.bc_vista = JSON.stringify({ group: "autore" });
    t.eq("la Libreria per autore: per autore", modoDellaSala(st), "autore");
    ricordaModo("genere", st);
    t.eq("e la scelta fatta nella sala vince", modoDellaSala(st), "genere");
    ricordaModo("boh", st);
    t.eq("una scelta che non esiste non si scrive", modoDellaSala(st), "genere");
    t.eq("e una memoria storta non rompe niente", modoDellaSala({ getItem: () => { throw new Error("no"); } }), "genere");
  }

  // ---- un volume senza autore sta con la sua saga ------------------------
  {
    const r = repartiDi([
      libro("Berserk v10", "", "", { fileType: "cbz", saga: "Berserk", sagaOrder: 10 }),
      libro("Berserk v2", "", "", { fileType: "cbz", saga: "Berserk", sagaOrder: 2 }),
      libro("Berserk v1", "", "", { fileType: "cbz", saga: "berserk", sagaOrder: 1 }),
      libro("Asterix il gallico", "", "", { fileType: "cbz", saga: "Asterix" }),
      libro("Albo sciolto", "", "", { fileType: "cbz" }),
      libro("Watchmen", "Alan Moore", "", { fileType: "cbz", saga: "Watchmen" }),
    ])[0];
    t.eq("la targa dice la saga, e chi non ha né autore né saga chiude", r.gruppi.map((a) => a.nome).join(" > "), `Alan Moore > Asterix > Berserk > ${SENZA_AUTORE}`);
    t.eq("i volumi della saga in ordine di lettura, non di titolo", r.gruppi.find((a) => a.nome === "Berserk")?.libri.map((v) => v.libro.sagaOrder).join(" "), "1 2 10");
    t.eq("chi ha un autore resta sotto il suo autore", r.gruppi.find((a) => a.nome === "Alan Moore")?.libri.length, 1);
  }

  // ---- le misure: stabili, e una saga è una collana ----------------------
  {
    const a = misureDelLibro({ id: "x1", saga: "Malazan" });
    const b = misureDelLibro({ id: "x2", saga: "malazan " });
    const c = misureDelLibro({ id: "x1", saga: "Malazan" });
    t.eq("lo stesso libro ha sempre la stessa forma", JSON.stringify(a), JSON.stringify(c));
    t.eq("i volumi di una saga hanno la stessa altezza", a.alto, b.alto);
    t.eq("e lo stesso dorso", a.colore, b.colore);
    t.c("ma ognuno il suo spessore", a.spesso !== b.spesso, `${a.spesso} ${b.spesso}`);
    const tanti = [...Array(200).keys()].map((i) => misureDelLibro({ id: `m${i}` }));
    t.c("un libro entra fra due ripiani", tanti.every((m) => m.alto < SCAFFALE.passo - SCAFFALE.asse), "");
    t.c("e non sporge dallo scaffale", tanti.every((m) => m.fondo < SCAFFALE.fondo - SCAFFALE.rientro), "");
    const manga = misureDelLibro({ id: "k" }, "manga");
    const fumetto = misureDelLibro({ id: "k" }, "fumetti");
    t.c("un manga è più basso di un albo", manga.alto < fumetto.alto, `${manga.alto} ${fumetto.alto}`);
  }

  // ---- sui ripiani: tutti, una volta, senza sovrapporsi ------------------
  {
    const libri = biblioteca();
    const reparti = repartiDi(libri);
    const moduli = riempi(reparti);
    const messi = moduli.flatMap((m) => m.libri.map((b) => b.id));
    t.eq("ogni libro è su un ripiano", messi.length, libri.length);
    t.eq("e una volta sola", new Set(messi).size, libri.length);
    t.c("servono più moduli", moduli.length > 4, String(moduli.length));

    let sovrapposti = 0;
    let fuori = 0;
    let ripianiStorti = 0;
    for (const m of moduli) {
      for (let r = 0; r < SCAFFALE.ripiani; r++) {
        const fila = m.libri.filter((b) => b.ripiano === r).sort((a, b) => a.x - b.x);
        fila.forEach((b, i) => {
          if (i && b.x < fila[i - 1].x + fila[i - 1].spesso - 1e-9) sovrapposti += 1;
          if (b.x < 0 || b.x + b.spesso > UTILE + 1e-9) fuori += 1;
        });
      }
      if (m.libri.some((b) => b.ripiano < 0 || b.ripiano >= SCAFFALE.ripiani)) ripianiStorti += 1;
    }
    t.eq("nessun libro dentro un altro", sovrapposti, 0);
    t.eq("nessuno esce dai fianchi", fuori, 0);
    t.eq("nessuno su un ripiano che non c'è", ripianiStorti, 0);

    // PIU' REPARTI IN UNO SCAFFALE (chiesto dal lettore: «non vorrei avere
    // scaffali praticamente vuoti»): un reparto comincia dal ripiano libero
    // dopo quello prima, mai sullo stesso ripiano di un altro
    const ripianiMisti = moduli.flatMap((m) => [...Array(SCAFFALE.ripiani).keys()].filter((r) => new Set(m.libri.filter((b) => b.ripiano === r).map((b) => b.reparto)).size > 1));
    t.eq("un ripiano tiene un reparto solo", ripianiMisti.length, 0);
    t.c("e uno scaffale ne tiene più d'uno", moduli.some((m) => m.reparti.length > 1), "");
    const ultimi = new Set(ZONE.map((z) => moduli.filter((m) => m.tipo === z.id).at(-1)).filter(Boolean));
    // ripiani vuoti solo in fondo a un tipo, o dove il reparto dopo non ci
    // stava tutto (il lettore: «fai stare le stesse sullo stesso scaffale»)
    const conVuoti = moduli.filter((m, i) => {
      const liberi = SCAFFALE.ripiani - new Set(m.libri.map((b) => b.ripiano)).size;
      if (!liberi || ultimi.has(m)) return false;
      const dopo = moduli[i + 1]?.reparti[0];
      const serve = dopo && reparti.find((r) => r.nome === dopo.nome);
      return !(serve && !dopo.seguito && ripianiServono(serve) > liberi);
    });
    t.eq("ripiani vuoti solo dove il reparto dopo non ci stava tutto", conVuoti.map((m) => m.reparto).join(" | "), "");
    // reparti da 3, 3, 2, 4, 1 e 7 ripiani: chi ci sta tutto non si spezza
    const repartoDa = (nome, ripiani) => {
      const quanti = Math.floor(UTILE / 0.04) * (ripiani - 1) + 3;
      return { nome, tipo: "libri", gruppi: [{ nome, libri: [...Array(quanti).keys()].map((i) => ({ libro: { id: `${nome}${i}`, title: "", author: "" }, spesso: 0.04, alto: 0.24, fondo: 0.2, colore: "#333" })) }] };
    };
    const piccoli = [["A", 3], ["B", 3], ["C", 2], ["D", 4], ["E", 1], ["F", 7]].map(([n, r]) => repartoDa(n, r));
    t.eq("i ripiani che serviranno a un reparto", piccoli.map(ripianiServono).join(), "3,3,2,4,1,7");
    // e il conto è quello di `riempi`, gruppi e stacchi compresi
    const usati = (r) => riempi([r]).reduce((n, m) => n + new Set(m.libri.map((b) => b.ripiano)).size, 0);
    t.eq("il conto dei ripiani è quello di chi li riempie", reparti.filter((r) => ripianiServono(r) !== usati(r)).map((r) => r.nome).join(), "");
    const messi2 = riempi(piccoli);
    const scaffaliDi = (nome) => messi2.filter((m) => m.libri.some((b) => b.reparto === nome)).length;
    t.eq("un reparto che sta in uno scaffale sta in uno scaffale solo", piccoli.filter((r) => ripianiServono(r) <= SCAFFALE.ripiani && scaffaliDi(r.nome) > 1).map((r) => r.nome).join(), "");
    t.eq("e quello che non ci sta va avanti sullo scaffale dopo", scaffaliDi("F"), 2);
    t.c("e il piccolo riempie il buco che c'è", messi2.find((m) => m.libri.some((b) => b.reparto === "E"))?.reparti.length > 1, "");
    t.c("il cartiglio dice i reparti dello scaffale, dall'alto", moduli.every((m) => m.reparto === m.reparti.map((r) => r.nome).join(" · ") && m.reparti.every((r, i) => !i || r.ripiano > m.reparti[i - 1].ripiano)), "");
    t.c("e ogni reparto dello scaffale ci ha dei libri dal suo ripiano", moduli.every((m) => m.reparti.every((r) => m.libri.some((b) => b.reparto === r.nome && b.ripiano === r.ripiano))), "");
    // i reparti stanno di fila: dove uno finisce comincia il dopo
    const fila = moduli.flatMap((m) => m.libri.map((b) => b.reparto));
    const cambi = fila.filter((n, i) => i === 0 || n !== fila[i - 1]);
    t.eq("i libri di un reparto stanno di fila", cambi.length, new Set(fila).size);
    t.c("il seguito è chi prosegue da quello prima", moduli.every((m, i) => !!m.reparti[0]?.seguito === (i > 0 && moduli[i - 1].libri.at(-1)?.reparto === m.libri[0]?.reparto)), "");
    const nomi = [...new Set(fila)];

    // i libri di un autore stanno di fila, nell'ordine in cui si leggono i ripiani
    let spezzati = 0;
    for (const nome of nomi) {
      const fila = moduli.flatMap((m) => m.libri.filter((b) => b.reparto === nome).map((b) => b.gruppo));
      const visti = new Set();
      fila.forEach((a, i) => {
        if (i && a !== fila[i - 1] && visti.has(a)) spezzati += 1;
        visti.add(a);
      });
    }
    t.eq("un autore non è spezzato da un altro", spezzati, 0);

    // fra un autore e il successivo c'è lo stacco
    let attaccati = 0;
    for (const m of moduli) {
      for (let r = 0; r < SCAFFALE.ripiani; r++) {
        const fila = m.libri.filter((b) => b.ripiano === r).sort((a, b) => a.x - b.x);
        fila.forEach((b, i) => {
          if (i && b.gruppo !== fila[i - 1].gruppo && b.x - (fila[i - 1].x + fila[i - 1].spesso) < STACCO - 1e-9) attaccati += 1;
        });
      }
    }
    t.eq("due autori non si toccano", attaccati, 0);

    // le targhe: una per autore per ripiano, larga quanto i suoi libri
    let senzaTarga = 0;
    let targaStorta = 0;
    for (const m of moduli) {
      for (const b of m.libri) {
        const sua = m.targhe.filter((g) => g.ripiano === b.ripiano && g.nome === b.gruppo && b.x >= g.x - 1e-9 && b.x + b.spesso <= g.x + g.largo + 1e-9);
        if (sua.length !== 1) senzaTarga += 1;
      }
      for (const g of m.targhe) if (!(g.largo > 0) || g.x + g.largo > UTILE + 1e-9) targaStorta += 1;
    }
    t.eq("ogni libro sta sopra la targa del suo autore", senzaTarga, 0);
    t.eq("e nessuna targa esce dallo scaffale", targaStorta, 0);
  }

  // ---- la stanza, in ogni disposizione --------------------------------------
  for (const modo of ["autore", "saga"]) {
    const libri = soloRomanzi(biblioteca());
    const p = pianta(libri, modo, STANZA.libri);
    t.eq(`${modo}: tutti i libri sugli scaffali`, p.libri, libri.length);
    t.eq(`${modo}: una volta sola`, new Set(p.moduli.flatMap((m) => m.libri.map((b) => b.id))).size, libri.length);
    t.c(`${modo}: i reparti sono quelli della disposizione`, p.indice[0]?.nome.startsWith(modo === "saga" ? "Saghe" : "Autori"), p.indice[0]?.nome);
    t.c(`${modo}: ogni reparto è nell'indice e su un'insegna`, p.indice.length >= 1 && new Set(p.insegne.flatMap((i) => i.nomi)).size === p.indice.length, `${p.indice.length}`);
  }
  {
    const libri = soloRomanzi(biblioteca());
    const p = pianta(libri, "genere", STANZA.libri);
    t.eq("la pianta porta tutti i libri", p.libri, libri.length);
    t.eq("la stessa biblioteca dà la stessa sala", JSON.stringify(pianta(libri, "genere", STANZA.libri).moduli.map((m) => [m.x, m.z, m.giro, m.libri.map((b) => [b.id, b.ripiano, b.x])])), JSON.stringify(p.moduli.map((m) => [m.x, m.z, m.giro, m.libri.map((b) => [b.id, b.ripiano, b.x])])));

    const posti = new Set(p.moduli.map((m) => `${m.x}|${m.z}|${m.giro}`));
    t.eq("due moduli non stanno nello stesso posto", posti.size, p.moduli.length);

    // ogni libro sta dentro una fila di scaffali, e dentro la stanza
    let persi = 0;
    for (const m of p.moduli) {
      for (const b of m.libri) {
        const q = postoDelLibro(m, b);
        const dentro = p.ostacoli.some((o) => q.x > o.x0 && q.x < o.x1 && q.z > o.z0 && q.z < o.z1);
        if (!dentro || q.y < quotaRipiano(b.ripiano) || q.y > SCAFFALE.alto) persi += 1;
      }
    }
    t.eq("ogni libro sta dentro il suo scaffale", persi, 0);

    // gli ostacoli sono gli scaffali e niente di più: un ostacolo più
    // grosso del suo legno sarebbe un muro che non si vede
    const pianta2 = (o) => (o.x1 - o.x0) * (o.z1 - o.z0);
    t.vicino(
      "dove non c'è uno scaffale si passa",
      p.ostacoli.filter((o) => !o.arredo).reduce((n, o) => n + pianta2(o), 0),
      p.moduli.length * SCAFFALE.largo * SCAFFALE.fondo,
      1e-6
    );
    // gli arredi dell'ingresso non si attraversano, e non chiudono niente:
    // stanno nella stanza, fuori dalla navata e lontano dagli scaffali
    t.eq("ogni arredo è un ostacolo", p.ostacoli.filter((o) => o.arredo && !o.dalMuro).length, p.arredi.length);
    // il focolare del camino non si attraversa: la navata finisce davanti a lui
    const focolare = p.ostacoli.filter((o) => o.arredo === "camino");
    t.eq("il camino è un ostacolo, contro il muro di fondo in mezzo alla navata", focolare.map((o) => [o.x0, o.x1, o.z0 === p.confini.z0, +(o.z1 - o.z0).toFixed(2)].join()).join(" | "), `${-CAMINO.largo / 2},${CAMINO.largo / 2},true,${CAMINO.fondo}`);
    t.c("e ce ne sono", p.arredi.length > 0, "");
    // e nella stanza dei Manga (sala da tè, bonsai, il portale alla porta)
    const sm = pianta([...libri.slice(0, 40), ...Array.from({ length: 30 }, (_, i) => ({ id: `km${i}`, title: `Kingdom v${i + 1}`, author: "Yasuhisa Hara", saga: "Kingdom", sagaOrder: i + 1, tipo: "manga", fileType: "cbz" }))], "genere", STANZA.manga);
    for (const q of [p, sm]) {
      for (const o of q.ostacoli.filter((x) => x.arredo && !x.dalMuro)) {
        // il portale e le lanterne di pietra stanno contro il muro dell'ingresso, ai lati della porta
        const allaPorta = o.arredo === "pilastro" || o.arredo === "lanterna";
        t.c(`${q.stanza}: il ${o.arredo} sta dentro la stanza`, o.x0 > q.confini.x0 && o.x1 < q.confini.x1 && (allaPorta || o.z1 < q.confini.z1 - 2 * RAGGIO), JSON.stringify(o));
        t.c(`${q.stanza}: il ${o.arredo} lascia libera la navata`, o.x1 < -0.8 || o.x0 > 0.8, JSON.stringify(o));
        t.c(`${q.stanza}: fra il ${o.arredo} e gli scaffali si passa`, o.z0 > 2 * RAGGIO + 0.2, JSON.stringify(o));
        if (allaPorta) continue;
        let contro = { x: (o.x0 + o.x1) / 2, z: o.z1 + RAGGIO + 0.3 };
        for (let i = 0; i < 100; i++) contro = muovi(contro, 0, -0.03, q);
        t.c(`${q.stanza}: il ${o.arredo} non si attraversa`, contro.z >= o.z1 + RAGGIO - 1e-9, String(contro.z));
      }
    }

    // davanti a ogni scaffale ci si può stare, e lo si guarda
    let murati = 0;
    let diSpalle = 0;
    for (const m of p.moduli) {
      const fermo = muovi(m.sosta, 0, 0, p);
      const passo = muovi(m.sosta, 0.01, 0.01, p);
      if (fermo.x !== m.sosta.x || passo.x === m.sosta.x || passo.z === m.sosta.z) murati += 1;
      const q = postoDelLibro(m, { x: UTILE / 2, spesso: 0, alto: 0, fondo: 0, ripiano: 0 });
      // a imbardata 0 si guarda verso −z, a mezzo giro verso +z
      const versoZ = -Math.cos(m.sosta.verso);
      if (Math.sign(q.z - m.sosta.z) !== Math.sign(versoZ) || Math.abs(q.x - m.sosta.x) > 0.01) diSpalle += 1;
    }
    t.eq("davanti a ogni scaffale c'è posto per stare", murati, 0);
    t.eq("e ci si ferma guardandolo", diSpalle, 0);

    // il giro si legge da sinistra a destra: il modulo dopo sta alla destra di chi guarda
    let aRovescio = 0;
    for (let i = 1; i < p.moduli.length; i++) {
      const a = p.moduli[i - 1];
      const b = p.moduli[i];
      if (a.corsia !== b.corsia || a.giro !== b.giro) continue;
      const destra = a.giro ? -1 : 1;
      if (Math.sign(b.x - a.x) !== destra) aRovescio += 1;
    }
    t.eq("i moduli di una faccia si leggono da sinistra a destra", aRovescio, 0);

    t.eq("l'indice ha un reparto per riga", p.indice.map((r) => r.nome).join("|"), repartiDi(libri).map((r) => r.nome).join("|"));
    t.eq("e i conti tornano", p.indice.reduce((n, r) => n + r.quanti, 0), libri.length);
    t.c("ogni voce porta al modulo e al ripiano dove il suo reparto comincia", p.indice.every((r) => {
      const primo = p.moduli.find((m) => m.libri.some((b) => b.reparto === r.nome));
      return primo?.indice === r.modulo && Math.min(...primo.libri.filter((b) => b.reparto === r.nome).map((b) => b.ripiano)) === r.ripiano;
    }), "");
    const sulleInsegne = new Set(p.insegne.flatMap((i) => i.nomi));
    t.eq("ogni reparto è su un'insegna", sulleInsegne.size, p.indice.length);
    t.eq("e su una tabella all'ingresso", new Set(p.tabelle.flatMap((x) => x.nomi)).size, p.indice.length);
  }
  {
    const p = pianta([], "genere", STANZA.libri);
    t.eq("senza libri la sala c'è lo stesso", p.moduli.length >= 4 && p.libri === 0, true);
    t.eq("e non ha insegne da appendere", p.insegne.length + p.tabelle.length + p.indice.length, 0);
    const uno = pianta([libro("Solo", "Unico", "Fantasy")], "genere", STANZA.libri);
    t.eq("un libro solo ha il suo scaffale", uno.indice.length === 1 && uno.moduli[0].libri.length === 1, true);
  }

  // ---- camminare ---------------------------------------------------------
  {
    const p = pianta(biblioteca(), "genere", STANZA.libri);
    const o = p.ostacoli[0];
    // dalla partenza si arriva in fondo alla navata
    let pos = { ...p.partenza };
    for (let i = 0; i < 2000; i++) pos = muovi(pos, 0, -0.04, p);
    t.vicino("la navata è libera fino al camino", pos.z, p.confini.z0 + CAMINO.fondo + RAGGIO, 0.05);
    t.eq("e non si entra nel fuoco", pos.z >= p.confini.z0 + CAMINO.fondo + RAGGIO - 1e-9, true);
    // dove non c'è il camino (nella fumetteria) fino al muro, e non oltre
    {
      const q = pianta(Array.from({ length: 30 }, (_, i) => ({ id: `hb${i}`, title: `Hellboy ${i + 1}`, author: "Mike Mignola", saga: "Hellboy", sagaOrder: i + 1, tipo: "fumetti", fileType: "cbz" })), "genere", STANZA.fumetti);
      let a = { ...q.partenza };
      for (let i = 0; i < 2000; i++) a = muovi(a, 0, -0.04, q);
      t.vicino("senza camino la navata è libera fino in fondo", a.z, q.confini.z0 + RAGGIO, 0.05);
      t.eq("e non si esce dal muro", a.z >= q.confini.z0 + RAGGIO - 1e-9, true);
    }

    // contro uno scaffale ci si ferma
    let contro = { x: (o.x0 + o.x1) / 2, z: o.z1 + RAGGIO + 0.5 };
    for (let i = 0; i < 200; i++) contro = muovi(contro, 0, -0.04, p);
    t.c("uno scaffale non si attraversa", contro.z >= o.z1 + RAGGIO - 1e-9, String(contro.z));

    // e di sbieco si scivola lungo
    const prima = { ...contro };
    let sbieco = contro;
    for (let i = 0; i < 20; i++) sbieco = muovi(sbieco, 0.03, -0.03, p);
    t.c("di sbieco si scivola lungo lo scaffale", sbieco.x > prima.x + 0.4 && sbieco.z >= o.z1 + RAGGIO - 1e-9, `${sbieco.x} ${sbieco.z}`);

    let angolo = { ...p.partenza };
    for (let i = 0; i < 2000; i++) angolo = muovi(angolo, 0.04, 0.04, p);
    t.vicino("in un angolo ci si ferma al muro di lato", angolo.x, p.confini.x1 - RAGGIO, 0.05);
    t.vicino("e a quello di fronte", angolo.z, p.confini.z1 - RAGGIO, 0.05);
  }

  // ---- le stanze a un piano: Libri e Fumetti nella sala, i Manga a parte ---
  {
    const tre = [];
    for (let i = 1; i <= 40; i++) tre.push(libro(`Romanzo ${i}`, `Autore ${i}`, "Fantasy", {}));
    for (let i = 1; i <= 10; i++) tre.push(libro(`Hellboy ${i}`, "Mike Mignola", "", { saga: "Hellboy", sagaOrder: i, fileType: "cbz" }));
    for (let i = 1; i <= 12; i++) tre.push(libro(`Kingdom v${i}`, "Yasuhisa Hara", "", { saga: "Kingdom", sagaOrder: i, tipo: "manga", fileType: "cbz" }));
    tre.push(libro("Horus Rising", "Dan Abnett", "", { saga: "Warhammer 40K" }));
    const p = pianta(tre, "saga", STANZA.libri);
    t.eq("nella sala dei Libri i soli romanzi", [...new Set(p.moduli.filter((m) => m.libri.length).map((m) => m.tipo))].join(), "libri");
    t.c("un piano solo: ogni libro a terra, sotto la volta", p.moduli.every((m) => m.libri.every((b) => postoDelLibro(m, b).y < ALTEZZA_PIANO)) && p.soffitto < 2 * ALTEZZA_PIANO, String(p.soffitto));
    t.eq("e la sua porta torna alla rotonda", p.porte.map((x) => x.verso).join(), "biblioteca");
    const fumetti = pianta(tre, "saga", STANZA.fumetti);
    t.eq("la fumetteria tiene i soli fumetti, in ordine alfabetico", `${fumetti.libri} ${fumetti.indice.map((r) => r.nome).join()} ${fumetti.insegne.map((x) => x.nomi.join()).join()}`, "10 Hellboy H");
    t.eq("e la sua porta torna alla rotonda", fumetti.porte.map((x) => x.verso).join(), "biblioteca");
    const manga = pianta(tre, "saga", STANZA.manga);
    t.eq("la stanza dei Manga tiene solo i manga", `${manga.libri} ${[...new Set(manga.moduli.filter((m) => m.libri.length).map((m) => m.tipo))]}`, "12 manga");
    t.eq("per serie: una serie corta da sola ha il suo nome", manga.indice.map((r) => r.nome).join(), "Kingdom");
    t.eq("e la sua porta torna alla biblioteca, dallo stesso lato", manga.porte.map((x) => `${x.verso}${Math.sign(x.x)}`).join(), "biblioteca1");
    // TUTTA LA STANZA IN ORDINE ALFABETICO (il lettore: «a sinistra i
    // titoli e a destra solo le lettere: tutti i titoli o solo
    // un'indicazione alfabetica»): le serie lunghe al loro posto
    // nell'alfabeto, le corte fra l'una e l'altra insieme, e le insegne
    // dicono le lettere della corsia
    {
      const abc = [];
      const serie = (nome, quanti) => {
        for (let i = 1; i <= quanti; i++) abc.push(libro(`${nome} v${i}`, "X", "", { saga: nome, sagaOrder: i, tipo: "manga", fileType: "cbz" }));
      };
      serie("Akira", 6);
      serie("Bakuman", 500);
      serie("Bleach", 8);
      serie("Claymore", 9);
      serie("Dorohedoro", 500);
      serie("Hellsing", 10);
      serie("One Piece", 700);
      serie("Vagabond", 5);
      const sm = pianta(abc, "saga", STANZA.manga);
      t.eq("una fila sola dalla A alla Z: le lunghe al loro posto, le corte in mezzo", sm.indice.map((r) => r.nome).join(" | "), "Akira | Bakuman | Bleach – Claymore | Dorohedoro | Hellsing | One Piece | Vagabond");
      // i cartelli delle corsie come in un negozio (il lettore: «che vuol
      // dire 2 – O? come lo gestirebbe un negozio? lo voglio così»)
      const cartelli = sm.insegne.slice().sort((a, b) => a.corsia - b.corsia).map((x) => x.nomi.join());
      t.eq("One Piece scavalca due corsie: le chiude e le apre col suo nome", cartelli.join(" / "), "A – One Piece / One Piece – V");
      t.eq("le tabelle all'ingresso dicono i cartelli delle corsie della loro parte", sm.tabelle.map((x) => x.nomi.join()).join(" / "), [-1, 1].map((l) => sm.insegne.filter((x) => x.lato === l).map((x) => x.nomi[0]).join()).filter(Boolean).join(" / "));
      // una saga lunga divisa in serie: il cartello dice la saga, non la serie
      const cicli = [];
      for (let i = 1; i <= 20; i++) cicli.push(libro(`Akira v${i}`, "X", "", { saga: "Akira", series: "Zeta", sagaOrder: i, tipo: "manga", fileType: "cbz" }));
      for (let i = 1; i <= 5; i++) cicli.push(libro(`Monster v${i}`, "X", "", { saga: "Monster", sagaOrder: i, tipo: "manga", fileType: "cbz" }));
      t.eq("una saga divisa in serie: il cartello prende la saga", pianta(cicli, "saga", STANZA.manga).insegne.map((x) => x.nomi.join()).join(" / "), "A – M");
      const c = (...coppie) => cartelliDelleCorsie(coppie.map(([prima, ultima]) => ({ prima, ultima }))).join(" / ");
      t.eq("i numeri prima della A, e una lettera divisa con le lettere che bastano", c(["20th Century Boys", "One Punch Man"], ["Oyasumi Punpun", "Vinland Saga"]), "0–9 · A – On / Oy – V");
      t.eq("lettere diverse: una lettera sola per parte", c(["The Akira", "Claymore"], ["Dorohedoro", "Hellsing"]), "A – C / D – H");
      t.eq("una corsia di una serie sola la dice una volta", c(["Berserk", "Berserk"]), "B");
      t.eq("una corsia di soli numeri", c(["20th Century Boys", "3x3 Eyes"], ["Akira", "Zetman"]), "0–9 / A – Z");
      t.eq("gli accenti non contano", c(["Ácido", "Ómnibus"], ["Oro", "Zeta"]), "A – Om / Or – Z");
      const corte = [];
      for (let k = 0; k < 9; k++) for (let i = 1; i <= 8; i++) corte.push(libro(`Serie ${String.fromCharCode(65 + k)} v${i}`, "X", "", { saga: `${String.fromCharCode(65 + k)}serie`, sagaOrder: i, tipo: "manga", fileType: "cbz" }));
      const tante = pianta(corte, "saga", STANZA.manga);
      t.c("le corte insieme al più fino alla soglia delle lettere", tante.indice.length > 1 && tante.indice.every((r) => r.quanti <= SOGLIA_LETTERE), tante.indice.map((r) => `${r.nome} ${r.quanti}`).join(" / "));
      t.eq("nella sala dei Libri per saga le insegne dicono ancora i reparti", pianta(tre, "saga", STANZA.libri).insegne.every((x) => x.nomi.every((n) => !/ – /.test(n) || /^Saghe /.test(n))), true);
    }
    // chi arriva da una porta comincia davanti alla porta di dove veniva
    const ro = pianta(tre, "saga");
    t.c("dalla stanza dei Manga si arriva nella rotonda davanti alla sua porta", ro.arrivi.manga.x < ro.porte.find((x) => x.verso === "manga").x && ro.arrivi.manga.z === 0 && ro.arrivi.warhammer.x < 0, JSON.stringify(ro.arrivi));
    t.c("e nella stanza davanti alla porta della biblioteca", manga.arrivi.biblioteca.x === manga.porte[0].x, "");
    // LA SALA DA TE' (scelta del lettore): tavolini bassi, cuscini, ciliegi,
    // i bonsai negli angoli, il portale e le lanterne di pietra alla porta
    const tipi = (q) => [...new Set(q.arredi.map((x) => x.tipo))].sort().join();
    t.eq("gli arredi della stanza dei Manga", tipi(manga), "bonsai,ciliegio,cuscino,lanterna,leggio,pilastro,tavolino");
    // gli shoji stanno sotto i quadri: la loro trave tagliava a meta' la
    // fila bassa (il lettore: «perché mi tagli a metà le immagini?»)
    const quadri = manga.decori.filter((d) => d.cosa === "poster");
    t.c("nessun quadro scende sulla trave degli shoji", quadri.length > 0 && quadri.every((d) => d.y - d.h / 2 >= ALTO_SHOJI + TRAVE_SHOJI), quadri.map((d) => (d.y - d.h / 2).toFixed(2)).join());
    // LA BIBLIOTECA DEL MAGO coi Libri (il lettore: «una libreria antica
    // dove Gandalf si metterebbe a leggere le sue opere preferite») e la
    // fumetteria americana coi Fumetti (scelta del lettore)
    t.eq("nella sala dei Libri scrittoi, pile di tomi, mappamondi e poltrone", tipi(p), "leggio,mappamondo,pila,poltrona,scrittoio");
    // l'angolo dei fumetti (il lettore: «non vederlo come negozio ma come
    // aria fumetti nerd»; pouf e scatoloni «non mi piacciono»)
    t.eq("nella fumetteria il tavolo nero, le sedie e le vetrine, niente pouf ne' scatoloni", tipi(fumetti), "leggio,sedia,tavolone,vetrina");
    // al posto degli stendardi le scritte dei fumetti, ognuna la sua
    const botti = fumetti.decori.filter((d) => d.cosa === "boom");
    t.c("sui muri della fumetteria le scritte dei fumetti, non gli stendardi", botti.length >= 4 && !fumetti.decori.some((d) => d.cosa === "stendardo"), fumetti.decori.map((d) => d.cosa).join());
    t.eq("… ognuna con la sua parola", new Set(botti.map((d) => d.n)).size, botti.length);
    t.eq("e ogni stanza ha la sua tavola degli arredi", Object.keys(ARREDI).sort().join(), "fumetti,libri,manga,warhammer");
    // IL NEGOZIO DI MINIATURE (il lettore: «riesci a farmi la stanza che
    // somigli un po' a un Games Workshop?», tenendo le meta'): in ogni meta'
    // il tavolo da gioco, gli sgabelli e la rastrelliera dei colori; niente
    // forgia, scriptorium, altare ne' focolare
    const whr = pianta(
      [
        { id: "h1", title: "Horus Rising", author: "Dan Abnett", saga: "The Horus Heresy", sagaOrder: 1, fileType: "epub" },
        { id: "g1", title: "Trollslayer", author: "William King", saga: "Gotrek & Felix", sagaOrder: 1, fileType: "epub" },
      ],
      "saga",
      STANZA.warhammer
    );
    const diLato = (lato) => whr.arredi.filter((a) => a.tipo !== "leggio" && Math.sign(a.x) === lato).map((a) => a.tipo).sort().join();
    t.eq("nel 40K il tavolo da gioco con le rovine, gli sgabelli e i colori", diLato(-1), "campo40k,colori,sgabello,sgabello");
    t.eq("nel Fantasy il tavolo da gioco coi boschi, gli sgabelli e i colori", diLato(1), "campoFantasy,colori,sgabello,sgabello");
    t.eq("e una stanza sola ha una tavola sola", arrediDi(STANZA.manga, -1).tavolo + arrediDi(STANZA.manga, 1).tavolo, "tavolinotavolino");
    t.eq("niente focolare ne' camino nel negozio", whr.decori.filter((d) => d.cosa === "focolare" || d.cosa === "camino").length + whr.ostacoli.filter((o) => o.dalMuro).length, 0);
    // e nella rotonda la sua porta sta nella facciata di pietra, con una
    // vetrina per parte al posto degli stendardi; le altre porte no
    {
      const ro = pianta([], "saga");
      const porta = ro.porte.find((x) => x.verso === STANZA.warhammer);
      const s0 = arcoDi(porta.x, porta.z);
      const vicini = ro.decori.filter((d) => d.cosa !== "porta" && d.cosa !== "insegna" && Math.abs(d.x - s0) < 2.5);
      t.eq("la porta di Warhammer ha uno stendardo per metà, il 40K a sinistra di chi la guarda", vicini.map((d) => `${d.cosa}${d.meta}@${Math.sign(d.x - s0)}`).sort().join(), "stendardo-1@1,stendardo1@-1");
    }
    // LE OMBRE SUL PAVIMENTO della sala dei Libri: una per scaffale, una
    // per mobile, nessuna davanti al fuoco, tutte dentro la stanza
    {
      const q = pianta(biblioteca(), "genere", STANZA.libri);
      const o = ombreDelPavimento(q);
      const mobili = q.ostacoli.filter((x) => x.arredo && x.arredo !== "camino");
      t.eq("un'ombra per scaffale e una per mobile", o.rett.length, q.moduli.length + mobili.length);
      const camino = q.ostacoli.find((x) => x.arredo === "camino");
      t.c("niente ombra davanti al fuoco", !camino || !o.rett.some((r) => r.x0 < (camino.x0 + camino.x1) / 2 && r.x1 > (camino.x0 + camino.x1) / 2 && r.z0 < camino.z1 + 0.5 && r.z1 > camino.z1), "");
      t.c("l'ombra di uno scaffale gli sta sotto e lo supera di poco", q.moduli.every((m) => {
        const a = nelMondo(m, SCAFFALE.largo / 2, 0, SCAFFALE.fondo / 2);
        return o.rett.some((r) => r.forza === OMBRA.scaffale && r.x0 < a.x && a.x < r.x1 && r.z0 < a.z && a.z < r.z1 && r.x1 - r.x0 <= Math.max(SCAFFALE.largo, SCAFFALE.fondo) + 0.3);
      }), "");
      t.c("gli scaffali più scuri dei mobili, e i muri sfumano", OMBRA.scaffale > OMBRA.arredo && o.muro > 0 && o.bordo > 0, "");
      t.eq("una stanza dritta ha i muri dritti", o.tondo, 0);
    }
    // e nella rotonda: l'ombra lungo il muro tondo, l'albero e i mobili, ma
    // niente accanto ai bracieri accesi
    {
      const ro = pianta([], "saga");
      const o = ombreDelPavimento(ro);
      const dentro = (x, z) => o.rett.some((r) => r.x0 < x && x < r.x1 && r.z0 < z && z < r.z1);
      const centro = (a) => [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2];
      const bracieri = ro.ostacoli.filter((x) => x.arredo === "braciere");
      t.eq("nella rotonda il muro è tondo", o.tondo, ro.cerchio.r);
      t.c("l'albero dei libri ha la sua ombra", dentro(ro.cerchio.x, ro.cerchio.z), "");
      t.c("niente ombra sotto i bracieri accesi", bracieri.length === 2 && bracieri.every((b) => !dentro(...centro(b))), JSON.stringify(bracieri.map(centro)));
      t.eq("un'ombra per ogni altro mobile", o.rett.length, ro.ostacoli.filter((x) => x.arredo && x.arredo !== "braciere").length);
    }
    // OGNI STANZA HA LA SUA ENTRATA (il lettore: «puoi mettere per ogni
    // stanza una sua entrata in tema e caratteristica»): ai lati di ogni
    // porta, uno per parte, quel che dice la stanza dietro
    {
      const ro = pianta([], "saga");
      const entrata = (verso) => {
        const porta = ro.porte.find((x) => x.verso === verso);
        const s0 = arcoDi(porta.x, porta.z);
        const muro = ro.decori.filter((d) => d.porta && Math.abs(d.x - s0) < 2.5).map((d) => `${d.cosa}${Math.sign(d.x - s0)}`);
        const accanto = ro.arredi.filter((a) => Math.hypot(a.x - porta.x, a.z - porta.z) < 2).map((a) => `${a.tipo}${Math.sign((a.x - porta.x) * porta.nz - (a.z - porta.z) * porta.nx)}`);
        return [...muro, ...accanto].sort().join();
      };
      t.eq("i Libri: due librerie murate", entrata(STANZA.libri), "libreriaMuro-1,libreriaMuro1");
      t.eq("i Manga: il portale rosso e le lanterne di pietra", entrata(STANZA.manga), "lanterna-1,lanterna1,pilastro-1,pilastro1");
      // le travi del portale passano sopra il nome della stanza (lo scatto: lo coprivano)
      const insegna = ro.decori.find((d) => d.cosa === "insegna" && d.nome === NOMI_DELLE_STANZE[STANZA.manga]);
      const portaManga = ro.porte.find((x) => x.verso === STANZA.manga);
      t.c("e il portale è più alto del nome della stanza, e più largo", ro.arredi.filter((a) => a.tipo === "pilastro").every((a) => a.alto > insegna.y + insegna.h / 2 && Math.abs((a.x - portaManga.x) * portaManga.nz - (a.z - portaManga.z) * portaManga.nx) - a.mezzo >= insegna.w / 2), "");
      t.eq("i Fumetti: le scritte dei fumetti", entrata(STANZA.fumetti), "boom-1,boom1");
      t.eq("Warhammer: gli stendardi delle metà e i bracieri", entrata(STANZA.warhammer), "braciere-1,braciere1,stendardo-1,stendardo1");
      t.eq("le scritte dei fumetti alla porta sono due diverse", new Set(ro.decori.filter((d) => d.cosa === "boom").map((d) => d.n)).size, 2);
    }
    // IN NESSUNA STANZA UN ARREDO NE TOCCA UN ALTRO (il braciere entrava
    // nella poltrona, e con lui il mappamondo, l'espositore, il ciliegio)
    for (const q of [whr, pianta(biblioteca(), "genere", STANZA.libri), pianta([], "saga", STANZA.fumetti), pianta([], "saga", STANZA.manga)]) {
      const os = q.ostacoli.filter((o) => o.arredo);
      const attaccati = os.filter((a, i) => os.some((b, j) => j > i && a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1));
      t.eq(`${q.stanza}: nessun arredo ne tocca un altro`, attaccati.map((a) => a.arredo).join(), "");
    }
    t.c("una stanza a tema ha la sala di lettura intera anche con un libro solo", ["tavolino", "cuscino", "bonsai"].every((x) => pianta(tre.slice(-2), "saga", STANZA.manga).arredi.some((a) => a.tipo === x)) && pianta(tre.slice(-1), "saga", STANZA.warhammer).arredi.some((a) => a.tipo === "campo40k"), "");
    t.c("il portale sta ai lati della porta, mai davanti", manga.arredi.filter((a) => a.tipo === "pilastro").every((a) => Math.abs(a.x - manga.porte[0].x) - a.mezzo >= PORTA.largo / 2), "");
    // davanti a ogni scaffale ci si può stare, in ogni stanza
    for (const [chi, q] of [["la sala dei Libri", p], ["la fumetteria", fumetti], ["la stanza dei Manga", manga]]) {
      const murati = q.moduli.filter((m) => {
        const passo = muovi(m.sosta, 0.01, 0.01, q);
        return passo.x === m.sosta.x || passo.z === m.sosta.z;
      }).length;
      t.eq(`${chi}: davanti a ogni scaffale c'è posto`, murati, 0);
    }
    t.eq("la sala finisce alla sua ultima fila", p.confini.z0, p.file.at(-1));
  }

  // ---- i sottogeneri -------------------------------------------------------------
  {
    const g = [
      libro("The Blade Itself", "Joe Abercrombie", "Fantasy · Grimdark"),
      libro("Prince of Thorns", "Mark Lawrence", "Fantasy · Grimdark"),
      libro("The Name of the Wind", "Patrick Rothfuss", "Fantasy · Epico"),
      libro("Elric", "Michael Moorcock", "Fantasy"),
      libro("Dune", "Frank Herbert", "Fantascienza"),
    ];
    const r = repartiDi(g, "genere");
    const fantasy = r.find((x) => x.nome === "Fantasy");
    t.eq("dentro la famiglia una targa per sottogenere, chi non ce l'ha in fondo", fantasy.gruppi.map((x) => x.nome).join(" > "), `Epico > Grimdark > ${SENZA_SOTTOGENERE}`);
    t.eq("e dentro, per autore", fantasy.gruppi[1].libri.map((v) => v.libro.author).join(), "Joe Abercrombie,Mark Lawrence");
    t.eq("una famiglia senza sottogeneri resta per autore", r.find((x) => x.nome === "Fantascienza").gruppi.map((x) => x.nome).join(), "Frank Herbert");
    const p = pianta(g, "genere", STANZA.libri);
    t.eq("e la mappa porta a ogni sottogenere", p.indice.find((x) => x.nome === "Fantasy")?.serie.map((x) => x.nome).join(), `Epico,Grimdark,${SENZA_SOTTOGENERE}`);
    t.eq("ma non dove non ce ne sono", p.indice.find((x) => x.nome === "Fantascienza")?.serie.length, 0);
  }

  // ---- il titolo sul dorso -----------------------------------------------
  {
    const corto = scrittaDelDorso("Dune", 30, 200, larga);
    t.eq("un titolo corto sta in una riga", corto.righe.join("|"), "Dune");
    t.eq("al corpo più grande che il dorso regge", corto.corpo, Math.floor(30 * 0.66));

    const lungo = scrittaDelDorso("The Shadow of the Torturer", 30, 200, larga);
    t.eq("uno lungo resta intero", lungo.righe.join(" "), "The Shadow of the Torturer");
    t.c("ma più piccolo", lungo.corpo < corto.corpo && lungo.corpo >= CORPO_MIN_DORSO, String(lungo.corpo));
    t.c("e ogni riga sta nel dorso", lungo.righe.every((r) => larga(r, lungo.corpo) <= 200), "");

    const largo = scrittaDelDorso("Jonathan Strange and Mr Norrell", 48, 150, larga);
    t.eq("su un dorso largo si spezza in due", largo.righe.length, 2);
    t.c("e in due sta più grande che in una", largo.corpo > scrittaDelDorso("Jonathan Strange and Mr Norrell", 22, 150, larga).corpo, String(largo.corpo));

    const troppo = scrittaDelDorso("Un titolo lunghissimo che non finisce mai e poi mai davvero", 20, 120, larga);
    t.eq("troppo lungo si tronca al corpo minimo", troppo.corpo, CORPO_MIN_DORSO);
    t.c("coi puntini", troppo.righe[0].endsWith("…") && larga(troppo.righe[0], CORPO_MIN_DORSO) <= 120, troppo.righe[0]);

    t.eq("su un dorso troppo sottile non si scrive", scrittaDelDorso("Dune", CORPO_MIN_DORSO - 1, 200, larga).righe.length, 0);
    t.eq("un libro senza titolo non scrive «undefined»", scrittaDelDorso(undefined, 30, 200, larga).righe.length, 0);
  }

  // ---- la targa dell'autore ----------------------------------------------
  {
    // la targhetta, in maiuscolo: una riga finche' si legge, poi due, poi
    // piu' piccola; il cognome solo per un autore, e una serie coi puntini
    const intera = scrittaDellaTarghetta("Ursula K. Le Guin", 400, 40, larga, { autore: true });
    t.eq("il nome intero se entra, in maiuscolo", intera.righe.join("|"), "URSULA K. LE GUIN");
    t.eq("grande quanto la targhetta lascia", intera.corpo, Math.floor(40 * 0.62));
    const stretta = scrittaDellaTarghetta("Ursula K. Le Guin", 150, 40, larga, { autore: true });
    t.c("piu' piccolo finche' si legge su una riga", stretta.righe.length === 1 && stretta.corpo < 24 && stretta.corpo >= 15 && larga(stretta.righe[0], stretta.corpo) <= 150, `${stretta.corpo}`);
    const serie = scrittaDellaTarghetta("The Farseer Trilogy", 120, 40, larga);
    t.eq("una serie lunga va su due righe, prima di farsi minuscola su una", serie.righe.join("|"), "THE FARSEER|TRILOGY");
    t.c("e ogni riga entra", serie.righe.every((r) => larga(r, serie.corpo) <= 120) && serie.corpo <= Math.floor(40 * 0.38), `${serie.corpo}`);
    t.eq("un autore va su due righe anche lui", scrittaDellaTarghetta("Brandon Sanderson", 50, 40, larga, { autore: true }).righe.join("|"), "BRANDON|SANDERSON");
    const autore = scrittaDellaTarghetta("Christopher Paolini", 50, 40, larga, { autore: true });
    t.eq("un autore che non entra nemmeno lì: il cognome", autore.righe.join("|"), "PAOLINI");
    t.eq("anche scritto «Cognome, Nome»", scrittaDellaTarghetta("Abercrombie, Joe", 62, 40, larga, { autore: true }).righe.join("|"), "ABERCROMBIE");
    const corta = scrittaDellaTarghetta("Brandon Sanderson", 36, 40, larga);
    t.c("una serie che non entra si accorcia coi puntini", corta.righe.length === 1 && corta.righe[0].endsWith("…") && larga(corta.righe[0], corta.corpo) <= 50, corta.righe.join("|"));
    t.eq("se no niente", scrittaDellaTarghetta("Brandon Sanderson", 20, 40, larga, { autore: true }).corpo, 0);
    t.eq("e niente nome, niente scritta", scrittaDellaTarghetta("", 200, 40, larga).corpo, 0);
  }

  // ---- il tasto c'è solo dove nella sala si può entrare ------------------
  {
    t.eq("col 3D sì, anche a dito (la levetta)", salaPossibile({ webgl: true }), true);
    t.eq("senza 3D no", salaPossibile({ webgl: false }), false);
    t.eq("e senza saperlo no", salaPossibile(), false);
    // la porta nell'Ingresso dice quanti libri stanno sugli scaffali: tutti
    // quelli che la pianta mette, anche le schede senza file
    const schede = [{ id: "a" }, { id: "b", fileTolto: true, fileType: "nessuno" }, { id: "c" }];
    t.eq("la porta conta i libri degli scaffali", rigaSala(schede), "Cammina fra gli scaffali: 3 libri");
    t.eq("quanti ne mette la pianta", pianta(schede, "genere", STANZA.libri).libri, 3);
    t.eq("uno al singolare", rigaSala([{ id: "a" }]), "Cammina fra gli scaffali: 1 libro");
    t.eq("e niente zeri", rigaSala([]), "Gli scaffali ti aspettano");
  }
}
