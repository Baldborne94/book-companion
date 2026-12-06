// LE USCITE DELLA BLACK LIBRARY, DA HARDCOVER, AD APP APERTA
// (`components/Uscite40k.jsx` sull'Ingresso, `test/uscite-40k.test.mjs`).
// Chiesto dal lettore: «vorrei novità di tutto il mondo 40k… lo vedo quando
// apro l'applicazione».
//
// La fonte era Lexicanum (le pagine nuove del wiki con «(Novel)» nel
// titolo), ma nel dicembre 2026 Lexicanum e' passato dietro il controllo
// anti-bot di Cloudflare anche per il browser: ogni domanda tornava 403
// senza CORS, e a ogni apertura la console del lettore si riempiva di
// errori (42: tre indirizzi dell'API, due tentativi l'uno). Il controllo
// anti-bot non si aggira. Hardcover invece risponde a ogni origine e ha le
// EDIZIONI con l'editore e la data d'uscita: le edizioni della Black
// Library uscite da poco, o annunciate, sono le uscite del 40K (e del
// Fantasy, che la stanza di Warhammer tiene accanto). Serve la chiave di
// Hardcover del lettore (`bc_hardcover_key`): senza, nessuna domanda.
//
// Ogni giro chiede la finestra degli ultimi `FINESTRA` giorni (e quel che e'
// annunciato dopo oggi): Hardcover aggiunge le edizioni anche con giorni di
// ritardo, quindi «dal giro di prima» perderebbe quelle arrivate tardi. Un
// libro e' nuovo se il suo id non e' fra quelli gia' visti (`visti`).
export const CHIAVE = "bc_uscite_bl";
export const OGNI = 6 * 60 * 60 * 1000;
export const FINESTRA = 30 * 24 * 60 * 60 * 1000;
export const TENUTE = 40;
export const VISTI_MAX = 400;
export const EDITORE = "Black Library";
const QUANTE = 100;

export const DOMANDA = `query ($dal: date!) {
  editions(where: {publisher: {name: {_eq: "${EDITORE}"}}, release_date: {_gte: $dal}}, order_by: {release_date: desc}, limit: ${QUANTE}) {
    release_date
    book { id title slug contributions { contribution author { name } } book_series(limit: 1) { position series { name } } }
  }
}`;

export const indirizzoLibro = (slug) => `https://hardcover.app/books/${encodeURIComponent(String(slug || ""))}`;

// «Cold Covenant: Warhammer 40,000», «Bjorn: The Fell-handed: Warhammer
// 40,000 Characters Series»: il nome della collana in coda non e' il titolo
export const titoloPulito = (t) =>
  String(t || "")
    .replace(/\s+/g, " ")
    .replace(/\s*[:(-]\s*(warhammer|age of sigmar|the horus heresy)\b[^:]*\)?$/i, "")
    .trim();

const nome = (s) => String(s || "").replace(/\s+/g, " ").trim();
// gli autori, senza chi legge l'audiolibro; da tre in su e' un'antologia
export function autoriDi(contributi = []) {
  const tutti = [...new Set((contributi || []).filter((c) => !c?.contribution || /^author$/i.test(c.contribution)).map((c) => nome(c?.author?.name)).filter(Boolean))];
  return tutti.length > 2 ? "Autori vari" : tutti.join(", ");
}

// le edizioni → un libro per id, con la data piu' vecchia fra le sue
// edizioni nella finestra (l'audiolibro esce a volte dopo l'ebook)
export function libriDalleEdizioni(edizioni = []) {
  const libri = new Map();
  for (const e of edizioni || []) {
    const b = e?.book;
    if (!b?.id || !b?.title) continue;
    const quando = String(e.release_date || "");
    const c = libri.get(b.id);
    if (c) {
      if (quando && (!c.quando || quando < c.quando)) c.quando = quando;
      continue;
    }
    const s = b.book_series?.[0];
    libri.set(b.id, { id: b.id, titolo: titoloPulito(b.title) || nome(b.title), autore: autoriDi(b.contributions), quando, serie: nome(s?.series?.name), slug: b.slug || "" });
  }
  return [...libri.values()];
}

// ---- lo stato (del dispositivo) ---------------------------------------------

const vuoto = () => ({ quando: 0, fallito: 0, voci: [], visti: [] });
export function leggiUscite(st = globalThis.localStorage) {
  try {
    const v = JSON.parse(st?.getItem(CHIAVE) || "null");
    return v && Array.isArray(v.voci) ? { ...vuoto(), ...v } : vuoto();
  } catch {
    return vuoto();
  }
}
export function scriviUscite(stato, st = globalThis.localStorage) {
  try {
    st?.setItem(CHIAVE, JSON.stringify(stato));
  } catch {
    /* senza memoria si richiede la prossima volta */
  }
  return stato;
}

// un giro riuscito o fallito conta uguale: un Hardcover che non risponde si
// riprova fra sei ore, non a ogni apertura
export const daControllare = (stato, ora = Date.now()) => ora - Math.max(stato?.quando || 0, stato?.fallito || 0) >= OGNI;
export const segnaFallito = (stato, ora = Date.now()) => ({ ...stato, fallito: ora });
export const nuove = (stato) => (stato?.voci || []).filter((v) => !v.vista);
export const segnaViste = (stato) => ({ ...stato, voci: (stato?.voci || []).map((v) => ({ ...v, vista: true })) });

// Un giro: la finestra, un libro per id, i nuovi davanti (dal piu' recente).
// `chiedi(query, variabili)` e' la domanda a Hardcover; un intoppo sale a chi
// chiede, e lo stato resta quello di prima.
export async function controllaUscite({ chiedi, stato = vuoto(), ora = Date.now() }) {
  const dal = new Date(ora - FINESTRA).toISOString().slice(0, 10);
  const dati = await chiedi(DOMANDA, { dal });
  const visti = new Set([...(stato.visti || []), ...(stato.voci || []).map((v) => v.id)]);
  const nuoveVoci = libriDalleEdizioni(dati?.editions)
    .filter((l) => !visti.has(l.id))
    .sort((a, b) => (b.quando || "").localeCompare(a.quando || ""))
    .map((l) => ({ ...l, vista: false }));
  const voci = [...nuoveVoci, ...(stato.voci || [])].slice(0, TENUTE);
  return { quando: ora, fallito: 0, voci, visti: [...new Set([...nuoveVoci.map((v) => v.id), ...visti])].slice(0, VISTI_MAX) };
}

// la riga sopra l'elenco
export function fraseUscite(stato) {
  const n = nuove(stato).length;
  if (n) return n === 1 ? "1 libro nuovo della Black Library" : `${n} libri nuovi della Black Library`;
  if (stato?.quando) return "Niente di nuovo dall'ultima volta";
  return "";
}

// «uscito il 5 dicembre», «esce il 12 dicembre»
export function quandoEsce(data, oggi = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ""))) return "";
  const giorno = new Date(`${data}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "UTC" });
  return data > oggi ? `esce il ${giorno}` : `uscito il ${giorno}`;
}
