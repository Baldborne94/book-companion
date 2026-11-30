// LE IMMAGINI DELLE STANZE A TEMA (Warhammer, i Manga), scelte dal lettore (le figure
// disegnate dal codice, l'aquila e i teschi, erano «ridicole»; quelle
// ufficiali non possono stare nell'app, che e' pubblica su GitHub e nelle
// immagini del NAS). Il lettore sceglie dal suo dispositivo l'emblema di
// ogni meta' e i poster di ogni meta': restano nella memoria di questo
// dispositivo (`aux`, mai in viaggio), ridotte a `LATO_IMMAGINE_STANZA`; dove
// non ha scelto niente, niente figure finte.
import { getAux, putAux, removeAux, chiaviAuxPrefisso } from "./bookStore.js";

// i posti di ogni stanza a tema: nella stanza di Warhammer un emblema e i
// poster per meta', nelle altre (Manga, Libri, Fumetti) un emblema e i
// poster per tutta la stanza (`lato` 0); la rotonda non ne ha
export const POSTI_IMMAGINE = [
  { id: "em40k", stanza: "warhammer", nome: "L'emblema del 40K", lato: -1, uno: true },
  { id: "emfan", stanza: "warhammer", nome: "L'emblema del Fantasy", lato: 1, uno: true },
  { id: "p40k", stanza: "warhammer", nome: "I poster del 40K", lato: -1, uno: false },
  { id: "pfan", stanza: "warhammer", nome: "I poster del Fantasy", lato: 1, uno: false },
  // il fronte delle scatole in cima agli scaffali del negozio (il lettore:
  // «scatole con i disegni delle fazioni»: i disegni li sceglie lui)
  { id: "s40k", stanza: "warhammer", nome: "Le scatole del 40K", lato: -1, uno: false },
  { id: "sfan", stanza: "warhammer", nome: "Le scatole del Fantasy", lato: 1, uno: false },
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
export const chiaveImmagine = (posto, n) => `${PREFISSO}${posto}:${String(n).padStart(4, "0")}`;
const postoDi = (chiave) => String(chiave).slice(PREFISSO.length).split(":")[0];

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

// aggiunge le immagini scelte: un emblema prende il posto di quello di
// prima, i poster si aggiungono dopo gli altri
export async function aggiungiImmagini(posto, immagini = [], deposito = DEPOSITO) {
  const quale = POSTI_IMMAGINE.find((x) => x.id === posto);
  const nuove = immagini.filter(Boolean);
  if (!quale || !nuove.length) return 0;
  // un emblema ha una chiave sola: quello nuovo la riscrive
  const prima = (await chiaviDellaStanza(deposito))[posto];
  const da = quale.uno ? 0 : prima.length ? Number(prima[prima.length - 1].split(":").pop()) + 1 : 0;
  const daMettere = quale.uno ? nuove.slice(-1) : nuove;
  for (let i = 0; i < daMettere.length; i++) await deposito.scrivi(chiaveImmagine(posto, da + i), daMettere[i]);
  return daMettere.length;
}

export const togliImmagine = (chiave, deposito = DEPOSITO) => deposito.togli(chiave);
