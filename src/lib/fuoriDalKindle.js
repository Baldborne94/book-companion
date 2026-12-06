// LE RACCOLTE CHE NON VANNO SUL KINDLE (chiesto dal lettore davanti al
// catalogo di KOReader: le graphic novel a colori sul Paperwhite si vedono
// in grigio, e certe serie le legge solo sul tablet). Una raccolta segnata
// «Non sul Kindle» esce dal catalogo intero (anche da «Stai leggendo» e
// dagli ultimi arrivati) e i suoi fumetti non si copiano per il Kindle.
//
// Come il cuore e il voto delle raccolte: la chiave e' quella del ripiano
// (`saga:…`, `autore:…`), una voce per raccolta con la sua ora e la lapide,
// in viaggio nella colonna `raccolte_fav` (`inViaggio`, chiave `kindle|`).
// Deve viaggiare: il tablet e il computer scrivono lo stesso catalogo, e
// uno che non sapesse la scelta dell'altro rimetterebbe la raccolta.
import { fondiPreferite, puoEssereFavorita, chiaviDelLibro } from "./raccoltePreferite.js";

const KEY = "bc_fuori_kindle";

export const puoStareFuori = puoEssereFavorita;
export const fondiFuori = fondiPreferite;

export function leggiFuori(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string") : [];
  } catch {
    return [];
  }
}

export function scriviFuori(lista, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(lista || []));
  } catch {
    /* storage pieno: la scelta dura quanto la sessione */
  }
}

// `tutti`: un autore tolto dalla Libreria raggruppata «Autore», dove la sua
// raccolta tiene anche le saghe (vedi `libriFuori`)
export function segnaFuori(lista, id, fuori, { nome = "", tutti = false, ora = Date.now() } = {}) {
  if (!puoStareFuori(id)) return lista || [];
  const prima = (lista || []).find((v) => v.id === id);
  const voce = { id, nome: nome || prima?.nome || "", updatedAt: ora, ...(fuori ? (tutti ? { tutti: true } : {}) : { deleted: true }) };
  return fondiFuori((lista || []).filter((v) => v.id !== id), [voce]);
}

// le raccolte fuori: chiave -> voce
export const raccolteFuori = (lista) => new Map((lista || []).filter((v) => !v.deleted).map((v) => [v.id, v]));

// UNA RACCOLTA APERTA E' FUORI? Quella di un autore, guardata a «Autore»,
// tiene anche le sue saghe: e' fuori tutta solo se e' stata tolta da li'.
export function eFuori(fuori, id, perAutore = false) {
  const v = fuori?.get(id);
  return !!v && (!perAutore || !id.startsWith("autore:") || !!v.tutti);
}

// I LIBRI CHE RESTANO FUORI: quelli che stanno in una raccolta segnata. La
// raccolta di un libro e' quella dello scaffale (`chiaveDi` in `ripiani.js`):
// la saga se ce l'ha, se no l'autore. Un romanzo con la saga non esce perche'
// e' fuori il suo autore, salvo che l'autore sia stato tolto guardando la
// Libreria per autore (`tutti`), dove la sua raccolta tiene anche le saghe.
export function libriFuori(libri = [], fuori = new Map()) {
  const out = new Set();
  if (!fuori?.size) return out;
  for (const b of libri) {
    const [prima, autore] = chiaviDelLibro(b);
    const tolta = fuori.get(prima) || (autore && fuori.get(autore)?.tutti);
    if (prima && tolta) out.add(b.id);
  }
  return out;
}
