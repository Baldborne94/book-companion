// IL DISCO DEI LIBRI, CONTROLLATO E RIORDINATO (chiesto dal lettore: «ora su
// E:\book-companion abbiamo tutti i volumi? mi hai sistemato anche dentro le
// cartelle i file nel modo giusto per saga?»). No, e per due ragioni: un
// volume spostato sull'HDD e' sceso nella cartella della saga che la scheda
// aveva QUEL giorno (e le saghe sistemate dopo non lo spostano), e i file
// senza scheda sono scesi con le cartelle di Drive. Qui si guarda il disco
// com'e', lo si confronta con la biblioteca, e si dice: quali volumi ci sono,
// quali sono nella cartella sbagliata, quali mancano e dove stanno, quali
// file nessuna scheda riconosce. Riordinare sposta solo dentro il disco, e
// non copre mai un file.

import { formatiDi } from "./convertiCbr.js";
import { nomeNudo, casaDelVolume, sagaDallaCartella, numeroDalNome } from "./casa.js";
import { nomeSicuro, cartellaDentro } from "./hdd.js";
import { senzaEtichette } from "./titoli.js";
import { sagaDalTitolo } from "./sagaDalTitolo.js";
import { riconosci } from "./sagaBooks.js";
import { segnaposto } from "./segnaposto.js";

const EST_DISCO = /\.(epub|pdf|cbz|cbr)$/i;
const chiave = (s) => String(s || "").trim().toLowerCase();

// la casa di `casaDelVolume`, coi nomi buoni per Windows: e' com'e' scritta
// sul disco, e si confronta con quella
export const casaDi = (b, tipo) => casaDelVolume(b, tipo).map(nomeSicuro);

// il file sta una cartella sotto la casa della sua scheda, che ha una serie
// sua e nessuna parte (con la parte la casa e' di quattro pezzi): quella
// cartella e' la parte (`sagaDallaCartella`)
function dentroLaSuaSerie(b, f, casa) {
  if (casa.length !== 3) return false;
  const qui = f.cartelle || [];
  return qui.length === 4 && casa.every((c, i) => c.toLowerCase() === String(qui[i] || "").toLowerCase()) && !!sagaDallaCartella(qui)?.parte;
}
// E LA SERIE MESSA DENTRO UN GRUPPO (il lettore, col rapporto del 5
// dicembre: «a me sembra giusto che i libri vadano sotto Inquisition»):
// «Warhammer 40K / The Inquisition / Bequin» e' la serie della scheda
// («Bequin») una cartella sotto, dentro una serie piu' grande. Non e' fuori
// posto: e' la scheda che non lo dice, e si propone serie e parte
function nelSuoGruppo(f, casa) {
  if (casa.length !== 3) return false;
  const qui = f.cartelle || [];
  const uguale = (x, y) => String(x || "").toLowerCase() === String(y || "").toLowerCase();
  return qui.length === 4 && uguale(qui[0], casa[0]) && uguale(qui[1], casa[1]) && uguale(qui[3], casa[2]) && !!sagaDallaCartella(qui)?.parte;
}

// dove andavano per un giorno i CBR convertiti sul disco: non sono volumi
// della biblioteca, il controllo non li conta e la si svuota
// (`cbrNeiConvertiti`, `svuotaConvertiti`)
export const CBR_CONVERTITI = "CBR convertiti";

// dove vanno le copie in piu' e le altre edizioni messe da parte
// (`daMettereDaParte`): il lettore le guarda e la svuota a mano, e il
// controllo non le conta piu'
export const DA_PARTE = "_Doppioni";
// i volumi tolti dall'app finiscono qui sul NAS (`nelCestino`): non si guardano
export const ELIMINATI = "_Eliminati";
// il catalogo del Kindle e le copie dei fumetti per lui (`catalogoKindle.js`,
// `fumettiKindle.js`): non sono volumi, e una copia presa per un fumetto
// nuovo entrerebbe in biblioteca accanto al suo originale
export const KINDLE = "_Kindle";

// IL CESTINO DEL NAS NON E' LA BIBLIOTECA (segnalato col rapporto del primo
// dicembre: Kagurabachi 066–120 in «#recycle / Manga / Kagurabachi» detti
// «da riordinare», e «Riordina» li avrebbe ripescati dal cestino). Le
// cartelle del sistema — il cestino di Synology e UGREEN, le miniature
// «@eaDir», il cestino di Windows, le nascoste — non si guardano, a ogni
// livello: un volume che sta solo li' manca dal disco, e lo si dice.
export const DI_SISTEMA = /^(?:#|@eaDir$|\$recycle\.bin$|\.)/i;

// tutti i file di libri sotto `dir`, col percorso dalla casa. Il peso di
// ogni file si chiede al disco (`getFile`), e uno alla volta ogni richiesta
// aspetta la sua (segnalato dal lettore: «ci sta mettendo veramente tanto a
// controllare il disco», 1698 volumi): si chiedono `INSIEME` alla volta,
// e l'elenco resta nell'ordine delle cartelle
export const INSIEME = 16;
// IL GIRO DELLE CARTELLE SI DICE MENTRE SI FA (segnalato dal lettore: «se
// faccio controlla disco lo seleziono e rimane piantato li»). Il conto
// arrivava solo coi pesi, dopo il giro intero: sul NAS come unita' di rete
// il giro e' lungo, e «Guardo il disco…» senza numeri non diceva se era
// lento o fermo. `onCartella` dice le cartelle viste, i file trovati e dove.
export async function elencaDisco(dir, via = [], { onFile, onCartella, insieme = INSIEME } = {}) {
  const voci = [];
  let cartelle = 0;
  const giu = async (d, v) => {
    for await (const [nome, h] of d.entries()) {
      if (h.kind === "directory" && !v.length && (nome === CBR_CONVERTITI || nome === DA_PARTE || nome === ELIMINATI || nome === KINDLE)) continue;
      if (h.kind === "directory" && DI_SISTEMA.test(nome)) continue;
      if (h.kind === "directory") await giu(h, [...v, nome]);
      else if (EST_DISCO.test(nome)) voci.push({ cartelle: v, nome, byte: 0, handle: h, dir: d, ...(d.quando ? { quando: d.quando } : {}) });
    }
    onCartella?.(++cartelle, voci.length, v);
  };
  await giu(dir, via);
  let prossimo = 0;
  let fatti = 0;
  const lavora = async () => {
    while (prossimo < voci.length) {
      const f = voci[prossimo++];
      f.byte = (await f.handle.getFile()).size;
      onFile?.(++fatti, voci.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(insieme, voci.length) }, lavora));
  return voci;
}

// QUALE FILE E' DI QUALE SCHEDA. Il file sul disco porta il nome che aveva su
// Drive, e la scheda il titolo che aveva all'ingresso. Prima lo stesso nome;
// poi le PAROLE (segnalato col primo rapporto del disco del lettore: 76 volumi
// «senza file da nessuna parte» e 152 file «senza scheda» erano in gran parte
// gli stessi, scritti in due modi): «Abercrombie, Joe - The Heroes» e «The
// Heroes (Joe Abercrombie) (z-library.sk…)», «Spawn Origins Collection Vol.
// 24» e «… v24 (2022)», «The Golem's Eye» e «The Golems Eye», «Belgariad 4 :
// Castle of Wizardry» e «Castle of Wizardry (David Eddings)». Un file e'
// candidato di una scheda se ne contiene TUTTE le parole del titolo, in
// qualunque ordine, o tutte quelle di un suo pezzo («Castle of Wizardry»,
// separato da «:», « - », parentesi; un pezzo di una parola sola vale solo
// se e' lunga). Fra i candidati vince chi ha piu' parole in comune col
// titolo INTERO, rispetto a tutte quelle dei due (le targhe — z-library,
// digital, l'anno — non contano): «The Law: A Dresden Files Novella» e' «The
// Law - Dresden Files 17.2», non «The First Law 01», che ha solo «the law»
// (preso al banco coi nomi veri del lettore). Si assegna dalla coppia
// migliore in giu': una scheda un file, un file una scheda; a pari merito
// vince il file gia' nella casa della scheda, e due file uguali (stesso peso)
// non sono un dubbio, sono un volume e la sua copia.
const RUMORE = new Set(["digital", "ebook", "epub", "by", "etc", "dcp", "empire", "hd", "f"]);
// le parole che non dicono QUALE libro: un pezzo fatto solo di queste
// («La saga» di «Kane. La saga») trovava ogni file con «la saga» nel nome, e
// rubava quello di Elric
const GENERICHE = new Set(
  "the a an of and in on to for with from la il lo le gli i un una uno di da del della dei degli delle e ed in con per su nel nella saga ciclo trilogia trilogy series serie book books libro volume collection edition edizione complete completa omnibus illustrated".split(" ")
);
// «Book Two» e' «Book 02» (segnalato col rapporto del disco: «Kill Six
// Billion Demons - Book Two» detta altra edizione del «Book Three», due
// volumi diversi che coi numeri in lettere sembravano uno). Solo dopo la
// parola che annuncia un volume: «Kill Six Billion» resta un nome.
const IN_LETTERE = Object.fromEntries(
  [
    "one two three four five six seven eight nine ten eleven twelve",
    "uno due tre quattro cinque sei sette otto nove dieci undici dodici",
  ].flatMap((riga) => riga.split(" ").map((w, i) => [w, i + 1]))
);
const ANNUNCIA = /^(book|part|volume|tome|libro|parte|tomo)$/;
// la copia di Drive anche dopo un numero in lettere («The Deluxe Edition Book
// Four-020», dal rapporto del 13 novembre)
const COPIA_DRIVE = new RegExp(`(\\b(?:(?:v|vol\\.?\\s*)\\d{1,3}|(?:book|part|volume|tome|libro|parte|tomo)\\s+(?:\\d{1,3}|${Object.keys(IN_LETTERE).join("|")})))-\\d{3,4}$`, "i");
const piena = (w) => !w.startsWith("#") && w.length >= 3 && !GENERICHE.has(w) && !RUMORE.has(w);
function parole(s) {
  return String(s || "")
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/\s*\(\d{1,2}\)\s*$/, "")
    // LA COPIA DI DRIVE: «v02-0053», «Vol. 02-017» sono il volume 2 col
    // numero della copia attaccato (la scheda «B.P.R.D. Omnibus v02-0053» non
    // trovava «v02 (2022) …»). Solo dopo «v» o «Vol.»: «1946-1948» e
    // «c101-110» sono intervalli
    .replace(COPIA_DRIVE, "$1")
    // le targhe dei siti, prima di spezzare: «1lib.sk» diventerebbe un «1»
    .replace(/\b(?:z-?library|1lib|z-lib)(?:\.(?:sk|org))?\b/gi, " ")
    // «B.P.R.D.» e' una parola: in quattro lettere non contava niente, e le
    // schede B.P.R.D. non trovavano mai il loro file
    .replace(/(?<![\p{L}\p{N}])(?:\p{L}\.){2,}(?:\p{L}(?![\p{L}\p{N}]))?/gu, (m) => m.replace(/\./g, ""))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/(\p{L})(\d)/gu, "$1 $2")
    .replace(/(\d)(\p{L})/gu, "$1 $2")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    // «Vol. 24», «v24», «#24», «Book 24», «24»: lo stesso volume
    .reduce((out, w, i, tutte) => {
      if (/^(v|vol|volume|tomo|n|no)$/.test(w) && /^\d+$/.test(tutte[i + 1] || "")) return out;
      if (IN_LETTERE[w] && ANNUNCIA.test(tutte[i - 1] || "")) out.push(`#${IN_LETTERE[w]}`);
      else out.push(/^\d+$/.test(w) ? `#${Number(w)}` : w);
      return out;
    }, []);
}
// «The Children of Húrin with illustrations by Alan Lee»: l'illustratore e'
// un pezzo a se', come quel che sta dopo i due punti
// il punto di una sigla o di un'iniziale («B.P.R.D. Omnibus v01», «J. R. R.
// Tolkien») non chiude un pezzo: «Omnibus v01» da solo copriva il
// Witchfinder Omnibus v01
const pezziDi = (titolo) => {
  const tutti = String(titolo || "")
    .split(/\s*[:()[\]]\s*|\s+-\s+|(?<!(?:^|[\s.])\p{L})\.\s+|\s+(?:with\s+)?illustrat\w*\s+by\s+/iu)
    .map(parole)
    .filter((p) => p.length);
  return tutti.filter((p) => p.length >= 2 || (p[0] || "").length >= 6);
};
// una parola lunga del titolo che il nome scrive con una lettera sbagliata
// («andoidi» per «androidi») o tronca («Educated Rod» per «Rodents»)
const unaLettera = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
};
const sfumata = (w, ws) => w.length >= 6 && !w.startsWith("#") && [...ws].some((x) => x.length >= 3 && ((x.length < w.length && w.startsWith(x)) || unaLettera(w, x)));
// IL FILE COPRE UN PEZZO DEL TITOLO: ogni parola nel nome o nella cartella
// della saga (la prima di «Libri», «Fumetti», «Manga» non dice niente), al
// piu' una sfumata, i numeri esatti nel nome, e almeno una parola piena
// scritta proprio nel nome: «La Saga di Elric Di Melniboné» e' «Elric. La
// saga (Michael Moorcock)» nella cartella «Elric Di Melniboné»
// UN TITOLO DI SOLE PAROLE COMUNI E UN NUMERO («Book Four») non dice quale
// libro: lo dice la saga (segnalato col rapporto del primo dicembre: «Book
// Four» di Kill Six Billion Demons detto senza file, accanto a «Kill Six
// Billion Demons - Book Four (2021)…» detto senza scheda). Vale se il numero
// e' nel nome e la saga intera nel nome o nelle cartelle (`sagaNelFile`).
function copre(p, ws, wc, sagaNelFile = false) {
  let sfumate = 0;
  for (const w of p) {
    if (ws.has(w) || (!w.startsWith("#") && wc.has(w))) continue;
    if (sfumate || !sfumata(w, ws)) return false;
    sfumate += 1;
  }
  return p.some((w) => piena(w) && ws.has(w)) || (sagaNelFile && p.some((w) => w.startsWith("#") && ws.has(w)));
}
// i numeri di un nome, senza gli anni
const numeri = (ws) => [...ws].filter((w) => w.startsWith("#") && !/^#(19|20)\d\d$/.test(w));
// UN ALTRO NUMERO E' UN ALTRO VOLUME (segnalato col terzo rapporto: «The
// Sandman - The Deluxe Edition Book 01» detto altra edizione del «Book 04»,
// perche' il pezzo «The Sandman» del titolo copre ogni file della saga). Se
// titolo e nome hanno numeri e nessuno in comune, il file non e' di quella
// scheda; un nome senza numeri («Castle of Wizardry») resta buono.
const altroNumero = (intero, ws) => {
  const nt = numeri(intero);
  const nf = numeri(ws);
  return nt.length > 0 && nf.length > 0 && !nt.some((n) => nf.includes(n));
};
// MA IL TITOLO VERO DEL VOLUME VALE PIU' DEL NUMERO (segnalato col quarto
// rapporto: «Dragonriders of Pern #03: Original 3 - The White Dragon» e il
// file «The White Dragon (Dragonriders of Pern Book 5)»: il numero della
// scheda e' l'ordine di lettura, quello del file l'ordine d'uscita). Il
// numero decide solo quando il file copre il titolo col nome della saga e
// basta: i pezzi che non sono la saga sono il titolo vero.
const pezziVeri = (titolo, saga) =>
  String(titolo || "")
    .split(/\s*:\s*|\s+-\s+|\.\s+|\s+(?:with\s+)?illustrat\w*\s+by\s+/i)
    .map(parole)
    .filter((p) => !p.every((w) => saga.has(w)));
// «Vol.10» e' il decimo: il titolo non ha estensione (`numeroDalNome` ci
// vedrebbe un «.10» da togliere)
const numeroDelTitolo = (t) => {
  const m = /^(?:v|vol\.?|volume|tomo)?\s*(\d{1,3})$/i.exec(String(t || "").trim());
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
};
const cartellaDi = (f) => new Set(f.cartelle.length >= 2 ? parole(f.cartelle.at(-1)) : []);
function abbinaDisco(libri, file, casaDi = () => null) {
  const perNome = new Map();
  for (const f of file) {
    const k = nomeNudo(f.nome);
    if (!perNome.has(k)) perNome.set(k, []);
    perNome.get(k).push(f);
  }
  // IL NOME INTERO VINCE SUL NOME NUDO (segnalato dal lettore coi BLAME!
  // «0 (1)»…«0 (10)», dieci schede e dieci file: tolto il «(3)» delle copie
  // di Windows si chiamavano tutti «0», e la prima scheda si prendeva tutti e
  // dieci i file). Un file che si chiama come una scheda, «(n)» compreso, e'
  // suo; il «(n)» resta il segno di una copia solo dove nessuna scheda porta
  // quel nome intero.
  const intero = (s) => String(s || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim().toLowerCase();
  const titoli = new Set(libri.map((b) => intero(b.title)));
  const diUnAltro = (f, b) => titoli.has(intero(f.nome)) && intero(f.nome) !== intero(b.title);
  const di = new Map();
  const presi = new Set();
  for (const b of libri) {
    // la stessa lista per due schede omonime: chi conta i volumi la riconosce
    // per identita' (`usati`), e una copia filtrata li conterebbe due volte
    const tutti = perNome.get(nomeNudo(b.title));
    const fs = tutti?.some((f) => diUnAltro(f, b)) ? tutti.filter((f) => !diUnAltro(f, b)) : tutti;
    if (fs?.length) {
      di.set(b, fs);
      for (const f of fs) presi.add(f);
    }
  }
  // DUE SCHEDE DELLO STESSO VOLUME (stesso titolo, stessa saga) non sono un
  // dubbio fra due libri (segnalato col rapporto del primo dicembre: le due
  // «Shadows of Treachery» si fermavano a vicenda, e i loro due file restavano
  // senza scheda): cerca la prima, e la gemella prende lo stesso file
  const gemellaDi = new Map();
  const primaPer = new Map();
  for (const b of libri) {
    const k = `${nomeNudo(b.title)}|${chiave(b.saga)}`;
    if (primaPer.has(k)) gemellaDi.set(b, primaPer.get(k));
    else primaPer.set(k, b);
  }
  const liberi = file.filter((f) => !presi.has(f));
  const insiemi = new Map(liberi.map((f) => [f, new Set(parole(f.nome))]));
  const cartelle = new Map(liberi.map((f) => [f, cartellaDi(f)]));
  const tutteLeCartelle = new Map(liberi.map((f) => [f, new Set(parole(f.cartelle.join(" ")))]));
  // L'AUTORE DI UN ALTRO LIBRO NEL NOME DEL FILE (segnalato dal lettore il 4
  // dicembre: «Malazan 28 - The Tales of Witness 03 - Legacies of Betrayal
  // (Steven Erikson)» preso dalla scheda dell'antologia dell'Eresia, di
  // «Various», con lo stesso titolo: il file non entrava mai, e «Riordina»
  // l'avrebbe portato fra i libri del 40K). Un nome intero di un autore della
  // biblioteca nel nome del file, che con l'autore della scheda non ha una
  // parola in comune, dice che e' il libro di un altro. Senza autore sulla
  // scheda, o senza un autore nel file, decide il titolo come prima.
  const nomiDegliAutori = new Map();
  for (const b of libri)
    for (const a of String(b.author || "").split(/\s*(?:;|&|\band\b)\s*/i)) {
      const ws = parole(a).filter(piena);
      if (ws.length >= 2) nomiDegliAutori.set([...ws].sort().join(" "), ws);
    }
  const autoriNelFile = new Map(liberi.map((f) => [f, [...nomiDegliAutori.values()].filter((ws) => ws.every((w) => insiemi.get(f).has(w)))]));
  const diUnAltroAutore = (b, f) => {
    const nelFile = autoriNelFile.get(f);
    const suoi = new Set(parole(b.author).filter(piena));
    // (un file che nomina piu' autori della biblioteca e' un'antologia, come
    // le antologie dell'Eresia di «Various»: il titolo decide come prima)
    return nelFile.length === 1 && suoi.size > 0 && !nelFile[0].some((w) => suoi.has(w));
  };
  // le coppie di tutte le schede: quelle gia' abbinate per nome servono a
  // riconoscere le loro altre edizioni
  const coppie = [];
  for (const b of libri) {
    if (gemellaDi.has(b)) continue;
    const intero = parole(b.title);
    if (!intero.length || (intero.length === 1 && intero[0].length < 4)) continue;
    // LA FIRMA DI CHI HA MESSO IN GIRO IL FUMETTO NON E' UN PEZZO DEL TITOLO
    // (segnalato col rapporto del 12 novembre: «(Son of Ultron-Empire)» e
    // «GetComics.INFO» in coda a Weird Tales coprivano ogni B.P.R.D. con la
    // stessa firma, detto altra edizione di Weird Tales)
    // L'AUTORE NEL TITOLO NON E' UN PEZZO DEL TITOLO (segnalato col rapporto
    // del primo dicembre: «The Blade Itself (Joe Abercrombie)» detto altra
    // edizione di «Abercrombie, Joe - The Heroes», perche' il pezzo
    // «Abercrombie, Joe» copriva ogni libro di Abercrombie)
    const autore = new Set([...parole(b.author), ...parole(/^([^,\-–]+,[^\-–]+?)\s+[-–]\s+/.exec(String(b.title || ""))?.[1])]);
    const pezzi = [intero, ...pezziDi(senzaEtichette(b.title))].filter((p, i) => i === 0 || !p.every((w) => autore.has(w)));
    const casa = casaDi(b);
    const suo = new Set(intero);
    const veri = pezziVeri(b.title, new Set(parole(b.saga)));
    const sagaPiene = parole(b.saga).filter(piena);
    for (const f of liberi) {
      const ws = insiemi.get(f);
      const wc = cartelle.get(f);
      const sagaNelFile = sagaPiene.length > 0 && sagaPiene.every((w) => ws.has(w) || tutteLeCartelle.get(f).has(w));
      if (!pezzi.some((p) => copre(p, ws, wc, sagaNelFile))) continue;
      if (diUnAltroAutore(b, f)) continue;
      if (altroNumero(intero, ws) && !veri.some((p) => copre(p, ws, wc))) continue;
      const contano = [...ws].filter((w) => !RUMORE.has(w) && !/^#(19|20)\d\d$/.test(w));
      const comuni = contano.filter((w) => suo.has(w)).length;
      const aCasa = casa && casa === f.cartelle.map((x) => x.toLowerCase()).join("/") ? 0.001 : 0;
      // A PARI TITOLO, L'AUTORE NEL NOME E LA SAGA FRA LE CARTELLE (dal
      // rapporto del 13 novembre: «The Truth - Terry Pratchett.epub» nella
      // cartella Discworld, e due schede «The Truth», di Pratchett e di
      // Cahill: nel dubbio nessuna delle due lo prendeva)
      const suoAutore = parole(b.author).some((w) => w.length >= 4 && !w.startsWith("#") && ws.has(w)) ? 0.0004 : 0;
      const sagaQui = parole(b.saga).filter(piena);
      const inCartella = sagaQui.length && sagaQui.every((w) => tutteLeCartelle.get(f).has(w)) ? 0.0004 : 0;
      coppie.push({ b, f, punti: comuni / (suo.size + contano.length - comuni || 1) + aCasa + suoAutore + inCartella });
    }
  }
  // a pari punti il file piu' grande per primo (vedi `stessoLibro`)
  coppie.sort((x, y) => y.punti - x.punti || y.f.byte - x.f.byte);
  const libro = new Set(di.keys());
  const preso = new Set();
  // nel dubbio niente: due file che coprono una scheda allo stesso modo (o due
  // schede lo stesso file) fermano tutt'e due, anche piu' in giu'
  const pari = (x, y) => Math.abs(x.punti - y.punti) < 1e-9;
  const uguali = (f, g) => f.byte === g.byte && estDi(f.nome) === estDi(g.nome);
  // MA DUE FILE CON LE STESSE PAROLE SONO LO STESSO LIBRO in due edizioni
  // («Neuromancer (William Gibson).epub» e «… (2).epub», «The Hobbit
  // (Tolkien, J R R)» e «The Hobbit (J. R. R. Tolkien)»): non un dubbio su
  // quale volume sia, e la scheda prende il piu' grande. «Spawn v24» e «v25»
  // hanno un numero diverso, e restano un dubbio.
  const firma = (f) => [...insiemi.get(f)].sort().join(" ");
  const stessoLibro = (f, g) => estDi(f.nome) === estDi(g.nome) && firma(f) === firma(g);
  for (const c of coppie) {
    if (libro.has(c.b) || preso.has(c.f)) continue;
    const rivale = coppie.find((d) => d !== c && pari(c, d) && ((d.b === c.b && !preso.has(d.f) && !uguali(d.f, c.f) && !stessoLibro(d.f, c.f)) || (d.f === c.f && !libro.has(d.b))));
    libro.add(c.b);
    preso.add(c.f);
    if (rivale) {
      libro.add(rivale.b);
      preso.add(rivale.f);
      continue;
    }
    di.set(c.b, [c.f]);
  }
  // le altre copie, stesso peso e stessa estensione di un file gia' preso:
  // vanno con lui (il rapporto le dice copie)
  const daPeso = new Map();
  for (const [b, fs] of di) for (const f of fs) daPeso.set(`${f.byte}|${estDi(f.nome)}`, b);
  const usato = (f) => [...di.values()].some((fs) => fs.includes(f));
  for (const f of liberi) {
    if (usato(f) || !(f.byte > 0)) continue;
    const b = daPeso.get(`${f.byte}|${estDi(f.nome)}`);
    if (b) di.set(b, [...di.get(b), f]);
  }
  // IL VOLUME CHE IL NOME NON DICE, MA LA SAGA E IL NUMERO SI': «Monsters Gonna
  // Monster», volume 10 di «I Hate Fairyland», e' «I Hate Fairyland v10 (2026)
  // (Collection)…». Solo un file con tutte le parole della saga (nel nome o
  // nella sua cartella) e il solo numero della scheda (gli anni non contano),
  // e solo se il file e' di quella scheda sola e la scheda ha quel file solo.
  const perSaga = [];
  // IL NUMERO DELLA SCHEDA E' ANCHE NEL TITOLO, E QUELLO DEL FILE ANCHE FRA
  // PARENTESI (segnalato col rapporto del primo dicembre: i dieci BLAME!
  // «Vol.1»…«Vol.10» senza file, e i dieci «0 (1)»…«0 (10)» della loro
  // cartella senza scheda): «0 (4)» e' il quarto (`numeroDalNome`)
  for (const b of libri) {
    const nScheda = Number(b.sagaOrder) > 0 ? Number(b.sagaOrder) : numeroDelTitolo(b.title);
    if (di.has(b) || gemellaDi.has(b) || !b.saga || !(nScheda > 0)) continue;
    const saga = parole(b.saga).filter((w) => !w.startsWith("#"));
    for (const f of liberi) {
      if (usato(f)) continue;
      const ws = insiemi.get(f);
      const n = numeri(ws);
      const nFile = numeroDalNome(f.nome) ?? (n.length === 1 ? Number(n[0].slice(1)) : null);
      if (nFile === nScheda && saga.every((w) => ws.has(w) || cartelle.get(f).has(w))) perSaga.push({ b, f });
    }
  }
  for (const c of perSaga) if (perSaga.filter((d) => d.b === c.b || d.f === c.f).length === 1) di.set(c.b, [c.f]);
  // IL VOLUME DI UNA GUIDA, CHE LA SCHEDA SCRIVE COL TITOLO STORTO (dal
  // rapporto del 5 dicembre: «The Blade Itself (Joe Abercrombie)» senza
  // scheda, e la scheda era «Abercrombie, Joe - The First Law 01», serie
  // «The First Law Trilogy», numero 1). Il file che una guida riconosce come
  // un suo volume e' della scheda che e' quel volume: la guida la riconosce
  // anche lei o, quando il titolo non lo dice, la scheda ha la serie col nome
  // della guida e lo stesso numero. Sempre con una parola dell'autore nel nome
  // del file, una scheda sola e un file solo per lei; se il suo file ce l'ha
  // gia', e' un'altra edizione (sotto).
  const posto = (r) => (r && !r.forma && Number(r.sagaOrder) > 0 ? `${chiave(r.saga)}|${Number(r.sagaOrder)}` : null);
  const postoDi = new Map();
  for (const b of libri) {
    if (gemellaDi.has(b)) continue;
    const r = riconosci({ title: b.title, author: b.author, saga: b.saga });
    if (r) postoDi.set(b, { k: posto(r), n: posto(r) ? Number(r.sagaOrder) : null });
    else if (Number(b.sagaOrder) > 0) postoDi.set(b, { k: `${chiave(b.series)}|${Number(b.sagaOrder)}` });
  }
  const perGuida = [];
  for (const f of liberi) {
    if (usato(f)) continue;
    const k = posto(riconosci({ fileName: f.nome }));
    if (!k) continue;
    const ws = insiemi.get(f);
    for (const [b, p] of postoDi)
      if (p.k === k && parole(b.author).some((w) => piena(w) && ws.has(w))) perGuida.push({ b, f });
  }
  const daGuida = new Map();
  for (const c of perGuida) {
    if (perGuida.some((d) => d.f === c.f && d.b !== c.b)) continue;
    if (!di.has(c.b) && perGuida.filter((d) => d.b === c.b).length === 1) di.set(c.b, [c.f]);
    else daGuida.set(c.f, c.b);
  }
  // la gemella, la stessa lista: chi conta i volumi la riconosce per identita'
  for (const [b, g] of gemellaDi) if (!di.has(b) && di.has(g)) di.set(b, di.get(g));
  // LE ALTRE EDIZIONI: un file rimasto che copre una scheda che il suo file ce
  // l'ha gia' non e' «senza scheda» (aggiungerlo farebbe un doppione): si
  // dice di chi e', se e' di una scheda sola
  const altre = new Map();
  for (const f of liberi) {
    if (usato(f)) continue;
    const suoi = coppie.filter((c) => c.f === f && di.has(c.b));
    if (!suoi.length && daGuida.has(f) && di.has(daGuida.get(f))) suoi.push({ b: daGuida.get(f), f, punti: 1 });
    if (!suoi.length) continue;
    const primo = suoi[0];
    if (suoi.some((c) => c.b !== primo.b && pari(c, primo))) continue;
    // UN ALTRO VOLUME NON E' UN'ALTRA EDIZIONE (segnalato col rapporto del
    // primo dicembre, e visto sull'elenco del NAS: «Hellboy Universe - The
    // Secret Histories v02 (2026)» detto altra edizione della scheda senza
    // numero, che ha gia' «… The Secret Histories (2021)»). Solo il numero di
    // VOLUME scritto come tale («v02», «Book 02»): «[Discworld 34] - Thud!»
    // e' Thud!, e «Manacled 1» e' Manacled. Diverso da quello del file della
    // scheda, o dal 2 in su dove scheda e file non ne hanno: resta senza scheda
    const nF = volumeDelFile(f.nome);
    // (quando il file della scheda non lo scrive, il numero della guida:
    // «Malazan Empire Book 03 - Memories of Ice» accanto a «Malazan 03 -
    // Memories of Ice» era detto un altro volume. Mai il numero scritto sulla
    // scheda: in un mondo numerato col mondo e' il posto nel mondo, in Hellboy
    // l'ordine di lettura, e le forme di Hellboy dicono l'ordine anche loro)
    const nS = volumeDelFile(di.get(primo.b)[0].nome) ?? postoDi.get(primo.b)?.n;
    if (nF != null && (nS != null ? nS !== nF : nF >= 2 && !numeri(new Set(parole(primo.b.title))).length)) continue;
    altre.set(f, primo.b);
  }
  return { di, altre };
}
const volumeDelFile = (nome) => {
  const m = /(?:^|[^\p{L}])(?:v|vol\.?|volume|book|tomo|libro)\s*0*(\d{1,3})(?![\d])/iu.exec(String(nome || "").replace(/\.[a-z0-9]{2,5}$/i, ""));
  return m ? Number(m[1]) : null;
};
const estDi = (n) => (/\.([a-z0-9]{2,5})$/i.exec(n || "")?.[1] || "").toLowerCase();

// Il rapporto. `tipoDi` dice la sezione di una scheda; `qui` e `sullAltro`
// dove sta il file di un volume che sul disco non c'e'. Due schede dello stesso
// volume (doppioni) puntano allo stesso file: si sposta una volta, e solo se
// le due schede dicono la stessa casa. Due file per la stessa scheda: uno
// solo e' il volume, gli altri sono doppioni sul disco, e si dicono.
export function controllaDisco(libri, file, { tipoDi = () => "libri", qui = () => false, sullAltro = () => false, leggendo = () => false } = {}) {
  const vivi = (libri || []).filter((b) => b?.id);
  // un file da 0 byte e' una copia rimasta a meta' (lo spostamento lo
  // riempie al giro dopo): non e' un volume, si dice a parte
  const pieni = (file || []).filter((f) => f.byte > 0);
  const { di, altre } = abbinaDisco(vivi, pieni, (b) => casaDi(b, tipoDi(b)).map(chiave).join("/"));
  const esito = { aPosto: [], daSpostare: [], doppioni: [], altreEdizioni: [], vuoti: (file || []).filter((f) => !(f.byte > 0)), mancano: { qui: [], altrove: [], nessuno: [] }, senzaScheda: [], daSegnare: [], daRaccogliere: [], byte: 0 };
  const case_ = new Map();
  const usati = new Set();
  for (const b of vivi) {
    const fs = di.get(b);
    if (!fs) {
      if (qui(b.id)) esito.mancano.qui.push(b);
      else if (!b.fileTolto) esito.mancano.altrove.push(b);
      else esito.mancano.nessuno.push(b);
      continue;
    }
    const casa = casaDi(b, tipoDi(b));
    for (const f of fs) {
      if (!case_.has(f)) case_.set(f, { libri: [], case: new Set() });
      case_.get(f).libri.push(b);
      case_.get(f).case.add(casa.map(chiave).join("/"));
    }
    usati.add(fs);
  }
  // UNA COPIA IN PIU' HA LO STESSO PESO (segnalato dal lettore con lo
  // screenshot: dieci Blame! «0.cbz», «0 (2).cbz»… chiamati copie, ed erano
  // dieci volumi diversi che su Drive si chiamavano tutti «0»). Fra i file
  // con lo stesso nome, uno per peso e' un volume; uno con un peso gia' visto
  // e' una copia. Si tiene, per ogni peso, quello gia' nella sua casa.
  const aCasa = (f) => case_.get(f).case.has(f.cartelle.map(chiave).join("/"));
  for (const fs of usati) {
    const perPeso = new Map();
    for (const f of fs) {
      const g = perPeso.get(f.byte);
      if (!g || (!aCasa(g) && aCasa(f))) perPeso.set(f.byte, f);
    }
    const volumi = new Set(perPeso.values());
    for (const f of fs) if (!volumi.has(f)) esito.doppioni.push(f);
    for (const f of volumi) {
      esito.byte += f.byte;
      const c = case_.get(f);
      // UN VOLUME SENZA SAGA NELLA CARTELLA DI UNA SAGA non e' fuori posto: e'
      // la scheda che non sa dove sta («0 (1)» dentro «Manga/BLAME!»).
      // «Riordina» lo portava fuori dalla sua saga; ora resta, e la scheda si
      // propone nella raccolta della cartella (`sagaDallaCartella`). Una saga
      // tolta a mano resta tolta.
      const solo = c.libri[0];
      const cartella = c.libri.every((b) => !String(b.saga || "").trim() && !b.sagaTolta) ? sagaDallaCartella(f.cartelle) : null;
      if (cartella) {
        esito.aPosto.push({ libro: solo, file: f });
        const n = solo.sagaOrder ?? sagaDalTitolo({ title: solo.title, fileName: f.nome, fileType: solo.fileType })?.sagaOrder ?? numeroDalNome(f.nome);
        esito.daRaccogliere.push({ libro: solo, file: f, ...cartella, ...(n != null ? { sagaOrder: n } : {}) });
      } else if (aCasa(f)) esito.aPosto.push({ libro: c.libri[0], file: f });
      else if (c.libri.length === 1 && dentroLaSuaSerie(solo, f, casaDi(solo, tipoDi(solo)))) {
        // LA TERZA CARTELLA E' LA PARTE (il lettore: «fai contare anche il
        // terzo livello»): un volume una cartella sotto la sua serie, con la
        // scheda che una parte non ce l'ha, non e' fuori posto — «Riordina»
        // lo riportava su. Si propone di scrivere la parte.
        esito.aPosto.push({ libro: solo, file: f });
        esito.daRaccogliere.push({ libro: solo, file: f, ...sagaDallaCartella(f.cartelle) });
      }
      else if (c.libri.length === 1 && nelSuoGruppo(f, casaDi(solo, tipoDi(solo)))) {
        esito.aPosto.push({ libro: solo, file: f });
        esito.daRaccogliere.push({ libro: solo, file: f, ...sagaDallaCartella(f.cartelle), gruppo: true });
      }
      else if (c.case.size === 1) {
        const b = c.libri[0];
        esito.daSpostare.push({ libro: b, file: f, a: casaDi(b, tipoDi(b)) });
      }
    }
  }
  // LA SCHEDA CHE CREDE PERSO UN VOLUME CHE E' SUL DISCO (segnalato dal
  // lettore: «A Time of Blood», «Morning Star» e altri 158 «ne' qui ne' nel
  // cloud», con 1665 volumi su 1673 sul disco). Scesi coi file che nessuna
  // scheda usava, o prima che il disco li sapesse riconoscere: la scheda non
  // era stata segnata, e restava senza file da nessuna parte. Si propongono
  // da segnare (`fileTolto`) — solo chi non ha il file qui ne' sull'altro
  // dispositivo (`sullAltro`: il segno arriva anche la', e la' toglierebbe
  // il file), e mai chi stai leggendo.
  const segnati = new Set();
  for (const c of case_.values())
    for (const b of c.libri) if (!b.fileTolto && !qui(b.id) && !sullAltro(b.id) && !leggendo(b.id) && !segnati.has(b)) segnati.add(b);
  esito.daSegnare = [...segnati];
  const visti = new Set([...case_.keys()]);
  for (const [f, b] of altre) if (!visti.has(f)) esito.altreEdizioni.push({ file: f, libro: b });
  const altreViste = new Set(esito.altreEdizioni.map((x) => x.file));
  esito.senzaScheda = pieni.filter((f) => !visti.has(f) && !altreViste.has(f));
  // FORSE E' IL SUO FILE (`daAbbinare`): la scheda senza file e il file
  // senza scheda escono dai loro elenchi e si propongono insieme
  esito.daAbbinare = abbinamentiProposti([...esito.mancano.qui, ...esito.mancano.altrove, ...esito.mancano.nessuno], esito.senzaScheda).map((x) => ({ ...x, a: casaDi(x.libro, tipoDi(x.libro)), nome: nomeDalTitolo(x.libro.title, x.file.nome) }));
  const libriAbbinati = new Set(esito.daAbbinare.map((x) => x.libro));
  const fileAbbinati = new Set(esito.daAbbinare.map((x) => x.file));
  for (const k of Object.keys(esito.mancano)) esito.mancano[k] = esito.mancano[k].filter((b) => !libriAbbinati.has(b));
  esito.senzaScheda = esito.senzaScheda.filter((f) => !fileAbbinati.has(f));
  // DA ELIMINARE (`daEliminare`): le schede senza file da nessuna parte che
  // un file l'avevano (i capitoli di Kagurabachi), mai i segnaposto fatti
  // apposta, mai quelle che l'altro dispositivo dice di avere
  esito.daEliminare = esito.mancano.nessuno.filter((b) => !segnaposto(b) && !sullAltro(b.id));
  return esito;
}

// IL NOME DEL FILE DAL TITOLO DELLA SCHEDA, con l'estensione di prima (la
// regola del NAS, `nomeDalTitolo` in `allineaNas.js`)
const estensioneDi = (nome) => /\.[a-z0-9]{2,5}$/i.exec(nome || "")?.[0] || "";
export const nomeDalTitolo = (titolo, vecchio) => `${nomeSicuro(String(titolo || "").trim())}${estensioneDi(vecchio)}`;

// FORSE E' IL SUO FILE (chiesto dal lettore col rapporto del 5 dicembre: «La
// Saga di Elric Di Melniboné», scheda senza file, ed «Elric. La saga (Michael
// Moorcock).epub», file senza scheda, troppo diversi per l'abbinamento). Una
// scheda che non ha trovato il suo file e un file che non ha trovato la sua
// scheda si propongono insieme se il nome del file dice l'autore (una sua
// parola di almeno quattro lettere) e almeno una parola piena del titolo che
// non sia dell'autore, senza un numero diverso; e solo se l'una ha un
// candidato solo e l'altro anche (nel dubbio niente). Si propone e basta: il
// tasto rinomina il file col titolo della scheda.
function abbinamentiProposti(schede = [], file = []) {
  const candidati = new Map();
  const perFile = new Map();
  for (const b of schede) {
    const autore = new Set(parole(b.author).filter((w) => w.length >= 4 && !w.startsWith("#")));
    const titolo = parole(b.title).filter((w) => piena(w) && w.length >= 4 && !autore.has(w));
    const intero = new Set(parole(b.title));
    for (const f of file) {
      // il nome del file, mai le cartelle: «The First Law Trilogy» e' la
      // cartella di ogni volume della serie
      const ws = new Set(parole(f.nome));
      if (![...autore].some((w) => ws.has(w)) || !titolo.some((w) => ws.has(w)) || altroNumero(intero, ws)) continue;
      candidati.set(b, [...(candidati.get(b) || []), f]);
      perFile.set(f, [...(perFile.get(f) || []), b]);
    }
  }
  const proposti = [];
  for (const [b, fs] of candidati) if (fs.length === 1 && perFile.get(fs[0]).length === 1) proposti.push({ libro: b, file: fs[0] });
  return proposti;
}

// LE COPIE IDENTICHE CON UN ALTRO NOME (chiesto dal lettore, coi Discworld
// del rapporto: «[Discworld 23] - Carpe Jugulum» e «Carpe Jugulum - Terry
// Pratchett», 457494 byte tutt'e due, dette «altre edizioni» della scheda
// che ha gia' «Carpe Jugulum.epub»). Un'«altra edizione» che pesa come il
// file della sua scheda, o come un'altra edizione della stessa scheda, e ha
// la stessa impronta (`impronta(f)`, quella di KOReader: campioni del
// contenuto, letti a pezzi) e' una copia, e va da parte come le copie con lo
// stesso nome; resta il file della scheda, se no la prima. Un intoppo nel
// leggere un file lo lascia fra le altre edizioni.
export async function conCopieIdentiche(r, { impronta }) {
  const suoi = new Map();
  for (const x of [...(r?.aPosto || []), ...(r?.daSpostare || [])]) suoi.set(x.libro, [...(suoi.get(x.libro) || []), x.file]);
  const tenuti = new Map();
  const identiche = [];
  const letta = new Map();
  const di = (f) => {
    if (!letta.has(f)) letta.set(f, Promise.resolve().then(() => impronta(f)).catch(() => null));
    return letta.get(f);
  };
  for (const x of r?.altreEdizioni || []) {
    if (!tenuti.has(x.libro)) tenuti.set(x.libro, [...(suoi.get(x.libro) || [])]);
    const accanto = tenuti.get(x.libro);
    const pari = accanto.filter((f) => f.byte === x.file.byte && f !== x.file);
    const mia = pari.length ? await di(x.file) : null;
    let uguale = null;
    if (mia != null) for (const f of pari) if ((await di(f)) === mia) { uguale = f; break; }
    if (uguale) identiche.push({ ...x, di: uguale });
    else accanto.push(x.file);
  }
  const via = new Set(identiche.map((x) => x.file));
  return { ...r, identiche, altreEdizioni: (r?.altreEdizioni || []).filter((x) => !via.has(x.file)) };
}

const altroNome = (nome, n) => {
  const i = nome.lastIndexOf(".");
  return i > 0 ? `${nome.slice(0, i)} (${n})${nome.slice(i)}` : `${nome} (${n})`;
};

// RIORDINARE: ogni file nella casa della sua scheda, dentro lo stesso disco.
// Un file con lo stesso nome e lo stesso peso gia' la' e' lo stesso volume:
// non si tocca niente e si dice (doppione). Con un altro peso e' un altro
// file: «nome (2)». Si sposta con `move` (Chrome lo fa nel posto); dove non
// c'e' o non riesce, si copia, si guarda il peso, e solo allora si toglie
// l'originale. Un intoppo e' di quel file.
export async function riordinaDisco(voci, { radice, vivo = () => true, onProgress } = {}) {
  const esito = { spostati: 0, doppioni: [], mancati: [], fermato: false };
  for (let i = 0; i < (voci || []).length; i++) {
    if (!vivo()) {
      esito.fermato = true;
      break;
    }
    const v = voci[i];
    onProgress?.({ i, totale: voci.length, nome: v.file.nome, presi: 0, byte: 0 });
    try {
      const dir = await cartellaDentro(radice, v.a);
      // `nome`: il file cambia anche nome (l'abbinamento proposto)
      const voluto = v.nome || v.file.nome;
      let nome = voluto;
      let doppione = false;
      for (let n = 2; ; n++) {
        const gia = await dir.getFileHandle(nome).catch(() => null);
        if (!gia) break;
        if ((await gia.getFile()).size === v.file.byte) {
          doppione = true;
          break;
        }
        if (n > 99) throw new Error("troppi file con lo stesso nome");
        nome = altroNome(voluto, n);
      }
      if (doppione) {
        esito.doppioni.push(v);
        continue;
      }
      let mosso = false;
      if (typeof v.file.handle.move === "function") {
        mosso = await v.file.handle.move(dir, nome).then(
          () => true,
          () => false
        );
      }
      if (!mosso) {
        const nuovo = await dir.getFileHandle(nome, { create: true });
        await (await v.file.handle.getFile()).stream().pipeTo(await nuovo.createWritable());
        if ((await nuovo.getFile()).size !== v.file.byte) {
          await dir.removeEntry(nome).catch(() => {});
          esito.mancati.push(v);
          continue;
        }
        await v.file.dir.removeEntry(v.file.nome);
      }
      esito.spostati += 1;
    } catch {
      esito.mancati.push(v);
    }
  }
  return esito;
}

// LE COPIE IN PIU' E LE ALTRE EDIZIONI, MESSE DA PARTE (chiesto dal lettore,
// col rapporto del disco in mano: 29 altre edizioni e 16 copie, cinque GB di
// fumetti doppi). Non si cancella niente: si spostano in `_Doppioni` con le
// loro cartelle (due file con lo stesso nome in due saghe non si incontrano),
// e il lettore li guarda e svuota a mano. I file collegati alle schede non
// sono mai fra questi.
// SOLO LE COPIE IDENTICHE (il lettore, dopo averlo premuto: «mi hai tolto
// libri che non dovevi togliere»). Un'«altra edizione» e' un'ipotesi del
// controllo, e puo' essere un altro libro: il Book Two scambiato per il
// Three, l'Omnibus che contiene piu' storie del volume. Quella si dice, e la
// sposta il lettore.
export function daMettereDaParte(r) {
  return [...(r?.doppioni || []), ...(r?.identiche || []).map((x) => x.file)].map((f) => ({ libro: {}, file: f, a: [DA_PARTE, ...f.cartelle] }));
}
// RIMETTERE A POSTO quel che sta in `_Doppioni`: ogni file nella cartella da
// cui era venuto (le sue cartelle sotto `_Doppioni` sono quelle di prima),
// con lo spostamento di «Riordina», che non copre mai un file.
export async function daRimettereAPosto(radice, opz) {
  const dp = await radice.getDirectoryHandle(DA_PARTE).catch(() => null);
  if (!dp) return [];
  return (await elencaDisco(dp, [], opz)).map((f) => ({ libro: {}, file: { ...f, cartelle: [DA_PARTE, ...f.cartelle] }, a: f.cartelle }));
}
export function fraseRimessi(e) {
  const parti = [];
  if (e.spostati) parti.push(`↩ ${e.spostati === 1 ? "Un file rimesso" : `${e.spostati} file rimessi`} al suo posto`);
  if (e.doppioni.length) parti.push(`${e.doppioni.length === 1 ? "uno c'era già, uguale, ed è rimasto" : `${e.doppioni.length} c'erano già, uguali, e sono rimasti`} in «${DA_PARTE}»`);
  if (e.mancati.length) parti.push(`${e.mancati.length === 1 ? "uno non si è spostato" : `${e.mancati.length} non si sono spostati`}`);
  if (e.fermato) parti.push("fermato: il resto è in «_Doppioni»");
  return parti.join(" · ") || "Niente da rimettere a posto";
}

export function fraseDaParte(e) {
  const parti = [];
  if (e.spostati) parti.push(`🗃 ${e.spostati === 1 ? "Un file messo" : `${e.spostati} file messi`} da parte in «${DA_PARTE}»: guardali e svuota la cartella quando vuoi`);
  if (e.doppioni.length) parti.push(`${e.doppioni.length === 1 ? "uno c'era già, ed è rimasto" : `${e.doppioni.length} c'erano già, e sono rimasti`} dov'${e.doppioni.length === 1 ? "era" : "erano"}`);
  if (e.mancati.length) parti.push(`${e.mancati.length === 1 ? "uno non si è spostato" : `${e.mancati.length} non si sono spostati`}`);
  if (e.fermato) parti.push("fermato: il resto è dov'era");
  return parti.join(" · ") || "Niente da mettere da parte";
}

const quanti = (n, uno, molti) => (n === 1 ? uno : `${n} ${molti}`);
// «Forse e' il suo file» (`daAbbinare`): il file prende il titolo della scheda
export function fraseAbbinati(e) {
  const parti = [];
  if (e.spostati) parti.push(`✏ ${quanti(e.spostati, "Un file rinominato", "file rinominati")} col titolo della scheda: al prossimo controllo ${e.spostati === 1 ? "è il suo" : "sono i loro"}`);
  if (e.mancati.length) parti.push(`${quanti(e.mancati.length, "uno non si è rinominato", "non si sono rinominati")}`);
  if (e.fermato) parti.push("fermato: il resto è com'era");
  return parti.join(" · ") || "Niente da rinominare";
}
export function fraseRiordino(e) {
  const parti = [];
  if (e.spostati) parti.push(`🗂 ${quanti(e.spostati, "Un volume", "volumi")} nella cartella della sua saga`);
  if (e.doppioni.length) parti.push(`${quanti(e.doppioni.length, "uno era già là", "erano già là")} con lo stesso peso: ${e.doppioni.length === 1 ? "è rimasto" : "sono rimasti"} anche dov'${e.doppioni.length === 1 ? "era" : "erano"}`);
  if (e.mancati.length) parti.push(`${quanti(e.mancati.length, "uno non si è spostato", "non si sono spostati")}`);
  if (e.fermato) parti.push("fermato: il resto è dov'era");
  return parti.join(" · ") || "Niente da riordinare";
}

// IL RAPPORTO INTERO, da copiare (il pannello taglia le liste lunghe: «e altri
// 140»). Titoli e percorsi: e' il lettore che lo legge, o lo manda a chi lo
// aiuta; non parte da solo verso nessuno.
export function rapportoDisco(r) {
  const righe = [];
  const titoli = (bs) => bs.map((b) => `  - ${b.title}${b.saga ? ` [${b.saga}]` : ""}`);
  const file = (fs) => fs.map((f) => `  - ${[...f.cartelle, f.nome].join(" / ")} (${f.byte} byte)`);
  righe.push(`Volumi sul disco: ${r.aPosto.length + r.daSpostare.length}, byte ${r.byte}`);
  if (r.daSpostare.length) righe.push(`Da riordinare (${r.daSpostare.length}):`, ...r.daSpostare.map((v) => `  - ${v.libro.title}: ${v.file.cartelle.join(" / ") || "book-companion"} -> ${v.a.join(" / ")}`));
  const m = r.mancano;
  for (const [bs, dove] of [[m.qui, "solo su questo dispositivo"], [m.altrove, "non qui: forse sull'altro dispositivo"], [m.nessuno, "senza file da nessuna parte"]])
    if (bs.length) righe.push(`Mancano dal disco, ${dove} (${bs.length}):`, ...titoli(bs));
  if (r.senzaScheda.length) righe.push(`File senza scheda (${r.senzaScheda.length}):`, ...file(r.senzaScheda));
  if (r.daAbbinare?.length) righe.push(`Forse e' il suo file: la scheda senza file e il file senza scheda (${r.daAbbinare.length}):`, ...r.daAbbinare.map((x) => `${file([x.file])[0]} -> ${x.libro.title}`));
  if (r.identiche?.length) righe.push(`Copie identiche con un altro nome, stesso peso e stesso contenuto (${r.identiche.length}):`, ...r.identiche.map((x) => `${file([x.file])[0]} = ${[...x.di.cartelle, x.di.nome].join(" / ")}`));
  if (r.altreEdizioni?.length) righe.push(`Altre edizioni di volumi che hanno gia' il loro file (${r.altreEdizioni.length}):`, ...r.altreEdizioni.map((x) => `${file([x.file])[0]} -> ${x.libro.title}`));
  if (r.daRaccogliere?.length) righe.push(`In una cartella che la scheda non dice, raccolta, serie o parte (${r.daRaccogliere.length}):`, ...r.daRaccogliere.map((v) => `  - ${v.libro.title} -> ${v.saga}${v.ciclo ? ` / ${v.ciclo}` : ""}${v.parte ? ` / ${v.parte}` : ""}`));
  if (r.daSegnare?.length) righe.push(`Sul disco, ma la scheda li crede persi (${r.daSegnare.length}):`, ...titoli(r.daSegnare));
  if (r.vuoti?.length) righe.push(`File vuoti, copie rimaste a meta' (${r.vuoti.length}):`, ...file(r.vuoti));
  if (r.doppioni.length) righe.push(`Copie in piu', stesso peso di un file gia' preso (${r.doppioni.length}):`, ...file(r.doppioni));
  return righe.join("\n");
}

// IMPORTARE DAL DISCO, SENZA DRIVE (chiesto dal lettore: «preparami
// l'importazione solo dal disco senza drive»). I fumetti caricati a mano su
// Drive e mai entrati in biblioteca (Locke & Key, Head Lopper, Spawn…) sono
// scesi sul disco senza scheda; con «Aggiungi libri» i byte entrerebbero nel
// browser. Qui entrano le sole schede: titolo, saga, copertina letti dal
// file del disco (`importaDaFuori`), ognuna gia' segnata come spostata
// sull'HDD (`fileTolto`): nessun byte nel browser, niente da caricare.
const SEZIONE = { manga: "manga", fumetti: "fumetti", libri: "libri" };
export function vociDalDisco(file) {
  return (file || []).map((f) => ({
    id: `disco:${[...f.cartelle, f.nome].join("/")}`,
    name: f.nome,
    size: f.byte,
    ...(SEZIONE[chiave(f.cartelle[0])] && SEZIONE[chiave(f.cartelle[0])] !== "libri" ? { tipo: SEZIONE[chiave(f.cartelle[0])] } : {}),
    handle: f.handle,
    cartelle: f.cartelle || [],
  }));
}
// le schede dopo l'import: le nuove e quelle a cui il file e' tornato sono
// tutte sul disco
export function schedeDalDisco(libri, esito) {
  const tornati = new Map((esito?.ritrovati || []).map((r) => [r.id, r]));
  const prima = (libri || []).map((b) => (tornati.has(b.id) ? { ...b, ...(tornati.get(b.id).impronta ? { impronta: tornati.get(b.id).impronta } : {}), fileTolto: true } : b));
  return [...prima, ...(esito?.added || []).map((b) => ({ ...b, fileTolto: true }))];
}

// QUEL CHE SI FA DAL DISCO, con i file del disco in mano (segnalato dal
// lettore: «vedo che mancano ancora copertine» e «ci sono file CBR che non
// mi fa mettere in CBZ»). Un volume spostato sull'HDD non e' ne' qui ne' su
// Drive: «Ritrova copertine» e «Converti in CBZ» non avevano niente da
// leggere, e dicevano «non sono su questo dispositivo». Con il disco
// controllato i file si hanno: le copertine che mancano si leggono da li', e
// i CBR delle schede che stanno solo sul disco si convertono li'.
// E I PDF DEI FUMETTI (chiesto dal lettore con i volumi di Kingdom in PDF:
// «sì, aggiungi la conversione da PDF a CBZ»): `pdfDiFumetti` dice quali
// PDF sono volumi di un fumetto o di un manga (`library.js`); un romanzo in
// PDF resta com'e'.
export function lavoriDalDisco(r, { haCopertina = () => true, pdfDiFumetti = () => false } = {}) {
  const sul = [...(r?.aPosto || []), ...(r?.daSpostare || [])];
  return {
    copertine: sul.filter((v) => !haCopertina(v.libro.id)),
    cbr: sul.filter((v) => v.libro.fileTolto && (/\.cbr$/i.test(v.file.nome) || (/\.pdf$/i.test(v.file.nome) && pdfDiFumetti(v.libro)))),
  };
}

// IL CBR DIVENTA CBZ NELLA CARTELLA DELLA SUA SAGA, e il CBR se ne va
// (segnalato dal lettore: «perche' vedo questa cartella in piu'? i CBR
// convertiti mettili nelle cartelle apposite, non crearne una a parte: ogni
// saga ha il suo posto dove stare»). Per un giorno il CBR finiva in
// «book-companion/CBR convertiti»; adesso il CBZ si scrive nella casa della
// scheda (`a`, se il volume era fuori posto) e il CBR si toglie **solo
// dopo** che il CBZ scritto ha il peso giusto e si apre (`apre`). Un CBZ con
// lo stesso nome e lo stesso peso c'e' gia' (una conversione a meta'), uno
// diverso non si copre («nome (2).cbz»). Un «.cbr» che dentro e' gia' uno
// ZIP non si converte: si copia col nome giusto. Lo stesso per un PDF di
// fumetti (`converti` decide dai byte come).
export async function convertiSulDisco(voci, { radice, converti, eZip = async () => false, apre = async () => true, vivo = () => true, onProgress } = {}) {
  const esito = { convertiti: [], mancati: [], fermato: false };
  for (let i = 0; i < (voci || []).length; i++) {
    if (!vivo()) {
      esito.fermato = true;
      break;
    }
    const v = voci[i];
    onProgress?.({ i, totale: voci.length, titolo: v.libro.title, passo: null });
    try {
      const cbr = await v.file.handle.getFile();
      // `converti` torna il CBZ, o { cbz, intatte, disegnate } per un PDF
      const fatto = (await eZip(cbr)) ? cbr : await converti(cbr, (p) => onProgress?.({ i, totale: voci.length, titolo: v.libro.title, passo: p }), v);
      const cbz = fatto?.cbz || fatto;
      if (!vivo()) {
        esito.fermato = true;
        break;
      }
      const dir = v.a ? await cartellaDentro(radice, v.a) : v.file.dir;
      const base = v.file.nome.replace(/\.(cbr|pdf)$/i, ".cbz");
      let nome = base;
      let gia = null;
      for (let n = 2; ; n++) {
        const c = await dir.getFileHandle(nome).catch(() => null);
        if (!c) break;
        if ((await c.getFile()).size === cbz.size) {
          gia = c;
          break;
        }
        if (n > 99) throw new Error("troppi file con lo stesso nome");
        nome = altroNome(base, n);
      }
      const h = gia || (await dir.getFileHandle(nome, { create: true }));
      if (!gia) {
        await cbz.stream().pipeTo(await h.createWritable());
        if ((await h.getFile()).size !== cbz.size) {
          await dir.removeEntry(nome).catch(() => {});
          throw new Error("il CBZ scritto sul disco non ha il peso giusto");
        }
      }
      if (!(await apre(await h.getFile()).catch(() => false))) {
        if (!gia) await dir.removeEntry(nome).catch(() => {});
        throw new Error("il CBZ scritto sul disco non si apre");
      }
      const cbrTenuto = await v.file.dir.removeEntry(v.file.nome).then(
        () => false,
        () => true
      );
      esito.convertiti.push({ libro: v.libro, file: v.file, cbz, nome, cbrTenuto, intatte: fatto?.intatte, disegnate: fatto?.disegnate });
    } catch (e) {
      esito.mancati.push({ libro: v.libro, perche: e?.message || String(e) });
    }
  }
  return esito;
}

// LA CARTELLA «CBR CONVERTITI» DI QUEL GIORNO SI SVUOTA DALL'APP: si tolgono
// i CBR il cui CBZ sta gia' sul disco (stesso nome, «.cbz», in qualunque
// cartella della biblioteca); quel che non ha il suo CBZ resta e si dice, e
// la cartella se ne va solo vuota.
export async function cbrNeiConvertiti(radice, file = []) {
  const cartella = await radice.getDirectoryHandle(CBR_CONVERTITI).catch(() => null);
  if (!cartella) return null;
  const cbz = new Set((file || []).filter((f) => /\.cbz$/i.test(f.nome)).map((f) => chiave(f.nome)));
  const dentro = await elencaDisco(cartella);
  const conCbz = dentro.filter((f) => cbz.has(chiave(f.nome.replace(/\.cbr$/i, ".cbz"))));
  return { conCbz, senza: dentro.filter((f) => !conCbz.includes(f)), byte: conCbz.reduce((n, f) => n + f.byte, 0) };
}
export async function svuotaConvertiti(r, radice) {
  let tolti = 0;
  for (const f of r?.conCbz || []) {
    if (await f.dir.removeEntry(f.nome).then(() => true, () => false)) tolti += 1;
  }
  const cartella = await radice.getDirectoryHandle(CBR_CONVERTITI).catch(() => null);
  const resta = cartella ? await elencaDisco(cartella) : [];
  if (cartella && !resta.length) await radice.removeEntry(CBR_CONVERTITI, { recursive: true }).catch(() => {});
  return { tolti, restano: resta.length };
}

export function fraseConvertitiDisco(e) {
  const parti = [];
  const cosa = formatiDi(e.convertiti);
  if (e.convertiti.length) parti.push(`🔁 ${quanti(e.convertiti.length, `Un ${cosa} è diventato CBZ`, `${cosa} sono diventati CBZ`)} sul disco, nella cartella della sua saga`);
  const tenuti = e.convertiti.filter((c) => c.cbrTenuto);
  const quale = formatiDi(tenuti);
  if (tenuti.length) parti.push(`${quanti(tenuti.length, `un ${quale} è rimasto`, `${quale} sono rimasti`)} accanto al suo CBZ`);
  const intatte = e.convertiti.reduce((n, c) => n + (c.intatte || 0), 0);
  const disegnate = e.convertiti.reduce((n, c) => n + (c.disegnate || 0), 0);
  if (intatte || disegnate) parti.push(`${intatte} ${intatte === 1 ? "pagina com'era" : "pagine com'erano"}${disegnate ? `, ${disegnate} ridisegnate` : ""}`);
  if (e.mancati.length) parti.push(`${quanti(e.mancati.length, "uno non si è convertito", "non si sono convertiti")}: ${e.mancati.slice(0, 3).map((m) => `«${m.libro.title}» (${m.perche})`).join(", ")}`);
  if (e.fermato) parti.push("fermato: il resto è com'era");
  return parti.join(" · ") || "Niente da convertire";
}
