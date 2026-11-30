import DISCWORLD, { SAGA, CICLI_NOSTRI } from "../data/discworldBooks.js";
import HORUS, { SAGA as SAGA_HH } from "../data/horusHeresy.js";
import APOCALISSE, { SAGA as SAGA_SA, FUORI as FUORI_BAKKER } from "../data/secondApocalypse.js";
import JOJO, { SAGA as SAGA_JOJO } from "../data/jojo.js";
import HELLBOY, { SAGA as SAGA_HB } from "../data/hellboy.js";
import GAUNT, { SAGA as SAGA_GG, NOVELLE as NOVELLE_GG } from "../data/gauntsGhosts.js";
import EISENHORN, { SAGA as SAGA_EI, NOVELLE as NOVELLE_EI } from "../data/eisenhorn.js";
import RAVENOR, { SAGA as SAGA_RA, NOVELLE as NOVELLE_RA } from "../data/ravenor.js";
import MALAZAN, { SAGA as SAGA_MZ } from "../data/malazan.js";
import STORMLIGHT, { SAGA as SAGA_SL, NOVELLE as NOVELLE_SL } from "../data/stormlight.js";
import MISTBORN, { SAGA as SAGA_MB, NOVELLE as NOVELLE_MB } from "../data/mistborn.js";
import LOCKWOOD, { SAGA as SAGA_LW, NOVELLE as NOVELLE_LW } from "../data/lockwood.js";
import BARTIMAEUS, { SAGA as SAGA_BT } from "../data/bartimaeus.js";
import KINGKILLER, { SAGA as SAGA_KK, NOVELLE as NOVELLE_KK } from "../data/kingkiller.js";
import ELDERLINGS, { SAGA as SAGA_RE, NOVELLE as NOVELLE_RE } from "../data/elderlings.js";
import COVENANT, { SAGA as SAGA_TC, RACCOLTA as RACCOLTA_TC, NOVELLE as NOVELLE_TC } from "../data/covenant.js";
import ENDERVERSE, { SAGA as SAGA_EV, RACCOLTA as RACCOLTA_EV } from "../data/enderverse.js";
import COSMERE_SOLI, { SAGA as SAGA_CS } from "../data/cosmereStandalones.js";
import WHEEL, { SAGA as SAGA_WT } from "../data/wheelOfTime.js";
import BLOODSWORN, { SAGA as SAGA_BS } from "../data/bloodsworn.js";
import BOUND, { SAGA as SAGA_BB, NOVELLE as NOVELLE_BB } from "../data/boundBroken.js";
import APT, { SAGA as SAGA_AP, NOVELLE as NOVELLE_AP } from "../data/shadowsOfTheApt.js";
import { LA_TRILOGIA, I_SOLI, LA_FOLLIA, TRILOGIA, A_SE, FOLLIA, UNIVERSO as MONDO_FL, NOVELLE_FOLLIA } from "../data/firstLaw.js";
import { I_FEDELI, IL_SANGUE, FEDELI, SANGUE, UNIVERSO as MONDO_BL } from "../data/banishedLands.js";
import { EMPIRE, ASCESA, KHARKANAS_LIBRI, WITNESS_LIBRI, MALAZAN_EMPIRE, PATH, KHARKANAS, WITNESS, ORDINE as ORDINE_MALAZAN } from "../data/malazanMondo.js";
import { ORDINE as ORDINE_COSMERE } from "../data/cosmereMondo.js";
import { LE_RIVELAZIONI, LE_CRONACHE, LE_LEGGENDE, ASCESA_E_CADUTA, REVELATIONS, CHRONICLES, LEGENDS, RISE, RACCOLTA as RACCOLTA_ELAN, UNIVERSO as MONDO_ELAN, NOVELLE_RIVELAZIONI, NOVELLE_CRONACHE, NOVELLE_LEGGENDE, ORDINE as ORDINE_ELAN } from "../data/elan.js";
import { GUIDE as GUIDE_40K, UNIVERSO as MONDO_40K } from "../data/warhammer40k.js";
import { sagaDalTitolo } from "./sagaDalTitolo.js";

// Riconoscere il romanzo dal titolo: i metadati degli EPUB sono spesso vuoti,
// storti o pieni di roba dell'editore («Guards! Guards! (Discworld Novels
// Book 8)»), e senza saga il glossario non si accende e il «prossimo della
// saga» non sa dove andare. Il titolo invece nel nome del file c'e' quasi
// sempre, in una forma o nell'altra.

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// dentro una stringa piu' lunga, ma solo a confine di parola: «Mort» sta in
// «Mortal Engines» come sequenza di lettere, non come titolo
function contiene(testo, chiave) {
  const i = testo.indexOf(chiave);
  if (i < 0) return false;
  const prima = i === 0 ? " " : testo[i - 1];
  const dopo = i + chiave.length >= testo.length ? " " : testo[i + chiave.length];
  return !/[a-z0-9']/.test(prima) && !/[a-z0-9']/.test(dopo);
}

// Pratchett ha scritto parecchio fuori dal Disco: senza questa lista, il
// ripiego sull'autore darebbe il glossario del Mondo Disco anche a Good
// Omens o alla Lunga Terra, dove non c'entra niente.
const FUORI_SAGA = [
  "good omens", "nation", "dodger", "the long earth", "the long war",
  "the long mars", "the long utopia", "the long cosmos", "truckers", "diggers",
  "wings", "the carpet people", "strata", "the dark side of the sun",
  "only you can save mankind", "johnny and the dead", "johnny and the bomb",
];

// LE TAVOLE. Una per saga, e da qui in poi il codice non sa piu' quale sta
// guardando: aggiungerne una terza e' scrivere un file in `data/` e una
// riga qui.
//
// Le due che ci sono adesso pero' NON si riconoscono allo stesso modo, e la
// differenza sta nell'autore. Pratchett ha scritto quasi solo Mondo Disco,
// quindi il ripiego «l'autore lo conosco, la saga gliela do lo stesso» ci
// azzecca quasi sempre (e i suoi fuori-saga stanno in un elenco). L'Eresia
// di Horus la scrivono venti autori che scrivono anche moltissimo altro:
// col ripiego sull'autore, i Gaunt's Ghosts di Abnett diventerebbero
// Eresia. Per questo `autore` li' e' `null`.
// esportate perche' il CAMMINO (`lib/cammino.js`) mostra la guida INTERA,
// non i soli libri che hai: gli serve la tavola, non il riconoscimento
export const TAVOLE = [
  { saga: SAGA, libri: DISCWORLD, ordine: (b) => b.n, autore: "pratchett", fuori: FUORI_SAGA },
  // `o` e non `n`: l'ordine e' quello del percorso CD8D, non la numerazione
  // della collana. Vedi il commento in testa a `horusHeresy.js`.
  // `parti: true` = il campo `c` di questa tavola non sono CICLI ma i
  // capitoli di una storia sola, letti in fila. Lo dichiara la tavola
  // perche' dai dati non si distingue (vedi `parteDiUnaStoria`).
  { saga: SAGA_HH, libri: HORUS, ordine: (b) => b.o, autore: null, fuori: [], parti: true, universo: "Warhammer 40K" },
  // Bakker sta in mezzo ai due: ha scritto quasi solo questa saga — quindi
  // il ripiego sull'autore vale, coi suoi thriller in `fuori` — ma i titoli
  // non sono insegne inconfondibili («The Great Ordeal»), quindi il
  // riconoscimento per titolo resta `stretto` e chiede l'autore.
  { saga: SAGA_SA, libri: APOCALISSE, ordine: (b) => b.n, autore: "bakker", fuori: FUORI_BAKKER },
  // JoJo: i volumi che nel nome non dicono la saga (vedi `data/jojo.js`).
  // Niente ripiego sull'autore: Araki ha scritto anche altro
  { saga: SAGA_JOJO, libri: JOJO, ordine: (b) => b.n, autore: null, fuori: [], intera: false },
  // Hellboy: l'ordine della Comics Beat, riconosciuto per FORME e non per
  // titoli (vedi `data/hellboy.js` e `perForma` qui sotto)
  // `inFila`: sullo scaffale si legge in fila, nell'ordine della guida, e
  // non diviso per serie (scelto dal lettore: «se hellboy è tutto ordinato
  // li voglio in ordine di lettura»): la guida alterna Hellboy, B.P.R.D. e
  // le altre serie, e i ripiani per serie la spezzavano
  { saga: SAGA_HB, libri: HELLBOY, ordine: (b) => b.o ?? null, autore: null, fuori: [], forme: true, inFila: true },
  // Gaunt's Ghosts (vedi `data/gauntsGhosts.js`): una storia sola in
  // quattro cicli, quindi a capitoli come l'Eresia, e niente ripiego
  // sull'autore — Abnett scrive anche Eisenhorn e l'Eresia
  { saga: SAGA_GG, libri: GAUNT, ordine: (b) => b.o, autore: null, fuori: [], parti: true, universo: "Warhammer 40K", novelle: NOVELLE_GG },
  // Eisenhorn e Ravenor (vedi `data/eisenhorn.js`, `data/ravenor.js`):
  // serie semplici, e niente ripiego sull'autore per la stessa ragione
  { saga: SAGA_EI, libri: EISENHORN, ordine: (b) => b.o, autore: null, fuori: [], universo: "Warhammer 40K", novelle: NOVELLE_EI },
  { saga: SAGA_RA, libri: RAVENOR, ordine: (b) => b.o, autore: null, fuori: [], universo: "Warhammer 40K", novelle: NOVELLE_RA },
  // le altre saghe del 40K e i romanzi a se' (vedi `data/warhammer40k.js`)
  ...GUIDE_40K.map((g) => ({ saga: g.saga, libri: g.libri, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_40K })),
  // Malazan e Stormlight (vedi `data/malazan.js`, `data/stormlight.js`):
  // serie semplici, l'autore su ogni volume (Erikson e Sanderson scrivono
  // anche altre serie nello stesso mondo)
  { saga: SAGA_MZ, libri: MALAZAN, ordine: (b) => b.o, autore: null, fuori: [], universo: "Malazan" },
  { saga: SAGA_SL, libri: STORMLIGHT, ordine: (b) => b.o, autore: null, fuori: [], universo: "Cosmere", novelle: NOVELLE_SL },
  // Mistborn e Lockwood (vedi `data/mistborn.js`, `data/lockwood.js`)
  { saga: SAGA_MB, libri: MISTBORN, ordine: (b) => b.o, autore: null, fuori: [], universo: "Cosmere", novelle: NOVELLE_MB },
  { saga: SAGA_LW, libri: LOCKWOOD, ordine: (b) => b.o, autore: null, fuori: [], novelle: NOVELLE_LW },
  // Bartimaeus e Kingkiller (vedi `data/bartimaeus.js`, `data/kingkiller.js`)
  { saga: SAGA_BT, libri: BARTIMAEUS, ordine: (b) => b.o, autore: null, fuori: [] },
  { saga: SAGA_KK, libri: KINGKILLER, ordine: (b) => b.o, autore: null, fuori: [], novelle: NOVELLE_KK },
  // il mondo di Robin Hobb: cinque serie come cicli (vedi `data/elderlings.js`)
  { saga: SAGA_RE, libri: ELDERLINGS, ordine: (b) => b.o, autore: null, fuori: [], novelle: NOVELLE_RE },
  // il resto del Cosmere e del mondo di Malazan: guide dello stesso
  // `universo` di Mistborn, Stormlight e del Libro dei Caduti, come il 40K
  // (vedi `data/cosmereStandalones.js`, `data/malazanMondo.js`)
  { saga: SAGA_CS, libri: COSMERE_SOLI, ordine: (b) => b.o, autore: null, fuori: [], universo: "Cosmere" },
  { saga: MALAZAN_EMPIRE, libri: EMPIRE, ordine: (b) => b.o, autore: null, fuori: [], universo: "Malazan" },
  { saga: PATH, libri: ASCESA, ordine: (b) => b.o, autore: null, fuori: [], universo: "Malazan" },
  { saga: KHARKANAS, libri: KHARKANAS_LIBRI, ordine: (b) => b.o, autore: null, fuori: [], universo: "Malazan" },
  { saga: WITNESS, libri: WITNESS_LIBRI, ordine: (b) => b.o, autore: null, fuori: [], universo: "Malazan" },
  // le altre saghe grandi (vedi i loro file in `data/`)
  { saga: SAGA_WT, libri: WHEEL, ordine: (b) => b.o, autore: null, fuori: [] },
  { saga: SAGA_AP, libri: APT, ordine: (b) => b.o, autore: null, fuori: [], novelle: NOVELLE_AP },
  { saga: TRILOGIA, libri: LA_TRILOGIA, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_FL },
  { saga: A_SE, libri: I_SOLI, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_FL },
  { saga: FOLLIA, libri: LA_FOLLIA, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_FL, novelle: NOVELLE_FOLLIA },
  { saga: FEDELI, libri: I_FEDELI, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_BL },
  { saga: SANGUE, libri: IL_SANGUE, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_BL },
  // il mondo di Elan di Sullivan: quattro serie, quattro guide (`data/elan.js`),
  // tutte nella raccolta scelta dal lettore (`raccolta`)
  { saga: REVELATIONS, libri: LE_RIVELAZIONI, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_ELAN, raccolta: RACCOLTA_ELAN, novelle: NOVELLE_RIVELAZIONI },
  { saga: CHRONICLES, libri: LE_CRONACHE, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_ELAN, raccolta: RACCOLTA_ELAN, novelle: NOVELLE_CRONACHE },
  { saga: LEGENDS, libri: LE_LEGGENDE, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_ELAN, raccolta: RACCOLTA_ELAN, novelle: NOVELLE_LEGGENDE },
  { saga: RISE, libri: ASCESA_E_CADUTA, ordine: (b) => b.o, autore: null, fuori: [], universo: MONDO_ELAN, raccolta: RACCOLTA_ELAN },
  // Thomas Covenant e l'Enderverse: una guida sola, le serie come cicli
  // (come gli Elderlings), numerata col mondo e nella raccolta del lettore
  // (vedi `data/covenant.js`, `data/enderverse.js`)
  { saga: SAGA_TC, libri: COVENANT, ordine: (b) => b.o, autore: null, fuori: [], raccolta: RACCOLTA_TC, novelle: NOVELLE_TC },
  { saga: SAGA_EV, libri: ENDERVERSE, ordine: (b) => b.o, autore: null, fuori: [], raccolta: RACCOLTA_EV },
  { saga: SAGA_BS, libri: BLOODSWORN, ordine: (b) => b.o, autore: null, fuori: [] },
  { saga: SAGA_BB, libri: BOUND, ordine: (b) => b.o, autore: null, fuori: [], novelle: NOVELLE_BB },
];

// I MONDI CON UN ORDINE DI LETTURA: l'ordine in cui si leggono insieme le
// guide di un `universo` (vedi `camminoDelMondo` in `cammino.js`). Solo
// dove una fonte lo dice: un mondo senza ordine resta le sue guide.
export const MONDI = [
  { universo: "Malazan", nome: "Tutto Malazan", ordine: ORDINE_MALAZAN },
  { universo: "Cosmere", nome: "Tutto il Cosmere", ordine: ORDINE_COSMERE },
  // l'ordine che consiglia l'autore, non quello di uscita
  { universo: MONDO_ELAN, nome: "Tutto il mondo di Elan", ordine: ORDINE_ELAN, perData: false },
];

// IL POSTO DI UN VOLUME NEL SUO MONDO (1, 2, 3… nell'ordine del mondo), per
// chi tiene una raccolta numerata col mondo e non serie per serie. Chiesto
// dal lettore col cammino di «Tutto Malazan» aperto: «riesci a fare si'
// che possa sistemare la libreria pero' con il tutto malazan?», e scelto da
// lui lo scaffale in fila. Prima un mondo non rinumerava mai.
let posizioni = null;
const posizioniDeiMondi = () => {
  if (posizioni) return posizioni;
  posizioni = new Map();
  for (const m of MONDI) {
    m.ordine.forEach(([guida, titolo], i) => {
      const voce = TAVOLE.find((t) => t.saga === guida)?.libri.find((v) => v.t === titolo);
      posizioni.set(`${guida}\u0000${titolo}`, { universo: m.universo, mondo: i + 1, serie: voce?.o ?? null });
    });
  }
  return posizioni;
};
export const posizioneNelMondo = (guida, titolo) => posizioniDeiMondi().get(`${guida}\u0000${titolo}`) || null;

// I MONDI CHE LA TUA BIBLIOTECA NUMERA COL MONDO, decisi sullo STATO dei
// volumi e non su un interruttore: fra i libri riconosciuti in una guida di
// un mondo, quelli scritti col posto nel mondo contro quelli scritti col
// numero della serie (dove i due coincidono non dice niente). Viaggia da
// solo col numero dei volumi, e «Mettili in ordine» lo accende.
export function universiNumerati(libri = [], riconosce = (b) => riconosci({ title: b?.title, author: b?.author, saga: b?.saga })) {
  const conti = new Map();
  for (const b of libri) {
    const r = riconosce(b);
    if (!r?.titolo) continue;
    const p = posizioneNelMondo(r.saga, r.titolo);
    if (!p || p.mondo === p.serie) continue;
    const n = Number(b.sagaOrder);
    const c = conti.get(p.universo) || { mondo: 0, serie: 0 };
    if (n === p.mondo) c.mondo += 1;
    else if (n === p.serie) c.serie += 1;
    conti.set(p.universo, c);
  }
  return new Set([...conti].filter(([, c]) => c.mondo > c.serie).map(([u]) => u));
}

// il numero da scrivere su un volume riconosciuto: quello del mondo dove la
// biblioteca numera col mondo, se no quello della guida
export function numeroPerLaBiblioteca(trovato, numerati) {
  const p = trovato?.titolo ? posizioneNelMondo(trovato.saga, trovato.titolo) : null;
  return p && numerati?.has(p.universo) ? p.mondo : trovato?.sagaOrder ?? null;
}

// I capitoli di tutte le guide, in minuscolo: `parteDiUnaStoria` guarda
// qui per sapere se una Serie scritta su un libro e' una parte di un
// cammino nostro o un ciclo del lettore. Si costruisce una volta sola
// dalle tavole, cosi' una guida nuova entra da se'.
// E IL VALORE E' IL POSTO NELLA GUIDA, non un semplice «c'e'». I capitoli
// hanno un ordine — il loro, quello in cui la storia li incontra — e non e'
// quello dei volumi che possiedi: i racconti un numero di lettura non ce
// l'hanno, quindi ordinando i capitoli sul primo volume numerato «Part 12»
// finiva prima di «Part 4» (preso al banco, non rileggendo il codice).
// L'ordine della tavola invece e' la guida stessa.
export const PARTI_DI_GUIDA = new Map(
  TAVOLE.filter((t) => t.parti)
    .flatMap((t) => t.libri.map((v) => String(v.c || "").trim().toLowerCase()))
    .filter(Boolean)
    .map((nome, i) => [nome, i])
    .filter(([nome], i, tutti) => tutti.findIndex(([n]) => n === nome) === i)
);

// I titoli lunghi per primi, e da TUTTE le tavole insieme: «Garro» non
// deve prendersi «Garro: Knight of the Grey». Oggi quella coppia la
// fermerebbe anche la regola della copertura — l'antologia non porta
// l'autore, e «garro» copre un quinto di quel campo — ma l'ordine e' una
// difesa che non dipende dalla copertura: nel Mondo Disco una coppia cosi'
// non c'e', e il giorno che arriva non deve dipendere dall'ordine con cui
// e' scritto un file.
// UN LIBRO PUO' AVERE PIU' NOMI, e si dichiarano a mano. Il titolo si cerca
// DENTRO il campo, quindi «The Darkness That Comes Before» non combacia con
// un file che si chiama «Darkness That Comes Before» — che e' esattamente
// come e' scritto quello del lettore. Togliere l'articolo a TUTTI i titoli
// sarebbe la cura sbagliata: «The Truth» del Mondo Disco diventerebbe
// «truth», che sta dentro qualunque titolo. Gli alias invece li mette chi
// scrive la tavola, uno per uno, dove sa che sono innocui.
//
// E A PARITA' DI LUNGHEZZA, DUE REGOLE (chieste da Eisenhorn e Ravenor):
// - il NOME DI UNA SAGA si prova per ultimo: «Eisenhorn 01 - Xenos» e'
//   Xenos, e «Ravenor 02 - Ravenor Returned» non e' il primo Ravenor. Il
//   nome della saga sta nel file come etichetta, il titolo e' l'altro;
// - un titolo che una guida nomina come CONTORNO (il prologo dell'Eresia:
//   Eisenhorn, Malleus, Hereticus) e un'altra come sua TAPPA e' della
//   seconda. Il cammino dell'Eresia lo ritrova lo stesso, per titolo.
const NOMI_DI_SAGA = new Set(TAVOLE.map((t) => norm(t.saga)));
// le stesse specie di `fuoriDallaStoria` e `lettureDiSfondo` qui sotto,
// che a questo punto del modulo non esistono ancora
const contorno = (v) => v.tipo === "prologo" || v.tipo === "fuori" || v.sfondo === true;
const INDICE = TAVOLE.filter((tav) => !tav.forme).flatMap((tav) =>
  tav.libri.flatMap((b) =>
    [b.t, ...(b.alias || [])].map((nome) => ({ ...b, k: norm(nome), tav }))
  )
).sort(
  (a, b) =>
    Number(NOMI_DI_SAGA.has(a.k)) - Number(NOMI_DI_SAGA.has(b.k)) ||
    b.k.length - a.k.length ||
    Number(contorno(a)) - Number(contorno(b))
);

// LE TAVOLE PER FORME (Hellboy). Il nome si riduce una volta: minuscole,
// niente apostrofi («Pirate's» = «pirates»), «&» = «and»,
// «B.P.R.D.» = «bprd», e ogni numero di volume — «v03», «Vol. 3», «Volume
// 03», «Omnibus03» — diventa «v3». Una forma con «~» davanti vale solo se
// l'universo e' scritto da qualche parte (titolo, autore, saga): sono i
// titoli che un altro libro potrebbe portare.
export const formaDi = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bb p r d\b/g, "bprd")
    .replace(/\bomnibus\s*0*(\d+)\b/g, "omnibus v$1")
    .replace(/\b(?:v|vol|volume)\s*0*(\d+)\b/g, "v$1")
    .replace(/\s+/g, " ")
    .trim();
const UNIVERSO = /\b(?:hellboy|mignola|bprd|abe sapien|lobster johnson|witchfinder|edward grey|koshchei)\b/;
const FORME = TAVOLE.filter((tav) => tav.forme).flatMap((tav) =>
  tav.libri.map((b) => ({
    ...b,
    tav,
    re: b.forme.map((f) => ({ largo: f.startsWith("~"), re: new RegExp(f.replace(/^~/, "")) })),
  }))
);
// LE FORME SI PROVANO SUL TITOLO, e autore e saga sono solo il contesto
// delle forme larghe: con la saga dentro, «Lobster Johnson Omnibus v02»
// scritto nella saga «Lobster Johnson Omnibus» si leggeva come il primo
// (la saga, senza numero, combaciava con «omnibus» non seguito da «v2»).
export function perForma(titolo, ...contesto) {
  const s = formaDi(titolo);
  if (!s) return null;
  const suo = UNIVERSO.test(formaDi([titolo, ...contesto].filter(Boolean).join(" ")));
  return FORME.find((b) => b.re.some((f) => (suo || !f.largo) && f.re.test(s))) || null;
}

// IL CONTENIMENTO NON BASTA MAI.
//
// L'Eresia lo sapeva da subito: sedici delle sue voci sono parole comuni —
// «Scars», «Mortis», «Betrayer», «Fulgrim» — e venti autori diversi la
// scrivono mentre scrivono anche moltissimo altro: presa per contenimento,
// «Scars» si mangerebbe «Scars of the Past» di chiunque. Il Mondo Disco
// invece per un pezzo e' stato una tavola «larga», col ragionamento che i
// suoi titoli fossero distintivi. Non lo erano: misurato su 37 titoli di
// altri autori che ne contengono uno del Disco («The Truth About Cats»,
// «Mort Cinder», «Eric Clapton: The Autobiography»), 37 su 37 finivano nel
// Disco, ANCHE con l'autore sbagliato scritto accanto — e da li' «Prima di
// cominciare» e «Chi e' costui?» li avrebbero raccontati come volumi del
// Disco.
//
// Ogni tavola chiede quindi un secondo segnale, e ne basta uno dei due: o
// l'AUTORE conferma, o il titolo e' il GROSSO di quello che c'e' scritto.
// L'autore si cerca anche nel campo, perche' nei nomi dei file ci sta quasi
// sempre e nei metadati quasi mai.
const cognome = (a) => norm(a).split(" ").filter(Boolean).pop() || "";

// Il rumore dell'editore e del file — «(The Horus Heresy Book 24)»,
// «.epub», il numero della collana — non e' titolo, e non deve contare
// quando si misura quanto del campo il titolo copre. Senza questa
// ripulita, «Betrayer (Horus Heresy 24).epub» non si riconoscerebbe: il
// titolo sarebbe un terzo di quel che c'e' scritto.
// «The Horus Heresy» nel nome del file si scrive in tutt'e due i modi, e
// spesso senza l'articolo: cercando la forma intera, «Betrayer (Horus
// Heresy 24).epub» restava con mezza saga attaccata al titolo e non si
// riconosceva piu'.
const senzaArticolo = (s) => norm(s).replace(/^(the|il|lo|la|i|gli|le)\s+/, "");

const senzaRumore = (campo, saga) =>
  campo
    .replace(senzaArticolo(saga), " ")
    .replace(/\b(book|vol|volume|no|n)\s*\d+\b/g, " ")
    // «Novels» e «Series» sono rumore come «Book 4»: senza, «Mort (Discworld
    // Novels Book 4)» senza autore copriva meno di meta' del campo e cinque
    // titoli corti del Disco non si riconoscevano piu' (misurato)
    .replace(/\b(epub|mobi|azw3|pdf|retail|ebook|novels?|series)\b/g, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// meta' e' la soglia: sotto, quel titolo e' una citazione dentro una frase
// piu' lunga, non il titolo del libro che hai in mano
const COPERTURA = 0.5;

// E LE PAROLINE NON SONO IL TITOLO.
//
// Segnalato guardando i «Fuori dal percorso»: «anche Garro the Knight of
// Grey non dovrebbe essere fuori percorso», e poi «controlla bene perche'
// tutti questi racconti o libri sono presenti nella guida». Aveva ragione
// su tutt'e due: la tavola scrive «Garro: Knight of THE Grey», il suo file
// «Garro: Knight of Grey», e per il contenimento sono due titoli diversi.
//
// Non e' un alias che manca, ed e' la misura a dirlo: provando le forme in
// cui un file vero si presenta — l'articolo interno caduto, quello
// iniziale caduto, i due punti diventati un trattino, «and» diventato «&» —
// **37 grafie su 71 titoli non si riconoscevano**. Aggiungerne una per una
// vuol dire rincorrere per sempre chi impacchetta i file.
//
// Quindi si confrontano le PAROLE PIENE: articoli e congiunzioni via da
// tutt'e due i lati, e il resto deve combaciare come prima, nello stesso
// ordine e a confine di parola.
//
// **E SERVE UN PAVIMENTO DI DUE PAROLE**, che e' quel che tiene in piedi la
// regola: senza, «The Truth» del Mondo Disco diventerebbe «truth», che sta
// dentro qualunque titolo — la stessa trappola per cui gli articoli non si
// tolgono a tappeto. Il prezzo e' dichiarato: «The Unforgiven» e «The
// Primarchs» scritti senza articolo restano fuori, perche' quel che
// avanza e' una parola sola.
const PAROLINE = /\b(the|a|an|of|and|to|in|on|for)\b/g;
const PAROLE_PIENE = 2;
const scheletro = (s) => s.replace(PAROLINE, " ").replace(/\s+/g, " ").trim();

// LO SCHELETRO DI UNA VOCE DELLA TAVOLA SI FA UNA VOLTA SOLA, e quello del
// titolo una volta per libro (chiesto dal lettore: «rendi l'app piu' veloce
// nel caricamento»). Rifarli per ogni coppia libro-voce era il grosso
// dell'Ingresso: misurato con 650 libri e il processore rallentato quattro
// volte, ~400 ms solo qui dentro per riconoscere la biblioteca. `null` =
// sotto il pavimento delle due parole, cioe' «non si confronta».
const SCHELETRI = new Map();
function nudoDi(chiave) {
  let nudo = SCHELETRI.get(chiave);
  if (nudo === undefined) {
    const s = scheletro(chiave);
    nudo = s.split(" ").filter(Boolean).length < PAROLE_PIENE ? null : s;
    SCHELETRI.set(chiave, nudo);
  }
  return nudo;
}

function combaciaScheletro(campo, chiave, scheletroCampo) {
  const nudo = nudoDi(chiave);
  if (!nudo) return false;
  return contiene(scheletroCampo ?? scheletro(campo), nudo);
}

// i cognomi di chi ha scritto la voce: l'autore del volume e i suoi
// coautori (`co`: gli ultimi tre della Ruota li ha finiti Sanderson), se no
// quello della tavola intera
const cognomiDi = (voce) => (voce.a ? [voce.a, ...(voce.co || [])].map(cognome) : [voce.tav.autore || ""]).filter(Boolean);
const scrittoDa = (voce, autoreNorm, campo) => cognomiDi(voce).some((c) => autoreNorm.includes(c) || campo.includes(c));

// l'autore della voce c'e' ed e' quello scritto nel libro
function confermato(voce, autoreNorm, campo) {
  return scrittoDa(voce, autoreNorm, campo);
}

function combacia(campo, voce, autoreNorm, scheletroCampo) {
  if (!contiene(campo, voce.k) && !combaciaScheletro(campo, voce.k, scheletroCampo)) return false;
  // l'autore del volume se la tavola lo scrive volume per volume (l'Eresia,
  // a venti mani), altrimenti quello della tavola intera
  if (scrittoDa(voce, autoreNorm, campo)) return true;
  // UN AUTORE SBAGLIATO E' UNA PROVA; UN AUTORE MANCANTE NON E' NIENTE.
  // Se sappiamo di chi e' il libro e chi ce lo porta dice un altro nome,
  // non e' quello: «Betrayer» di chiunque altro non e' il Betrayer
  // dell'Eresia. Ma meta' degli ePub l'autore non ce l'ha, e li' il
  // silenzio non deve valere come smentita.
  if (cognomiDi(voce).length && autoreNorm) return false;
  const nudo = senzaRumore(campo, voce.tav.saga);
  return voce.k.length >= nudo.length * COPERTURA;
}

// QUEL CHE LA GUIDA DICHIARA FUORI DALLA STORIA.
//
// Una guida porta due specie di tappe. Le une sono la storia: i romanzi
// dell'Eresia e le antologie da cui si pescano i racconti. Le altre stanno
// nel percorso per accompagnarla e la guida stessa lo dice — il PROLOGO
// sono quattro percorsi ALTERNATIVI (ne leggi uno, non tutti e tredici i
// libri) e i sette titoli 40K li marca «fuori dall'Eresia».
//
// Segnalato dal lettore con lo scaffale in mano: «non mi convince che i
// libri opzionali me li metti tu come parte di qualcosa quando io voglio
// metterli solo che facciano parte dell'universo di Warhammer 40K». Aveva
// ragione alla lettera: «Night Lords Omnibus» — che la tavola marca
// «40k, fuori dall'Eresia» — gli finiva sotto «Part 4 · The Lion and the
// Prince», cioe' l'app gli diceva che quel libro e' un capitolo di una
// storia di cui la guida dichiara che non fa parte.
//
// Il concetto c'era gia' e lo usava `prossimoPasso` (un passo non si
// propone mai su queste due specie): mancava di qua, dove si decide cosa
// si SCRIVE addosso al libro. Una riga sola adesso, o le due meta'
// possono divergere senza che nessun errore lo dica.
export const fuoriDallaStoria = (voce) =>
  voce?.tipo === "prologo" || voce?.tipo === "fuori";

// E FRA QUESTE DUE SPECIE NE STA UNA TERZA: chi la guida non colloca in un
// PUNTO della storia, ma nomina come lettura di contorno.
//
// La distinzione l'ha fatta il lettore, guardando lo scaffale, in due
// messaggi: «Scythes of the Emperor appartiene alla parte 5, the Hunt for
// Magnus appartiene alla parte 8 cosi' come Battle of the Fang», e poi
// «anche eisenhorn lascialo senza parte e gli altri omnibus che sono
// segnati solo come riempitivi della saga: quelli li metti sotto
// l'universo del 40K ma non sotto la Heresy». Ha ragione, e i due gruppi
// sono diversi davvero: «Battle of the Fang» e' un romanzo solo, che la
// guida mette accanto alla parte dei Wolves perche' e' li' che quella
// storia si incrocia coll'Eresia; «Night Lords Omnibus» e' una serie
// intera, e nessun capitolo e' un posto dove sta — la guida lo nomina per
// dire «se ti va, questi qui». Il prologo e' di sfondo per mestiere
// (quattro percorsi ALTERNATIVI, la fondazione del 40K), e lo dice gia'
// il suo `tipo`; gli omnibus lo dichiarano con `sfondo` nella tavola.
//
// E SI CHIEDE ALLA TAVOLA, non al titolo: cercare «omnibus» dentro il
// nome funzionerebbe oggi sui tre che ci sono e sbaglierebbe il giorno che
// una guida nomina una raccolta chiamata altrimenti — e' la regola di
// `tipo`, che la nota non si legge con un'espressione.
export const lettureDiSfondo = (voce) =>
  voce?.tipo === "prologo" || voce?.sfondo === true;

// IL CAPITOLO COL SUO POSTO NELLA GUIDA, pronto per lo scaffale. Sta qui e
// non nel componente per la ragione di sempre: un test in Node non importa
// un `.jsx`, e qui c'e' qualcosa da difendere — l'ordine dei capitoli non
// si puo' prendere dai volumi che possiedi (un racconto non ha numero di
// lettura, e il suo capitolo scivolerebbe in fondo) ne' dai nomi (in
// alfabetico «Part 12» viene prima di «Part 4»).
// E I MODI DI NON AVERE UN CAPITOLO SONO DUE, E VOGLIONO DUE NOMI. La
// guida non colloca affatto il libro — e allora «Fuori dal percorso» e' la
// verita', ed e' l'informazione che quel nome deve dare — oppure lo nomina
// come lettura di contorno, e allora quel nome sarebbe falso: nel percorso
// ci sta, i suoi dorsi ne portano perfino il numero (13.01, 20.01, 20.02).
// Segnalato con lo scaffale in mano, coi tre sotto quel titolo: «questi 3
// non dovrebbero essere fuori dal percorso».
//
// CHI CI STA DENTRO PERO' E' CAMBIATO DUE VOLTE, e la seconda l'ha detta
// il lettore stesso: per un giorno qui e' finito TUTTO quel che la guida
// dichiara fuori dall'Eresia — compresi i romanzi che la guida mette
// accanto a una parte precisa — e su quelli il gruppo toglieva
// un'informazione vera («Scythes of the Emperor appartiene alla parte 5»).
// Il gruppo non era sbagliato, era sbagliato chi ci metteva dentro: ci
// stanno le LETTURE DI SFONDO e basta.
export const FUORI_STORIA = "Letture di sfondo";

// e sta DOPO ogni capitolo, perche' la storia viene prima del contorno.
// I valori di `PARTI_DI_GUIDA` sono l'indice della PRIMA comparsa nella
// tavola — Part 12 vale 71 — quindi `size` (13) non e' «dopo tutti»: con
// quello il gruppo si infilava in mezzo alla guida, e il test lo dava per
// buono perche' chiedeva `>= size`.
const DOPO_I_CAPITOLI = Math.max(0, ...PARTI_DI_GUIDA.values()) + 1;

export const capitoloDi = (riconosciuto) => {
  const nome = String(riconosciuto?.parte || "").trim();
  if (nome) return { nome, ordine: PARTI_DI_GUIDA.get(nome.toLowerCase()) ?? null };
  // `guida` e non `titolo`: un Pratchett si riconosce eccome, ma la sua
  // tavola capitoli non ne dichiara — li' un capitolo non ce l'ha NESSUNO,
  // e questo gruppo non deve nemmeno esistere.
  if (!riconosciuto?.guida) return null;
  return { nome: FUORI_STORIA, ordine: DOPO_I_CAPITOLI };
};

// IL RICONOSCIMENTO SI RICORDA (chiesto dal lettore: «la ricerca e la
// visualizzazione delle copertine sono lente»). `riconosci` scorre l'indice
// intero delle tavole per ogni libro, e lo scaffale, l'Ingresso, la
// deduzione e il cammino lo richiedono sugli stessi titoli a ogni giro:
// misurato con 400 libri e il processore rallentato quattro volte, 230 ms
// all'apertura della Libreria solo qui dentro. La risposta e' una funzione
// PURA di titolo e autore sopra tavole che spediamo noi, quindi a chiave
// uguale e' uguale per sempre, e un titolo corretto a mano cambia la
// chiave. Il nome del file resta fuori dalla memoria: lo passa solo
// l'import, una volta per libro. Si torna una COPIA: chi la riceve la puo'
// guardare e spargere, e un oggetto condiviso toccato da uno cambierebbe
// la risposta a tutti gli altri senza che nessun errore lo dica.
const RICONOSCIUTI = new Map();

export function riconosci({ title, author, fileName, saga } = {}) {
  if (fileName) return riconosciDaCapo({ title, author, fileName, saga });
  const chiave = `${title || ""}\u0000${author || ""}\u0000${saga || ""}`;
  let r = RICONOSCIUTI.get(chiave);
  if (r === undefined) {
    r = riconosciDaCapo({ title, author, saga });
    RICONOSCIUTI.set(chiave, r);
  }
  return r && { ...r };
}

// LA SAGA SCRITTA E' SOLO CONTESTO, e solo per le forme «~»: una scheda che
// il lettore ha messo in «Hellboy» e si chiama «The Wild Hunt v3-522» e'
// l'Omnibus 3, anche se nel titolo l'universo non c'e'.
function riconosciDaCapo({ title, author, fileName, saga } = {}) {
  const perF = perForma(title, author, saga) || (fileName ? perForma(fileName, author, saga) : null);
  if (perF) return { ...rispostaDi(perF), forma: true };
  const campi = [title, fileName].filter(Boolean).map(norm);
  const chiAutore = norm(author);
  for (const campo of campi) {
    const scheletroCampo = scheletro(campo);
    for (const b of INDICE) {
      if (!combacia(campo, b, chiAutore, scheletroCampo)) continue;
      // LO STESSO TITOLO IN DUE GUIDE: vince quella il cui autore e' scritto
      // nel libro. «Legacies of Betrayal» e' un'antologia dell'Eresia (senza
      // autore: a venti mani) e il terzo di Witness di Erikson
      if (!confermato(b, chiAutore, campo)) {
        const suo = INDICE.find((x) => x !== b && x.k === b.k && confermato(x, chiAutore, campo) && combacia(campo, x, chiAutore, scheletroCampo));
        if (suo) return rispostaDi(suo);
      }
      return rispostaDi(b);
    }
  }
  return dallAutore(campi, chiAutore);
}

function rispostaDi(b) {
  return {
    saga: b.tav.saga,
    sagaOrder: b.tav.ordine(b) ?? null,
    // UNA GUIDA SA DUE COSE DIVERSE, E IL CAMPO SERIE NE TIENE UNA SOLA.
    //
    // Chiesto dal lettore guardando il suo scaffale: «vorrei che questi
    // libri fossero identificati come parte della Horus Heresy
    // dell'universo 40K, ma che comunque ce ne sono altre di serie al
    // suo interno e non solo quella, e potrei volerle aggiungere in
    // futuro». Sono TRE livelli — universo, storia, capitoli — e i campi
    // sono DUE: `saga` e `series`.
    //
    // Finche' le tredici parti stavano in `series`, il posto per dire
    // «questa e' l'Eresia» non c'era: se lo prendevano loro. E il giorno
    // che sotto «Warhammer 40K» arrivano i Gaunt's Ghosts, «Prima di
    // cominciare» — che restringe il racconto alla SERIE — sull'Eresia
    // ripiegherebbe sulla saga intera e racconterebbe anche quelli.
    //
    // Quindi nel campo va la STORIA (il nome della tavola) e il CAPITOLO
    // torna a essere quel che e': un fatto della guida, che si legge
    // dalla tavola quando serve — sullo scaffale, come terzo livello.
    // E' la stessa regola di `tipo`: quel che la guida sa non si scrive
    // addosso al libro, si chiede alla guida.
    //
    // E QUEL CHE LA GUIDA DICHIARA FUORI DALLA STORIA NON PRENDE LA
    // STORIA: resta nell'universo (la saga) e basta. Non e' un volume
    // dell'Eresia — la guida lo dice lei — quindi «Prima di
    // cominciare» non deve raccontarlo insieme ai romanzi dell'Eresia.
    ciclo: fuoriDallaStoria(b) ? null : b.tav.parti ? b.tav.saga : b.c,
    // MA IL CAPITOLO SI', PER CHI LA GUIDA METTE IN UN PUNTO: «Scythes
    // of the Emperor appartiene alla parte 5, the Hunt for Magnus
    // appartiene alla parte 8 cosi' come Battle of the Fang». Quel
    // che il lettore aveva fatto togliere e' cio' che SCRIVIAMO
    // addosso al suo libro — la Serie, un campo suo — e il capitolo
    // non e' un campo: e' dove la guida li mette, e li' ce li mette
    // per davvero (i loro dorsi ne portano il numero). Sullo scaffale
    // i due livelli insieme dicono la verita' intera: sotto «Volumi a
    // se'», perche' la storia non sono loro, e dentro «Part 5»,
    // perche' il percorso li colloca li'.
    //
    // Le LETTURE DI SFONDO no, e le separa lo stesso lettore: «anche
    // eisenhorn lascialo senza parte e gli altri omnibus». Un capitolo
    // non e' un posto dove sta una serie intera — vanno nel gruppo
    // loro (vedi `FUORI_STORIA`), sotto l'universo e non dentro la
    // storia.
    parte: b.tav.parti && !lettureDiSfondo(b) ? b.c || null : null,
    // «questo libro e' una tappa di una GUIDA», che non e' «lo
    // riconosco»: senza, lo scaffale non saprebbe distinguere una
    // lettura di sfondo da un volume che la guida non conosce affatto
    // — e li chiamerebbe con lo stesso nome
    guida: !!b.tav.parti,
    // «LA GUIDA TI CHIEDE DI LEGGERLO COME TAPPA DELLA STORIA?», e la
    // risposta e' il NUMERO DI LETTURA: la tavola lo da' ai romanzi
    // del cammino e lo nega a tutto il resto — il prologo (quattro
    // percorsi ALTERNATIVI), le antologie (ci stai dentro un racconto
    // alla volta), i sette titoli che la guida stessa marca «fuori
    // dall'Eresia». E' scritto da un pezzo in testa a
    // `horusHeresy.js`; qui gli si da' un nome, invece di rileggerlo
    // ogni volta dalla forma dei dati.
    passo: (b.tav.ordine(b) ?? null) != null,
    titolo: b.t,
  };
}

// il titolo non si riconosce ma l'autore si': saga senza numero, che e'
// comunque meglio di niente — il glossario si accende lo stesso. Vale solo
// per le tavole che un autore proprio ce l'hanno.
function dallAutore(campi, chiAutore) {
  for (const tav of TAVOLE) {
    if (!tav.autore || !chiAutore.includes(tav.autore)) continue;
    if (campi.some((campo) => tav.fuori.some((t) => contiene(campo, t)))) continue;
    // e qui la guida non ha collocato niente: si sa solo di chi e' il libro
    // `passo: false` qui non vuol dire «la guida non te lo chiede»: vuol
    // dire che non ha collocato niente. Le due cose le distingue `titolo`,
    // ed e' quel che `contornoDiUnaGuida` guarda per primo.
    return {
      saga: tav.saga,
      sagaOrder: null,
      ciclo: null,
      parte: null,
      guida: false,
      passo: false,
      titolo: null,
    };
  }
  return null;
}

// UN VOLUME CHE LA GUIDA NON CONTA COME TAPPA NON E' «IL PROSSIMO PASSO».
//
// Segnalato con l'Ingresso in mano: «perche' come prossimo passo per il 40K
// mi suggerisce Night Lords invece del numero successivo dopo Mechanicum?
// Night Lords e' solo successivo alla Horus Heresy». Ha ragione, e lo dice
// la tavola stessa: quel volume lo marca «40k, fuori dall'Eresia» e non gli
// da' nessun numero di lettura — la guida lo nomina per dire «se ti va,
// questi qui», non per metterlo in fila fra due romanzi.
//
// IL CONCETTO C'ERA GIA', DA UN'ALTRA PARTE, ed e' la terza volta che si
// ripete questa lezione: `prossimoPasso` (la pagina del cammino) un passo su
// queste specie non lo propone mai, e `nextInSaga` — che risponde alla
// STESSA domanda, dall'Ingresso e dal riquadro in cima — non ne sapeva
// niente. Una regola che vale per «qual e' il prossimo volume» sta nella
// funzione che risponde a quella domanda, o le due meta' divergono senza
// che nessun errore lo dica.
//
// E IL NUMERO DEL CAMMINO LO RENDE INVISIBILE invece che innocuo: da quando
// le tappe senza numero ne prendono uno col decimale (Night Lords e' 9,04),
// quei volumi si infilano fra i romanzi nell'ordinamento — e' proprio quel
// decimale che li ha portati in fila.
//
// `titolo` E NON `saga`: il ripiego sull'autore risponde «questo e' un
// Pratchett» senza collocare niente, e li' «non e' un passo» sarebbe una
// cosa che non sappiamo — con quel ramo dentro, ogni Pratchett dal titolo
// irriconoscibile sparirebbe dalle proposte.
//
// E LA RISPOSTA SI TIENE, perche' la domanda e' cara e non cambia mai:
// `riconosci` percorre l'indice di tutte le tavole — misurato, 0,17 ms a
// libro, cioe' 45 ms su una biblioteca da trecento, e sul tablet del lettore
// quattro o cinque volte tanto — e l'Ingresso la chiede a ogni ridisegno
// della fila. Si puo' tenere perche' e' una funzione PURA di titolo e
// autore sopra tavole che spediamo noi: a chiave uguale la risposta e'
// uguale per sempre, e un titolo corretto a mano cambia la chiave. Il
// conto e' quindi limitato dalla biblioteca, non dal tempo.
//
// E DICHIARATO: `gia !== undefined` invece di `gia` e' cintura e bretelle,
// e nessuna mutazione lo fa cascare — un «no» non ritrovato si ricalcola e
// torna «no», perche' la funzione e' pura. Costa tempo, non verita'.
const CONTORNO = new Map();

export const contornoDiUnaGuida = (libro = {}) => {
  const chiave = `${libro?.title || ""}\u0000${libro?.author || ""}`;
  const gia = CONTORNO.get(chiave);
  if (gia !== undefined) return gia;
  const r = riconosci({ title: libro?.title, author: libro?.author });
  const esito = !!r?.titolo && !r.passo;
  CONTORNO.set(chiave, esito);
  return esito;
};

// L'autore lo conosciamo, ma QUESTO titolo sta fuori dalla sua saga. Serve
// alla deduzione dalla biblioteca: senza, a Good Omens finirebbe «Discworld»
// solo perche' tutti gli altri Pratchett ce l'hanno scritto.
export function fuoriSaga({ title, author, fileName } = {}) {
  if (!norm(author).includes("pratchett")) return false;
  return [title, fileName]
    .filter(Boolean)
    .map(norm)
    .some((campo) => FUORI_SAGA.some((t) => contiene(campo, t)));
}

// «Abercrombie, Joe» e «Joe Abercrombie» sono la stessa persona, e negli
// ePub capitano tutt'e due: si confrontano le parole del nome, ordinate.
export const chiaveAutore = (a) => norm(a).split(" ").filter(Boolean).sort().join(" ");

// UNA SAGA TOLTA A MANO RESTA TOLTA.
//
// Segnalato dal lettore per la seconda volta sullo stesso libro: «devi
// smettere di dedurre automaticamente che Between Two Fires fa parte della
// saga The Blacktongue Thief». Aveva ragione alla lettera, e il difetto non
// era dove l'avevamo curato.
//
// La regola di casa dice da sempre che «quello che il lettore ha scritto a
// mano non si tocca mai», e vale per ogni campo — ma il CAMPO SVUOTATO NON
// SI VEDE: un libro senza saga perche' il lettore gliel'ha tolta e uno senza
// saga perche' nessuno gliel'ha mai data sono lo stesso identico record, e
// le cinque strade della saga guardano proprio quello per decidere chi
// servire. Toglierla era percio' un gesto che durava fino alla prossima
// apertura della Libreria.
//
// La veto del catalogo (`senzaTraccia`) curava il caso, ma solo con la RETE
// e solo dopo: un tomo che una saga ce l'ha non viene mai chiesto al
// catalogo — quella memoria non esiste — quindi appena svuotato il campo la
// deduzione lo ritrovava senza nessuno che la fermasse, e su un tablet
// offline la ritrovera' per sempre. Il vuoto voluto va scritto, o non lo sa
// nessuno.
//
// E' l'unico segnale che l'app non puo' dedurre da se': il lettore sa che
// quel romanzo sta da solo, noi no. Vale contro TUTTE le strade — tavola,
// collana nel file, titolo, catalogo, fratelli — perche' su questo campo
// l'ultima parola e' sua, e una strada lasciata fuori rimetterebbe la saga
// esattamente come prima.
//
// IL SEGNO PARLA SOLO DEL VUOTO: se una saga c'e' — riscritta a mano qui, o
// arrivata dall'altro dispositivo — comanda lei, e il segno non blocca
// niente. Cosi' un segno rimasto addosso per una fusione non puo' mai
// spegnere una saga viva.
export const nienteSaga = (b) => !!b?.sagaTolta && !String(b?.saga || "").trim();

// Quel che la scheda del libro scrive quando tocchi il campo Saga. Il
// segno si accende svuotando un campo che qualcosa conteneva — quello e' il
// gesto che dice «questo romanzo sta da solo» — e si spegne appena ci
// riscrivi dentro.
//
// APRIRE LA SCHEDA E CHIUDERLA NON E' UN GESTO: su un libro che la saga non
// ce l'aveva gia' prima non si accende niente e il segno che c'era resta
// dov'e'. Senza questa riga bastava aprire una scheda per cancellare la
// scelta di ieri — in silenzio, e con la saga di ritorno al giro dopo.
//
// `false` e non un campo tolto: deve poter spegnere un `true` sceso
// dall'altro dispositivo, come il cuore dei preferiti.
export function scritturaSaga(libro = {}, scritta = "") {
  const saga = String(scritta || "").trim();
  if (saga) return { saga, sagaTolta: false };
  const aveva = !!String(libro.saga || "").trim();
  return { saga: "", sagaTolta: aveva || !!libro.sagaTolta };
}

// LA SAGA SI IMPARA DALLA TUA BIBLIOTECA, non da una tabella.
//
// La tabella conosce un autore solo (Pratchett) e non potra' mai conoscerli
// tutti. Ma la saga di un libro spesso e' gia' scritta — da te — su un
// altro libro dello stesso autore: se hai messo «Circle of the World» su
// The Heroes, il cofanetto di First Law la vuole uguale.
//
// La regola e' volutamente timida, perche' un'attribuzione sbagliata
// mescola due storie: si propone solo se TUTTI i libri di quell'autore che
// una saga ce l'hanno dichiarano LA STESSA. Due saghe diverse dello stesso
// autore, e non si tocca niente.
//
// MA LA TIMIDEZZA NON BASTA, E IL CASO CHE LA SMONTA E' UN AUTORE CON UNA
// SAGA E UN ROMANZO A SE' (segnalato con lo scaffale in mano: «perche' mi
// deduci Between Two Fires in una saga che non c'entra nulla?»). Dei tre
// Buehlman, due portano «The Blacktongue Thief» scritta addosso dal file;
// il terzo e' un romanzo a se', e la regola timida trovava «tutti e due
// dicono la stessa» e gliela dava. Il difetto non e' nella regola: e' nella
// PREMESSA, «un autore, una saga», che vale per Pratchett e per quasi
// nessun altro — e l'unica difesa era una lista scritta a mano dei suoi
// fuori-saga, che non potra' mai conoscere tutti gli autori.
//
// QUESTA E' LA SOLA STRADA CHE NON GUARDA IL LIBRO. Tavola, collana nel
// file, titolo e catalogo dicono qualcosa di QUEL volume; la deduzione
// copia dai fratelli e basta. Quindi e' l'ultima a parlare, e cede a chi il
// libro l'ha guardato: `senzaTraccia` sono i tomi di cui il catalogo ha
// letto le edizioni senza trovare **nessuna** collana (`tracce === 0`), e a
// quelli non si eredita niente.
//
// E' una veto, non un permesso: un tomo che il catalogo non ha mai visto —
// perche' la rete mancava, perche' l'opera non c'e', perche' l'app e'
// offline da sempre — non sta in quell'insieme e la deduzione lo serve come
// ha sempre fatto. Pretendere una conferma positiva spegnerebbe la
// deduzione su un dispositivo senza rete, che e' il contrario di
// local-first.
export function sagaDaBiblioteca(libro = {}, libri = [], senzaTraccia) {
  // il vuoto voluto batte tutto: vedi `nienteSaga`
  if (nienteSaga(libro)) return null;
  if (libro.id && senzaTraccia?.has?.(libro.id)) return null;
  const mio = chiaveAutore(libro.author);
  if (mio.length < 3) return null;
  let scelta = null;
  for (const b of libri) {
    if (b.id && libro.id && b.id === libro.id) continue;
    if (chiaveAutore(b.author) !== mio) continue;
    const s = String(b.saga || "").trim();
    if (!s) continue;
    if (!scelta) scelta = s;
    else if (chiaveSaga(s) !== chiaveSaga(scelta)) return null;
  }
  return scelta;
}

// LA STESSA SAGA SCRITTA IN DUE MODI E' UNA SAGA SOLA.
//
// Segnalato dal lettore con la Libreria in mano: «come mai la stessa saga
// del The Wheel of Time me l'ha divisa cosi'». Sullo scaffale c'erano TRE
// ripiani di Robert Jordan: «The Wheel of Time», «Wheel of Time», e due
// volumi soli sotto il nome dell'autore. La collana la leggiamo dal file, e
// chi impacchetta i file la scrive come gli pare — con l'articolo su un
// volume e senza sull'altro. E la saga nell'app si confronta lettera per
// lettera OVUNQUE: lo scaffale, il «prossimo della saga», la frontiera di
// «Chi e' costui?», «Prima di cominciare», la chiave del glossario. Due
// grafie non sono due ripiani: sono due storie per ogni funzione che
// attraversa la saga.
//
// E i due volumi soli erano la STESSA ferita un gradino piu' in la': la
// deduzione dalla biblioteca vedeva «due saghe diverse dello stesso autore»
// e, per la sua regola timida, non toccava niente — la regola giusta,
// applicata a una differenza che non c'era.
//
// La chiave si costruisce come per i titoli — minuscole, punteggiatura via —
// piu' l'articolo davanti, che e' l'unica cosa che i file cambiano davvero.
// Niente di piu': «First Law» e «First Law Trilogy» restano due, perche' da
// qui non si puo' sapere se sono la stessa e mescolare due storie e' peggio
// di un ripiano in piu'.
export const chiaveSaga = (s) => senzaArticolo(s);

// La grafia di casa: se in biblioteca quella saga e' gia' scritta, si
// scrive COME e' gia' scritta, qualunque cosa dica il file nuovo. E' la
// cura all'ingresso; `unificaSaghe` e' la stessa cura per chi era gia'
// dentro.
// IL NUCLEO DEL NOME DI UNA SAGA: senza articoli, punteggiatura e le parole
// che dicono «serie» in genere. «Red Rising», «Red Rising Trilogy» e «The Red
// Rising Saga» sono la stessa saga; «Witcher» e «The Witcher» pure; e il
// genitivo e la dicitura di copertina non contano («Raven Shadow», «A Raven's
// Shadow Novel» e «Raven's Shadow» sono una). Lo usano
// lo scaffale (una serie col nome della raccolta non la divide) e «Saghe da
// sistemare» (due raccolte con lo stesso nucleo sono una).
const GENERICHE_SERIE = new Set(["the", "a", "an", "il", "lo", "la", "i", "gli", "le", "saga", "series", "serie", "trilogy", "trilogia", "cycle", "ciclo", "sequence", "novel", "novels", "novella", "romanzo", "romanzi", "universe", "universo", "chronicles", "chronicle", "cronache", "of", "di", "del", "della"]);
export const nucleoSerie = (s) =>
  String(s || "").trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((w) => w && !GENERICHE_SERIE.has(w))
    .join(" ");

// LA RACCOLTA DI UNA GUIDA CHE SI LEGGE IN FILA (`inFila` nella tavola):
// sullo scaffale e nella sala un ripiano solo nell'ordine di lettura, senza
// sotto-ripiani per serie. Solo dove la tavola lo dice: il Mondo Disco, che
// alterna anche lui i cicli, il lettore lo tiene diviso, e Malazan e il
// Cosmoverso pure. Il nome si confronta per nucleo («Hellboy Universe»).
export function sagaInFila(nome) {
  const k = nucleoSerie(nome);
  return !!k && TAVOLE.some((t) => t.inFila && nucleoSerie(t.saga) === k);
}

export function nomeInBiblioteca(saga, libri = []) {
  const k = chiaveSaga(saga);
  if (!k) return saga;
  for (const b of libri) {
    const s = String(b?.saga || "").trim();
    if (s && chiaveSaga(s) === k) return s;
  }
  return saga;
}

// Le grafie di una stessa saga si riportano a UNA: vince la piu' usata, a
// parita' la piu' lunga (quella con l'articolo, di norma la forma piena), e
// a parita' ancora l'ordine alfabetico — un criterio che dipendesse
// dall'ordine dei libri cambierebbe scelta a ogni import. Si tocca SOLO la
// grafia: il libro resta nella saga in cui era, scritta come i suoi
// fratelli. Torna i campi da scrivere e i nomi scelti, che il resoconto
// dice per esteso: una saga riscritta in silenzio e' esattamente il genere
// di cosa che poi «non torna».
// E UNA LETTERA STORTA E' LA STESSA SAGA (i JoJo del lettore: quattro file
// «JoJo's_Bizzare_Adventure_Part_6», gli altri «Bizarre»): su un nome lungo
// almeno dieci lettere, due grafie a una o due lettere di distanza
// (`vicine`) sono un gruppo, e vince la piu' usata.
// MA SOLO DENTRO UNA PAROLA, e lunga (segnalato dal lettore: «continua a
// sminchiarmi le saghe aggiungendo o togliendo cose»). A ogni apertura della
// Libreria «The 1st Chronicles of Thomas Covenant» finiva dentro «The Last
// Chronicles of Thomas Covenant»: «1st» e «Last» sono a due lettere, e sono
// due serie. Si confrontano parola per parola: una sola diversa, di almeno
// cinque lettere, senza cifre, a una o due lettere dall'altra.
const vicine = (a, b) => {
  if (a === b) return true;
  const pa = a.split(" ");
  const pb = b.split(" ");
  if (a.length < 10 || pa.length !== pb.length) return false;
  const diverse = pa.map((p, i) => [p, pb[i]]).filter(([x, y]) => x !== y);
  if (diverse.length !== 1) return false;
  const [x, y] = diverse[0];
  return x.length >= 5 && y.length >= 5 && !/\d/.test(x + y) && distanza(x, y) <= 2;
};
// LE RACCOLTE NON SI RISCRIVONO (`tocca`, chiesto dal lettore per il giro
// automatico: «fai lasciare stare le raccolte anche al giro automatico»).
// Con `tocca` si riscrivono solo i libri che dice lui — i sciolti di quando
// il giro e' partito — e la grafia la danno le raccolte: e' il nuovo che si
// adegua alla casa, mai la casa al nuovo.
export function unificaSaghe(libri = [], { tocca } = {}) {
  const gruppi = [];
  const di = new Map();
  for (const b of libri) {
    const s = String(b?.saga || "").trim();
    if (!s) continue;
    const k = chiaveSaga(s);
    if (!k) continue;
    let g = di.get(s) || gruppi.find((x) => [...x.chiavi].some((c) => vicine(c, k)));
    if (!g) gruppi.push((g = { chiavi: new Set(), grafie: new Map(), fisse: new Map() }));
    g.chiavi.add(k);
    g.grafie.set(s, (g.grafie.get(s) || 0) + 1);
    if (tocca && !tocca(b)) g.fisse.set(s, (g.fisse.get(s) || 0) + 1);
    di.set(s, g);
  }
  const campi = {};
  const nomi = [];
  for (const g of gruppi) {
    if (g.grafie.size < 2) continue;
    const scelta = [...(g.fisse.size ? g.fisse : g.grafie).entries()].sort(
      (a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0])
    )[0][0];
    let riscritti = 0;
    for (const b of libri) {
      const s = String(b?.saga || "").trim();
      // una grafia che e' gia' quella di una raccolta e' gia' a casa — e
      // questo tiene ferma anche ogni raccolta, la cui grafia sta in `fisse`
      if (s && s !== scelta && di.get(s) === g && !g.fisse.has(s)) {
        campi[b.id] = { saga: scelta };
        riscritti += 1;
      }
    }
    if (riscritti) nomi.push(scelta);
  }
  return { campi, unificate: nomi.length, nomi };
}

// LA SOLA DEDUZIONE, per la passata automatica: ai libri senza saga si
// propone quella degli altri libri dello stesso autore, con le stesse
// guardie di `ripassa` (`fuoriSaga`, la regola timida di
// `sagaDaBiblioteca`). Niente tavole e niente cicli: quelli restano al
// tasto, perche' rinominano roba che c'e' gia'. Qui si riempie solo il
// vuoto, che e' l'unica cosa che una passata silenziosa puo' permettersi.
//
// PRIMA IL TITOLO, POI LA BIBLIOTECA (segnalato: quattro John Gwynne sotto
// il nome dell'autore, con «Malice: The Faithful and the Fallen Series
// Book 1» fra loro). La deduzione ha bisogno di un fratello che la saga ce
// l'abbia gia', e su un autore nuovo quel fratello non c'e' mai — ma se
// UNO dei quattro la saga la porta scritta nel titolo, letta quella gli
// altri tre la ereditano nello stesso giro. Per questo le due passate
// stanno in fila e la seconda legge i libri gia' toccati dalla prima.
//
// E LE DUE PASSATE SI POSSONO CHIEDERE SEPARATE (`dallaBiblioteca: false`),
// perche' in mezzo ci va il catalogo: il titolo si legge sul libro e viene
// prima, la deduzione copia dai fratelli e viene per ultima — dopo che chi
// il libro l'ha guardato ha detto la sua. Chiamarla due volte e' innocuo:
// la passata dei titoli e' idempotente, chi una saga ce l'ha gia' non entra.
export function deduciSaghe(libri = [], { senzaTraccia, dallaBiblioteca = true } = {}) {
  const campi = {};
  let dedotte = 0;
  let dalTitolo = 0;
  // chi non e' candidato: senza libro, con la saga gia' scritta, fuori
  // saga per tavola, o con la saga tolta a mano — e quest'ultimo tiene
  // fuori anche la passata dei titoli, o «02 Valour» gliela riscriverebbe
  const vuota = (b) => !b || String(b.saga || "").trim() || fuoriSaga(b) || nienteSaga(b);
  const conTitolo = [];
  for (const b of libri) {
    if (vuota(b)) {
      conTitolo.push(b);
      continue;
    }
    const letto = sagaDalTitolo(b);
    if (!letto?.saga) {
      conTitolo.push(b);
      continue;
    }
    // scritta come e' gia' scritta in casa — e «casa» comprende i fratelli
    // appena toccati, o due titoli con due grafie farebbero due ripiani
    const tocco = { saga: nomeInBiblioteca(letto.saga, conTitolo.concat(libri)) };
    if (b.sagaOrder == null && letto.sagaOrder != null) tocco.sagaOrder = letto.sagaOrder;
    // «JoJo's Bizarre Adventure Part 5 v16»: la parte e' il ciclo
    if (letto.ciclo && !String(b.series || "").trim()) tocco.series = letto.ciclo;
    campi[b.id] = tocco;
    dalTitolo += 1;
    conTitolo.push({ ...b, ...tocco });
  }
  if (!dallaBiblioteca) return { campi, dedotte, dalTitolo };
  for (const b of conTitolo) {
    if (vuota(b)) continue;
    const dalla = sagaDaBiblioteca(b, conTitolo, senzaTraccia);
    if (!dalla) continue;
    campi[b.id] = { saga: dalla };
    // «02 Valour»: il numero in testa al titolo non dice la saga, dice il
    // posto — e vale solo adesso che una saga c'e'
    const n = b.sagaOrder == null ? sagaDalTitolo(b)?.sagaOrder : null;
    if (n != null) campi[b.id].sagaOrder = n;
    dedotte += 1;
  }
  return { campi, dedotte, dalTitolo };
}

// Il ripasso dei libri gia' in biblioteca. Riempire i campi vuoti non
// basta: chi ha importato i libri quando i cicli si chiamavano «Streghe»,
// o «The Witches Cycle», quel nome ce l'ha ancora scritto, e un campo
// pieno non e' vuoto — il tasto rispondeva «erano gia' tutti a posto» e i
// nomi vecchi restavano li' per sempre.
//
// Quindi i nomi che abbiamo scritto NOI si aggiornano, e tutto il resto
// no: quello che il lettore ha scritto a mano non si tocca mai, nemmeno
// quando il riconoscimento la pensa diversamente, perche' su questi campi
// l'ultima parola e' sua.
export function ripassa(libro = {}, libri = [], { senzaTraccia, dallaBiblioteca = true } = {}) {
  // LA SAGA TOLTA A MANO FERMA ANCHE IL TASTO, e anche la tavola: se il
  // riconoscimento la pensa diversamente dal lettore, comanda il lettore.
  // E niente ciclo, che senza la sua saga non vuol dire niente.
  if (nienteSaga(libro)) return null;
  const trovato = riconosci({ title: libro.title, author: libro.author, saga: libro.saga });
  const saga = String(libro.saga || "").trim();
  const serie = String(libro.series || "").trim();
  const tocchi = {};
  let dedotta = false;
  let dalTitolo = false;

  if (trovato) {
    if (!saga) tocchi.saga = raccoltaDellaGuida(trovato.saga, libri) || trovato.saga;
    // chiesto per ogni sciolto riconosciuto: misurato, 6 ms in piu' su 430
    // libri con trenta sciolti, e niente da tenere a mano fra un giro e l'altro
    const n = numeroPerLaBiblioteca(trovato, universiNumerati(libri));
    if (libro.sagaOrder == null && n != null) tocchi.sagaOrder = n;
  } else if (!saga && !fuoriSaga(libro)) {
    // la tabella non lo conosce: la saga puo' stare scritta nel titolo, e
    // se no glielo puo' dire la tua biblioteca
    const letto = sagaDalTitolo(libro);
    if (letto?.saga) {
      tocchi.saga = nomeInBiblioteca(letto.saga, libri);
      if (letto.ciclo && !serie) tocchi.series = letto.ciclo;
      dalTitolo = true;
    } else if (dallaBiblioteca) {
      const dalla = sagaDaBiblioteca(libro, libri, senzaTraccia);
      if (dalla) {
        tocchi.saga = dalla;
        dedotta = true;
      }
    }
  }
  // il numero scritto nel titolo («02 Valour») si prende solo se una saga
  // c'e' — sua o appena data — e il posto e' ancora vuoto: un numero senza
  // saga non dice niente, e un posto gia' dato non si sovrascrive
  if (!trovato && (saga || tocchi.saga) && libro.sagaOrder == null) {
    const n = sagaDalTitolo(libro)?.sagaOrder;
    if (n != null) tocchi.sagaOrder = n;
  }

  if (!serie) {
    if (trovato?.ciclo) tocchi.series = trovato.ciclo;
  } else if (
    Object.prototype.hasOwnProperty.call(CICLI_NOSTRI, serie) &&
    (trovato?.saga === SAGA || saga === SAGA)
  ) {
    // se il titolo si riconosce ancora, il ciclo giusto lo dice la tabella,
    // che e' piu' informata della mappa dei nomi vecchi: sa promuovere un
    // «Autoconclusivo» ad «Ancient Civilizations». Se invece si riconosce
    // solo l'autore — titolo tradotto, metadati riscritti — la tabella non
    // sa di che libro parliamo e direbbe «nessun ciclo», cancellando un
    // ciclo buono: li' vale la mappa dei nomi.
    const giusto = trovato?.titolo ? trovato.ciclo : CICLI_NOSTRI[serie];
    if ((giusto || "") !== serie) tocchi.series = giusto || "";
  }

  // `campi` sono i valori da scrivere; `dedotta` dice che la saga non
  // l'abbiamo riconosciuta ma DEDOTTA dagli altri libri dello stesso
  // autore — e' un'informazione del lettore, e il resoconto la dice a parte
  return Object.keys(tocchi).length ? { campi: tocchi, dedotta, dalTitolo } : null;
}

// IL TASTO TOCCA SOLO I LIBRI SCIOLTI (chiesto dal lettore: «non mi
// toccare quelli già presenti ma solo i libri che non sono già nelle
// raccolte, altrimenti mi sminchi le raccolte che ho messo a posto da
// solo»). Un libro con la saga sta in una raccolta, e la raccolta è
// sua: niente numero, niente ciclo, niente nome di ciclo aggiornato,
// niente grafia riunita. Gli altri libri restano comunque la biblioteca
// da cui la deduzione impara: si leggono, non si scrivono.
// LA RACCOLTA DEL LETTORE PER UNA GUIDA: quella dove tiene i libri della
// guida o del suo universo, la piu' piena; `null` se non ne ha. Sul suo
// tablet i libri del 40K stanno sotto «Warhammer 40K», il Cosmere sotto
// «Cosmoverse»: un libro nuovo che una guida riconosce va li', non in una
// raccolta col nome della guida accanto (chiesto dal lettore: «raccoglie
// tutte le saghe» sotto il suo mondo). Una raccolta che si chiama come un
// CICLO della guida non e' la casa della guida intera: chi tiene i Liveship
// Traders in «Liveship Traders» aggiunge il Farseer sotto il mondo, non li'.
export function raccoltaDellaGuida(guida, libri = [], { riconosce = (b) => riconosci({ title: b?.title, author: b?.author, saga: b?.saga }) } = {}) {
  const tav = TAVOLE.find((t) => t.saga === guida);
  if (!tav) return null;
  // UNA GUIDA PUO' DIRE LA SUA RACCOLTA, quando l'ha scelta il lettore
  // («The World of Elan» per le quattro serie di Sullivan): vince sulle
  // raccolte che i libri avevano prima, che «📚 Saghe da sistemare» propone
  // di lasciare (`saghePropose`)
  if (tav.raccolta) return tav.raccolta;
  const vicine = new Set(TAVOLE.filter((t) => t.saga === tav.saga || (tav.universo && t.universo === tav.universo)).map((t) => t.saga));
  const cicli = new Set(tav.libri.map((v) => v.c).filter((c) => c && c !== tav.saga).map(norm));
  const conti = new Map();
  for (const b of libri) {
    const s = String(b?.saga || "").trim();
    if (!s || cicli.has(norm(s))) continue;
    const r = riconosce(b);
    if (r?.saga && vicine.has(r.saga)) conti.set(s, (conti.get(s) || 0) + 1);
  }
  return [...conti.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
}

export const sciolto = (b) => !!b && !String(b.saga || "").trim();

// `quali` dice chi era sciolto QUANDO il tasto e' stato premuto: un libro
// che nel giro ha appena preso la saga dal file resta servito fino in fondo
export function ripassaSciolti(libri = [], opzioni = {}, quali = sciolto) {
  const esiti = [];
  const dopo = libri.map((b) => {
    if (!quali(b)) return b;
    const esito = ripassa(b, libri, opzioni);
    if (!esito) return b;
    esiti.push([b, esito]);
    return { ...b, ...esito.campi };
  });
  return { libri: dopo, esiti };
}

// LE SAGHE DA SISTEMARE, PROPOSTE (chiesto dal lettore: «sistemami tutte
// le saghe che da solo non è riuscito a sistemare, tipo JoJo»). Il giro
// automatico riempie solo le saghe vuote; quelle che un titolo letto male
// aveva gia' scritto («The Deluxe Edition Book» per The Sandman, «The End of
// All Things, Part» per Invincible) e i cicli mai dati restavano li'. Qui il
// titolo si rilegge con le forme di adesso e si propone, riga per riga, quel
// che cambierebbe: la saga, la parte (il ciclo) e il numero. Quel che il
// lettore ha scritto a mano si tocca solo se lo spunta.
// Una saga gia' scritta che contiene l'altra o ne e' contenuta («Hellboy» e
// «Hellboy Omnibus») non si propone: e' la stessa storia detta piu' larga.
// Una saga letta con una lettera storta («JoJo's Bizzare Adventure») prende
// il nome che la biblioteca ha gia' (`nomeVicino`).
function distanza(a, b) {
  const r = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prima = r[0];
    r[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = r[j];
      r[j] = Math.min(r[j] + 1, r[j - 1] + 1, prima + (a[i - 1] === b[j - 1] ? 0 : 1));
      prima = t;
    }
  }
  return r[b.length];
}
export function nomeVicino(saga, libri = []) {
  const k = chiaveSaga(saga);
  const conti = new Map();
  for (const b of libri) {
    const s = String(b?.saga || "").trim();
    if (s && vicine(chiaveSaga(s), k)) conti.set(s, (conti.get(s) || 0) + 1);
  }
  return [...conti.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || saga;
}
const SIGLA_NEL_TITOLO = /\(\s*([a-z]{2,})-\d{1,3}\s*\)/;
const siglaDi = (b) => {
  const m = SIGLA_NEL_TITOLO.exec(String(b?.title || ""));
  return !!m && chiaveSaga(b?.saga) === m[1];
};
// I NOMI D'USO DI UN MONDO, oltre a quello della tavola: «Circle of the
// World» e' il nome che Abercrombie da' al mondo di First Law, e il lettore
// lo usa per la raccolta
const NOMI_DEL_MONDO = { "The First Law": ["Circle of the World"] };
function nucleiDelMondo(mondo) {
  return {
    guide: new Set(TAVOLE.filter((t) => t.universo === mondo).map((t) => nucleoSerie(t.saga))),
    nomi: new Set([mondo, ...(NOMI_DEL_MONDO[mondo] || [])].map(nucleoSerie)),
  };
}
// la raccolta del mondo sullo scaffale: fra quelle coi nomi del mondo, la
// grafia con piu' libri
function raccoltaDelMondo(delMondo, libri) {
  const conti = new Map();
  for (const b of libri) {
    const s = String(b?.saga || "").trim();
    if (s && delMondo.nomi.has(nucleoSerie(s))) conti.set(s, (conti.get(s) || 0) + 1);
  }
  return [...conti].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0]))[0]?.[0] || null;
}
// per ogni nucleo la grafia che vince: la piu' usata, a pari libri la piu'
// lunga (quella con l'articolo), poi l'alfabeto, come in `unificaSaghe`
function nomiPerNucleo(libri) {
  const conti = new Map();
  for (const b of libri) {
    const s = String(b?.saga || "").trim();
    const n = nucleoSerie(s);
    if (!n) continue;
    if (!conti.has(n)) conti.set(n, new Map());
    conti.get(n).set(s, (conti.get(n).get(s) || 0) + 1);
  }
  const fuori = new Map();
  for (const [n, nomi] of conti) fuori.set(n, [...nomi].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0]))[0][0]);
  return fuori;
}
export function saghePropose(libri = []) {
  const tutti = (libri || []).filter((b) => b?.id);
  const out = [];
  const cache = {};
  for (const b of tutti) {
    if (nienteSaga(b) || fuoriSaga(b)) continue;
    const prima = { saga: String(b.saga || "").trim(), series: String(b.series || "").trim(), sagaOrder: b.sagaOrder ?? null };
    const guida = riconosci({ title: b.title, author: b.author, saga: b.saga });
    // UNA GUIDA PER FORME RIMETTE IN FILA ANCHE CHI UNA SAGA CE L'HA (chiesto
    // dal lettore per Hellboy: «mettendoli dentro la saga di Hellboy con
    // l'ordine consigliato»). Le schede gia' scritte dicevano «B.P.R.D»,
    // «Hellboy Omnibus», «Sir Edward Grey Witchfinder», ognuna col suo «1»:
    // la saga e il numero sono della guida. LA SERIE RESTA QUELLA DEL
    // LETTORE (aveva gia' messo a mano «Hellboy Omnibus», «Young Hellboy»,
    // «Hellboy and the B.P.R.D.»: «cosi' come stavo facendo»), e chi non ne
    // ha una prende quella della guida (`c` in `data/hellboy.js`).
    // UNA GUIDA CHE DICE LA SUA RACCOLTA ci riporta i suoi libri (chiesto
    // dal lettore per Elan: «The World of Elan come nome della saga e poi i
    // vari nomi delle serie come riportato nella guida»): la raccolta della
    // guida, la serie col nome della guida, il numero della serie (o del
    // mondo, dove la biblioteca numera col mondo). Una raccolta di Orbit,
    // senza un posto suo, tiene il numero che ha.
    const casa = guida?.titolo ? TAVOLE.find((t) => t.saga === guida.saga)?.raccolta : null;
    if (casa) {
      const numerati = (cache.numerati ??= universiNumerati(tutti));
      // la serie e' il ciclo, dove la guida tiene le serie come cicli
      // (Thomas Covenant, l'Enderverse); per Elan ciclo e guida coincidono
      const dopo = { saga: casa, series: guida.ciclo || guida.saga, sagaOrder: numeroPerLaBiblioteca(guida, numerati) ?? prima.sagaOrder };
      if (dopo.saga !== prima.saga || dopo.series !== prima.series || dopo.sagaOrder !== prima.sagaOrder) out.push({ id: b.id, titolo: b.title || "", prima, dopo });
      continue;
    }
    // IL LIBRO DI UNA GUIDA DI UN MONDO VA NELLA RACCOLTA DEL MONDO (chiesto
    // dal lettore: «perche' non vedo warhammer 40K?», dopo una biblioteca
    // rifatta dal disco: senza una raccolta del mondo ogni libro era finito
    // nella raccolta col nome della sua guida, «The Horus Heresy»). Si
    // propone per chi sta nella raccolta col nome della sua guida: la guida
    // diventa la serie, il numero resta. La prima versione voleva il mondo
    // sparso in due raccolte, e con la sola Eresia non proponeva niente
    // («non ci sono saghe da sistemare ma io warhammer non lo vedo")
    // E VALE ANCHE PER CHI STA NELLA RACCOLTA DI UN'ALTRA GUIDA DELLO STESSO
    // MONDO, o in quella del mondo senza la sua serie (il lettore: «mi
    // sistemi anche tutti i libri del mondo circle of the world?»: The Blade
    // Itself e Best Served Cold dentro «The Age of Madness», A Little Hatred
    // dentro «The First Law»). Il mondo ha anche i suoi nomi d'uso
    // (`NOMI_DEL_MONDO`: «Circle of the World» e' quello di Abercrombie);
    // vince la raccolta del mondo che ha piu' libri. Chi sta gia' nella
    // raccolta del mondo con una serie sua la tiene
    const mondo = guida?.titolo ? TAVOLE.find((t) => t.saga === guida.saga)?.universo : null;
    if (mondo) {
      const delMondo = (cache.mondi ??= new Map()).get(mondo) || nucleiDelMondo(mondo);
      cache.mondi.set(mondo, delMondo);
      const n = nucleoSerie(prima.saga);
      if (delMondo.guide.has(n) || delMondo.nomi.has(n)) {
        const saga = raccoltaDelMondo(delMondo, tutti) || mondo;
        const suaSerie = guida.saga.startsWith(`${mondo} ·`) ? "" : guida.saga;
        const series = nucleoSerie(prima.saga) === nucleoSerie(saga) && prima.series ? prima.series : suaSerie;
        const dopo = { saga, series, sagaOrder: prima.sagaOrder };
        if (dopo.saga !== prima.saga || dopo.series !== prima.series) out.push({ id: b.id, titolo: b.title || "", prima, dopo });
        continue;
      }
    }
    // DUE RACCOLTE CON LO STESSO NUCLEO SONO UNA (chiesto dal lettore: «fallo
    // per tutti i libri che appartengono alla stessa saga»): «Witcher» e «The
    // Witcher», «Red Rising» e «The Red Rising Saga». Si va nella grafia che
    // ha piu' libri; serie e numero restano
    // e una raccolta col nome d'uso di un mondo («Circle of the World») va
    // nella raccolta del mondo che ha piu' libri, anche per i libri che
    // nessuna guida conosce (Sharp Ends, i racconti)
    const mondoDelNome = Object.keys(NOMI_DEL_MONDO).find((m) => nucleiDelMondo(m).nomi.has(nucleoSerie(prima.saga)));
    const casaDelMondo = mondoDelNome ? raccoltaDelMondo(nucleiDelMondo(mondoDelNome), tutti) : null;
    if (casaDelMondo && casaDelMondo !== prima.saga) {
      out.push({ id: b.id, titolo: b.title || "", prima, dopo: { ...prima, saga: casaDelMondo } });
      continue;
    }
    const unica = (cache.nomi ??= nomiPerNucleo(tutti)).get(nucleoSerie(prima.saga));
    if (prima.saga && unica && unica !== prima.saga) {
      out.push({ id: b.id, titolo: b.title || "", prima, dopo: { ...prima, saga: unica } });
      continue;
    }
    if (guida?.forma) {
      const dopo = { saga: nomeInBiblioteca(guida.saga, tutti), series: prima.series || guida.ciclo || "", sagaOrder: guida.sagaOrder };
      if (dopo.saga !== prima.saga || dopo.series !== prima.series || dopo.sagaOrder !== prima.sagaOrder) out.push({ id: b.id, titolo: b.title || "", prima, dopo });
      continue;
    }
    // la scheda che porta per saga la sigla del file («Ttm», da «Fool's
    // Errand (ttm-1)»): si propone la saga dei suoi fratelli, se sono
    // d'accordo, e il numero della sigla se ne va (era dentro la sigla).
    // Anche se una guida riconosce il libro: la sigla resta sbagliata (Fool's
    // Errand e' della guida degli Elderlings da quando c'e')
    if (siglaDi(b)) {
      const dalla = sagaDaBiblioteca({ ...b, saga: "" }, tutti.filter((x) => !siglaDi(x)));
      if (dalla) out.push({ id: b.id, titolo: b.title || "", prima, dopo: { saga: dalla, series: prima.series, sagaOrder: null } });
      continue;
    }
    if (guida) continue;
    const letto = sagaDalTitolo(b);
    if (!letto?.saga) continue;
    const kPrima = chiaveSaga(prima.saga);
    const saga = nomeVicino(letto.saga, tutti.filter((x) => x.id !== b.id));
    const k = chiaveSaga(saga);
    let dopo;
    if (k === kPrima) dopo = { saga: prima.saga, series: prima.series || letto.ciclo || "", sagaOrder: prima.sagaOrder ?? letto.sagaOrder ?? null };
    // ...tranne la saga che finisce con un'etichetta: «Spawn Origins
    // Collection Vol» e' «Spawn Origins Collection» letta male
    else if (kPrima && (kPrima.includes(k) || k.includes(kPrima)) && !/ (?:vol|volume|book|part|tome)$/.test(kPrima)) continue;
    // UNA SAGA CHE IL TITOLO NON DICE L'HA SCRITTA QUALCUN ALTRO — il
    // lettore, il catalogo, la collana del file — e non si propone di
    // cambiarla col nome del file («Kokou no Hito» al posto di «The
    // Climber»). Si propone solo dove la saga di prima e' un pezzo del
    // titolo letto male («The Deluxe Edition Book»).
    else if (kPrima && !contiene(norm(b.title), kPrima)) continue;
    else dopo = { saga, series: letto.ciclo || (kPrima ? "" : prima.series), sagaOrder: letto.sagaOrder ?? (kPrima ? null : prima.sagaOrder) };
    if (dopo.saga === prima.saga && dopo.series === prima.series && dopo.sagaOrder === prima.sagaOrder) continue;
    out.push({ id: b.id, titolo: b.title || "", prima, dopo });
  }
  return out;
}
// come si legge una proposta: «The Sandman · n. 2», «senza saga»
export const fraseSaga = ({ saga, series, sagaOrder } = {}) =>
  [saga || "senza saga", series, sagaOrder != null ? `n. ${sagaOrder}` : null].filter(Boolean).join(" · ");
