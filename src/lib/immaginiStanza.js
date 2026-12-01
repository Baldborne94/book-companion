// LE IMMAGINI DELLE STANZE A TEMA (Warhammer, i Manga), scelte dal lettore (le figure
// disegnate dal codice, l'aquila e i teschi, erano «ridicole»; quelle
// ufficiali non possono stare nell'app, che e' pubblica su GitHub e nelle
// immagini del NAS). Il lettore sceglie dal suo dispositivo l'emblema di
// ogni meta' e i poster di ogni meta': stanno nella memoria del dispositivo
// (`aux`), ridotte a `LATO_IMMAGINE_STANZA`; dove non ha scelto niente,
// niente figure finte.
//
// E VIAGGIANO SU TUTTI I DISPOSITIVI (il lettore: «le immagini che carico
// nelle stanze sono allineate poi su tutti i dispositivi?», e alla risposta
// «no, restano qui»: «falle viaggiare»). Come le copertine: i byte nel
// secchio di Supabase (`stanze/`), l'elenco nella colonna delle raccolte
// (`raccolte_fav`, voci `stanza|<chiave>` con l'ora, una tolta e' una
// lapide). Ogni immagine ha una chiave sua, nata dall'ora e da un caso, che
// due dispositivi non scrivono mai uguale: i byte di una chiave non cambiano
// piu', e non c'e' niente da decidere su quale copia tenere. Un emblema
// nuovo e' una chiave nuova, e quello di prima diventa una lapide.
import { getAux, putAux, removeAux, chiaviAuxPrefisso } from "./bookStore.js";
import { fondiPreferite } from "./raccoltePreferite.js";

// i posti di ogni stanza a tema: nella stanza di Warhammer un emblema e i
// poster per meta', nelle altre (Manga, Libri, Fumetti) un emblema e i
// poster per tutta la stanza (`lato` 0); la rotonda non ne ha
export const POSTI_IMMAGINE = [
  { id: "em40k", stanza: "warhammer", nome: "L'emblema del 40K", lato: -1, uno: true },
  { id: "emfan", stanza: "warhammer", nome: "L'emblema del Fantasy", lato: 1, uno: true },
  { id: "p40k", stanza: "warhammer", nome: "I poster del 40K", lato: -1, uno: false },
  { id: "pfan", stanza: "warhammer", nome: "I poster del Fantasy", lato: 1, uno: false },
  { id: "emmanga", stanza: "manga", nome: "L'emblema dei Manga", lato: 0, uno: true },
  { id: "pmanga", stanza: "manga", nome: "I poster dei Manga", lato: 0, uno: false },
  { id: "emlibri", stanza: "libri", nome: "L'emblema della sala dei Libri", lato: 0, uno: true },
  { id: "plibri", stanza: "libri", nome: "I quadri della sala dei Libri", lato: 0, uno: false },
  { id: "emfumetti", stanza: "fumetti", nome: "L'insegna della fumetteria", lato: 0, uno: true },
  { id: "pfumetti", stanza: "fumetti", nome: "I poster della fumetteria", lato: 0, uno: false },
];
export const postiDellaStanza = (stanza) => POSTI_IMMAGINE.filter((x) => x.stanza === stanza);
export const LATO_IMMAGINE_STANZA = 1024;
const PREFISSO = "stanza_img:";
export const chiaveImmagine = (posto, n) => `${PREFISSO}${posto}:${typeof n === "number" ? String(n).padStart(4, "0") : n}`;
const postoDi = (chiave) => String(chiave).slice(PREFISSO.length).split(":")[0];
const unoSolo = (posto) => !!POSTI_IMMAGINE.find((x) => x.id === posto)?.uno;
// il segno di una chiave nuova: l'ora (in base 36, lunga uguale, cosi' le
// chiavi stanno in ordine d'arrivo, dopo quelle numerate di prima) e un caso,
// che due dispositivi nello stesso millesimo non si incontrino
// e sullo stesso dispositivo l'ora non torna mai indietro ne' si ripete: due
// poster scelti nello stesso millesimo restano nell'ordine in cui li hai scelti
let ultimaOra = 0;
const oraNuova = (ora) => (ultimaOra = Math.max(Math.floor(ora), ultimaOra + 1));
export const segnoNuovo = (ora = Date.now(), caso = Math.random) => `${Math.floor(ora).toString(36).padStart(9, "0")}${Math.floor(caso() * 36 ** 4).toString(36).padStart(4, "0")}`;

const DEPOSITO = {
  leggi: getAux,
  scrivi: putAux,
  togli: removeAux,
  chiavi: chiaviAuxPrefisso,
};

// le chiavi di ogni posto, in ordine d'arrivo
export async function chiaviDellaStanza(deposito = DEPOSITO) {
  const tutte = ((await deposito.chiavi(PREFISSO).catch(() => [])) || []).map(String).sort();
  return Object.fromEntries(POSTI_IMMAGINE.map((x) => [x.id, tutte.filter((k) => postoDi(k) === x.id)]));
}

// le immagini da mettere nella stanza: per posto, in ordine, ognuna coi
// suoi byte e la sua chiave (per toglierla)
export async function immaginiDellaStanza(deposito = DEPOSITO) {
  const chiavi = await chiaviDellaStanza(deposito);
  const out = {};
  for (const x of POSTI_IMMAGINE) {
    const lette = await Promise.all(chiavi[x.id].map(async (chiave) => ({ chiave, blob: await deposito.leggi(chiave).catch(() => null) })));
    out[x.id] = lette.filter((l) => l.blob);
  }
  return out;
}

// ---- il viaggio -----------------------------------------------------------
export const PREFISSO_VIAGGIO = "stanza|";
const VOCI = "bc_stanza_viaggio";
// cambiate qui (la sincronizzazione parte) e arrivate da fuori (la sala si rilegge)
export const CAMBIATE = "bc:immagini-stanza-cambiate";
export const ARRIVATE = "bc:immagini-stanza-arrivate";
const idVoce = (chiave) => PREFISSO_VIAGGIO + chiave;
const chiaveDellaVoce = (v) => v.id.slice(PREFISSO_VIAGGIO.length);
const avvisa = (evento) => {
  try {
    globalThis.dispatchEvent?.(new Event(evento));
  } catch {
    /* fuori dal browser */
  }
};

export function leggiVociStanza(st = globalThis.localStorage) {
  try {
    const v = JSON.parse(st?.getItem(VOCI) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && x.id.startsWith(PREFISSO_VIAGGIO)) : [];
  } catch {
    return [];
  }
}

// voce per voce, vince la piu' nuova (a pari ora la lapide); e di un emblema
// resta vivo solo l'ultimo: gli altri diventano lapidi, con la stessa ora su
// ogni dispositivo, che fa lo stesso conto
export function fondiVociStanza(a = [], b = []) {
  const fuse = fondiPreferite(a, b).filter((v) => v.id.startsWith(PREFISSO_VIAGGIO));
  const ultimo = new Map();
  for (const v of fuse) {
    const posto = postoDi(chiaveDellaVoce(v));
    if (!v.deleted && unoSolo(posto) && (!ultimo.has(posto) || chiaveDellaVoce(v) > ultimo.get(posto))) ultimo.set(posto, chiaveDellaVoce(v));
  }
  return fuse.map((v) => {
    const posto = postoDi(chiaveDellaVoce(v));
    return !v.deleted && ultimo.has(posto) && ultimo.get(posto) !== chiaveDellaVoce(v) ? { id: v.id, updatedAt: (Number(v.updatedAt) || 0) + 1, deleted: true } : v;
  });
}

export function scriviVociStanza(voci, st = globalThis.localStorage) {
  const fuse = fondiVociStanza(leggiVociStanza(st), voci);
  try {
    st?.setItem(VOCI, JSON.stringify(fuse));
  } catch {
    /* storage indisponibile: si riprova al giro dopo */
  }
  return fuse;
}

// le immagini di prima, scelte quando restavano qui, non hanno una voce:
// la prendono con l'ora 1, cosi' partono ma non coprono mai una lapide
export async function adottaImmagini({ deposito = DEPOSITO, st = globalThis.localStorage } = {}) {
  const voci = leggiVociStanza(st);
  const conVoce = new Set(voci.map(chiaveDellaVoce));
  const qui = Object.values(await chiaviDellaStanza(deposito)).flat();
  const nuove = qui.filter((k) => !conVoce.has(k)).map((k) => ({ id: idVoce(k), updatedAt: 1 }));
  return nuove.length ? scriviVociStanza(nuove, st) : voci;
}

// dove sta nel secchio il file di una chiave, e il contrario
export const fileNelSecchio = (chiave) => `${String(chiave).slice(PREFISSO.length).replace(":", "--")}.img`;
export const chiaveDalFile = (nome) => (/^[a-z0-9]+--[a-z0-9]+\.img$/.test(nome) ? PREFISSO + nome.slice(0, -4).replace("--", ":") : null);

// IL PIANO, sullo stato: le voci fuse, le chiavi qui, le chiavi lassu'.
// Una viva che qui manca scende (se lassu' c'e'), una viva che lassu' manca
// sale (se qui c'e'); una lapide si toglie da dove c'e' ancora. Una viva che
// non sta da nessuna parte aspetta il dispositivo che l'ha scelta.
export function pianoImmagini({ voci = [], qui = [], lassu = [] } = {}) {
  const q = new Set(qui);
  const l = new Set(lassu);
  const piano = { scendere: [], salire: [], togliereQui: [], togliereLassu: [] };
  for (const v of voci) {
    const k = chiaveDellaVoce(v);
    if (v.deleted) {
      if (q.has(k)) piano.togliereQui.push(k);
      if (l.has(k)) piano.togliereLassu.push(k);
    } else {
      if (!q.has(k) && l.has(k)) piano.scendere.push(k);
      if (q.has(k) && !l.has(k)) piano.salire.push(k);
    }
  }
  return piano;
}

// IL GIRO, con la rete passata da fuori (`secchio`: elenca, scarica, carica,
// togli): un intoppo e' di quell'immagine, e si riprova al giro dopo
//
// UN POSTO CHE NON C'E' PIU' (le scatole del negozio, tolte dal lettore:
// «togli le scatole») lascia le sue immagini senza stanza: diventano lapidi,
// e se ne vanno da qui, dal secchio e dagli altri dispositivi
export const senzaPosto = (chiave) => !POSTI_IMMAGINE.some((x) => x.id === postoDi(chiave));
export async function giroImmagini({ voci: arrivate0, secchio, deposito = DEPOSITO, arrivate = () => avvisa(ARRIVATE), st = globalThis.localStorage, ora = Date.now() }) {
  const lassu = (await secchio.elenca()).map(chiaveDalFile).filter(Boolean);
  const qui = ((await deposito.chiavi(PREFISSO).catch(() => [])) || []).map(String);
  const vive = new Set(arrivate0.filter((v) => !v.deleted).map(chiaveDellaVoce));
  const orfane = [...new Set([...qui, ...vive])].filter(senzaPosto);
  const prima = new Map(arrivate0.map((v) => [chiaveDellaVoce(v), Number(v.updatedAt) || 0]));
  const voci = orfane.length ? fondiVociStanza(arrivate0, scriviVociStanza(orfane.map((k) => ({ id: idVoce(k), updatedAt: Math.max(ora, (prima.get(k) || 0) + 1), deleted: true })), st)) : arrivate0;
  const piano = pianoImmagini({ voci, qui, lassu });
  const fatto = { scese: 0, salite: 0, tolte: 0 };
  for (const k of piano.scendere) {
    try {
      const blob = await secchio.scarica(fileNelSecchio(k));
      if (!blob) continue;
      await deposito.scrivi(k, blob);
      fatto.scese += 1;
    } catch {
      /* al giro dopo */
    }
  }
  for (const k of piano.salire) {
    try {
      const blob = await deposito.leggi(k);
      if (blob && (await secchio.carica(fileNelSecchio(k), blob))) fatto.salite += 1;
    } catch {
      /* al giro dopo */
    }
  }
  for (const k of piano.togliereQui) {
    try {
      await deposito.togli(k);
      fatto.tolte += 1;
    } catch {
      /* al giro dopo */
    }
  }
  if (piano.togliereLassu.length) await secchio.togli(piano.togliereLassu.map(fileNelSecchio)).catch(() => {});
  if (fatto.scese || fatto.tolte) arrivate();
  return fatto;
}

// ---- le scelte del lettore --------------------------------------------------
// aggiunge le immagini scelte: un emblema prende il posto di quello di
// prima, i poster si aggiungono dopo gli altri; ognuna ha la sua voce
export async function aggiungiImmagini(posto, immagini = [], deposito = DEPOSITO, { ora = Date.now(), caso = Math.random, st = globalThis.localStorage } = {}) {
  const quale = POSTI_IMMAGINE.find((x) => x.id === posto);
  const nuove = immagini.filter(Boolean);
  if (!quale || !nuove.length) return 0;
  const prima = (await chiaviDellaStanza(deposito))[posto];
  const daMettere = quale.uno ? nuove.slice(-1) : nuove;
  const voci = [];
  for (const immagine of daMettere) {
    const quando = oraNuova(ora);
    const chiave = chiaveImmagine(posto, segnoNuovo(quando, caso));
    await deposito.scrivi(chiave, immagine);
    voci.push({ id: idVoce(chiave), updatedAt: ora });
  }
  // un emblema ha un'immagine sola: quella di prima se ne va (e altrove la
  // toglie la lapide che `fondiVociStanza` le scrive)
  if (quale.uno) for (const k of prima) await deposito.togli(k);
  scriviVociStanza(voci, st);
  avvisa(CAMBIATE);
  return daMettere.length;
}

// toglie un'immagine qui, e la lapide la toglie anche dagli altri
export async function togliImmagine(chiave, deposito = DEPOSITO, { ora = Date.now(), st = globalThis.localStorage } = {}) {
  await deposito.togli(chiave);
  scriviVociStanza([{ id: idVoce(chiave), updatedAt: ora, deleted: true }], st);
  avvisa(CAMBIATE);
}
