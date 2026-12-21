// LO SCAFFALE DEL KINDLE (chiesto dal lettore: «il prossimo volume già sul
// Kindle», e «le raccolte dell'app come collezioni di KOReader»). Il plugin
// dell'app per KOReader (`kindle/bookcompanion.koplugin`) legge dal NAS un
// file solo, scritto qui a ogni giro del NAS accanto al catalogo
// (`_Kindle/bookcompanion.json`), e da solo:
// - scarica sul Kindle i libri che stai leggendo e il seguito delle tue saghe
//   (`tenere`), quelli che non ci sono gia';
// - quando finisci un volume sul Kindle scarica subito quello dopo
//   (`seguito`), senza aspettare che l'app giri: l'app puo' stare spenta;
// - mette ogni libro che ha sul Kindle nella collezione della sua raccolta
//   (`raccolta`, il nome del ripiano della Libreria).
// Un libro si riconosce dall'impronta di KOReader (`documento`, la stessa del
// punto di lettura) e, finche' l'impronta non c'e', dal peso. Un fumetto con
// la sua copia per il Kindle si riconosce anche dal file originale (`altri`):
// chi l'ha preso dal catalogo prima che la copia ci fosse ha gia' quel volume,
// e il plugin ne scaricava la copia accanto.
//
// Si decide sullo STATO della biblioteca, come il catalogo: il tablet e il
// computer scrivono lo stesso file, e lo scrivono uguale.
import { disponi, SOLI } from "./ripiani.js";
import { nextInSaga, prossimiPassi } from "./saga.js";
import { libriPerKindle, impronta } from "./catalogoKindle.js";
import { CARTELLA_COPIE } from "./fumettiKindle.js";
import { KINDLE } from "./disco.js";
import { urlNas } from "./nas.js";

export const STATO_KINDLE = "bookcompanion.json";
export const VERSIONE_SCAFFALE = 1;
// quanti libri al piu' il plugin tiene scaricati da solo: i fumetti pesano
export const TENERE_MAX = 20;
// LE COPERTINE DELL'APP SUL KINDLE (chiesto dal lettore: la copertina di
// Elantris sul Kindle non era quella dell'app). KOReader mostra quella dentro
// il file; il plugin mette al suo posto quella dell'app come copertina
// personalizzata, senza toccare il file. Grandi quanto lo schermo del
// Paperwhite, mai ingrandite: quelle del catalogo sono miniature
export const COPERTINE_GRANDI = "copertine-grandi";
export const LATO_KINDLE = 1600;

const estensione = (nome) => (/\.([a-z0-9]+)$/i.exec(String(nome || ""))?.[1] || "").toLowerCase();
const senzaEstensione = (nome) => String(nome || "").replace(/\.[a-z0-9]+$/i, "");
const testo = (v) => String(v ?? "").trim();

// UN LIBRO CHE IL PLUGIN PUO' SCARICARE DA SOLO: ePub e PDF sempre; un
// fumetto solo nella sua copia per il Kindle (`fumettiKindle.js`): l'originale
// pesa dieci volte tanto e sul Paperwhite si vede peggio
export function daScaricareDaSolo(v) {
  const est = estensione(v?.pezzi?.at(-1));
  if (est === "epub" || est === "pdf") return true;
  if (est !== "cbz") return false;
  const p = v.pezzi;
  return p.length >= 3 && p.at(-3) === KINDLE && p.at(-2) === CARTELLA_COPIE;
}

// LA RACCOLTA DI OGNI LIBRO: il ripiano della Libreria (saga, se no autore),
// mai i «volumi a se'», che una raccolta non sono; e il suo posto nel
// ripiano, che e' l'ordine di lettura (la collezione si ordina cosi')
export function raccolteDei(libri) {
  const m = new Map();
  for (const r of disponi(libri, null, "auto")) {
    if (r.id === SOLI) continue;
    r.libri.forEach((b, i) => m.set(b.id, { nome: r.nome, posto: i + 1 }));
  }
  return m;
}

// IL FILE PER IL PLUGIN. `documenti`: id -> (peso -> impronta), dalla tabella
// delle impronte (`documentiPerLibro`); un'impronta di un altro peso e' di un
// altro file e non vale. `letto(id)`: l'ora dell'ultima lettura, per scegliere quali tenere.
// `originali`: i file del NAS prima delle copie per il Kindle (`conLeCopie`):
// di una copia si dice anche l'originale (`altri`), e il nome con cui
// scaricarla (`nome`: quello dell'originale, mai l'id e il peso della copia).
// `copertine`: id -> i pezzi della copertina grande lassu' (`COPERTINE_GRANDI`).
export function scaffaleDelKindle(libri, sulNas, { base, stato = () => "unread", progresso = () => 0, letto = () => 0, tocco = letto, fuori, documenti = new Map(), originali = {}, copertine = new Map(), max = TENERE_MAX } = {}) {
  const dentro = libriPerKindle(libri, sulNas, fuori);
  const perId = new Map(dentro.map((b) => [b.id, b]));
  const via = (pezzi) => new URL(urlNas(base, pezzi)).pathname;
  const raccolte = raccolteDei(dentro);
  const scaricabile = (b) => !!b && perId.has(b.id) && daScaricareDaSolo(sulNas[b.id]);

  const voci = dentro.map((b) => {
    const v = sulNas[b.id];
    const voce = {
      id: b.id,
      titolo: testo(b.title) || v.pezzi.at(-1),
      autore: testo(b.author) || undefined,
      saga: testo(b.saga) || undefined,
      serie: testo(b.series) || undefined,
      ordine: Number(b.sagaOrder) || undefined,
      preferito: b.fav === true || undefined,
      stato: stato(b.id),
      scaricabile: scaricabile(b),
      raccolta: raccolte.get(b.id)?.nome || null,
      posto: raccolte.get(b.id)?.posto || null,
      percorso: via(v.pezzi),
      file: v.pezzi.at(-1),
      peso: Number(v.byte) || 0,
      documento: documenti.get(b.id)?.get(String(v.byte)) || null,
    };
    const cop = copertine.get(b.id);
    if (cop) voce.copertina = via(cop);
    const o = originali[b.id];
    if (o?.pezzi?.length && o.pezzi.join("/") !== v.pezzi.join("/")) {
      voce.nome = `${senzaEstensione(o.pezzi.at(-1))}.${estensione(v.pezzi.at(-1))}`;
      voce.altri = [{ peso: Number(o.byte) || 0, documento: documenti.get(b.id)?.get(String(o.byte)) || null }];
    }
    return voce;
  });

  // da tenere: quelli in lettura, i piu' recenti prima, poi il seguito delle
  // saghe (un passo non e' mai un libro letto ne' in lettura). UN SEGUITO PER
  // SAGA, quello del filo letto per ultimo nell'app: dove ogni serie si
  // numera da se' l'Ingresso ha un filo per serie, e il Mondo Disco portava
  // sul Kindle un volume per ogni sua serie («soltanto il successivo rispetto
  // a quello che avevo gia' letto»)
  const leggendo = dentro.filter((b) => stato(b.id) === "reading").sort((a, b) => (letto(b.id) || 0) - (letto(a.id) || 0));
  const saghe = new Set();
  const passi = [];
  for (const p of prossimiPassi(libri, { statusOf: stato, progressoOf: progresso, tocco })) {
    const saga = testo(p.saga).toLowerCase();
    if (saghe.has(saga)) continue;
    saghe.add(saga);
    passi.push(p.libro);
  }
  const tenere = [];
  for (const b of [...leggendo, ...passi]) {
    if (tenere.length >= max) break;
    if (scaricabile(b)) tenere.push(b.id);
  }

  // il volume dopo quello che hai in mano (`nextInSaga` non guarda lo stato
  // del volume che gli si da'): di chi stai leggendo e di chi stai per
  // leggere, cosi' anche il secondo seguito arriva senza l'app. Un volume
  // dopo gia' letto non si scarica.
  const seguito = {};
  const daGuardare = [...new Set([...leggendo.map((b) => b.id), ...tenere])];
  for (const id of daGuardare) {
    const b = perId.get(id);
    if (!b) continue;
    const dopo = nextInSaga(b, libri, stato, progresso);
    if (dopo && dopo.id !== id && scaricabile(dopo) && stato(dopo.id) !== "read") seguito[id] = dopo.id;
  }

  return { versione: VERSIONE_SCAFFALE, libri: voci, tenere, seguito };
}

// IN CHE ORDINE MANDARE LE COPERTINE GRANDI. Se ne mandano al piu'
// `COPERTINE_PER_GIRO` per giro, e nell'ordine della biblioteca quella di un
// libro che il Kindle ha in mano poteva arrivare dopo otto giri (segnalato
// con Elantris: «la copertina di elantris e' quella vecchia»). Prima quelli
// che il plugin tiene e il loro seguito, poi i letti da poco (i piu' recenti
// prima), poi gli altri come stanno.
export function primaLeCopertine(dentro = [], scaffale = {}, letto = () => 0) {
  const primi = new Set([...(scaffale.tenere || []), ...Object.values(scaffale.seguito || {})]);
  const rango = (b) => (primi.has(b.id) ? 2 : (Number(letto(b.id)) || 0) > 0 ? 1 : 0);
  return dentro
    .map((b) => ({ b, r: rango(b), t: Number(letto(b.id)) || 0 }))
    .sort((x, y) => y.r - x.r || (x.r === 1 ? y.t - x.t : 0))
    .map((x) => x.b);
}

// il file come si scrive: lo stesso stato da' gli stessi byte
export const corpoScaffale = (s) => JSON.stringify(s);

// LA SCRITTURA: solo se cambiato da quel che questo dispositivo ha scritto
// l'ultima volta (`fatta`: l'impronta), come le pagine del catalogo
export async function scriviLoScaffale(casa, s, { carica, fatta = null } = {}) {
  const corpo = corpoScaffale(s);
  const nuova = impronta(corpo);
  if (nuova === fatta) return { scritto: false, fatta };
  await carica([...casa, KINDLE, STATO_KINDLE], new Blob([corpo], { type: "application/json" }));
  return { scritto: true, fatta: nuova };
}
