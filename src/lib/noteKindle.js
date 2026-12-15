// LE EVIDENZIAZIONI E LE PAROLE DEL KINDLE (chiesto dal lettore: «sincronizzare
// anche le evidenziazioni e le parole del dizionario»). Le manda al NAS il
// plugin dell'app per KOReader (`kindle/bookcompanion.koplugin`), con l'utente
// del punto di lettura: per ogni documento tutte le sue evidenziazioni
// (`kosync_note`), e tutte le parole del Vocabolario di KOReader
// (`kosync_parole`). Una strada sola, dal Kindle all'app.
//
// Si decide sullo STATO: quel che il Kindle ha adesso contro quel che l'app ha
// preso dal Kindle (`kindle.doc` sull'evidenziazione). Un'evidenziazione nuova
// entra, una cambiata sul Kindle si aggiorna, una tolta dal Kindle se ne va;
// una tolta nell'app resta tolta (la lapide), e una nota scritta nell'app su
// un'evidenziazione del Kindle resta finche' il Kindle non la cambia lui.
//
// Negli ePub il Kindle dice due xpointer, e l'app ha bisogno di un CFI: la
// traduzione vuole il capitolo, quindi si fa quando il libro si apre
// (`daTradurre`, `cfiDiUnPasso` in `kosync.js`); intanto l'evidenziazione c'e'
// gia', col suo testo, nel giardino e nell'elenco del libro. Nei PDF il plugin
// manda le pagine coi riquadri in frazioni, come li tiene l'app.
import { md5Testo, quandoDalKindle } from "./kosync.js";
import { annota, chiaveParola, fraseAttorno } from "./quaderno.js";

export const PREFISSO = "ko:";
export const TESTO_MAX = 1000;

// i colori di KOReader nei quattro dell'app (`HL_COLORS`)
const COLORI = {
  yellow: "#d9a94e",
  orange: "#d9a94e",
  gray: "#d9a94e",
  red: "#c26565",
  pink: "#c26565",
  green: "#5fae7e",
  olive: "#5fae7e",
  cyan: "#9b7fd4",
  blue: "#9b7fd4",
  purple: "#9b7fd4",
};
export const coloreDalKindle = (c) => COLORI[String(c || "").toLowerCase()] || COLORI.yellow;

// «2026-12-06 18:21:05», l'ora del Kindle
export function oraDelKindle(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(String(s || ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0;
}

// L'id si calcola, cosi' due dispositivi che prendono la stessa
// evidenziazione la scrivono uguale: il documento, l'ora in cui e' nata sul
// Kindle e dove comincia (spostarne i capi sul Kindle non la fa nascere)
export const idDellaNota = (documento, n, pagina = null) =>
  `${PREFISSO}${md5Testo(`${documento}|${n?.datetime || ""}|${n?.xp0 || ""}`).slice(0, 20)}${pagina ? `:${pagina}` : ""}`;

// Le evidenziazioni dell'app per le note del Kindle di un documento. Un PDF
// ne ha una per pagina toccata (l'app tiene una pagina per evidenziazione)
export function evidenziazioniDelKindle(note, documento, { pdf = false } = {}) {
  const fuori = [];
  for (const n of Array.isArray(note) ? note : []) {
    if (!n || typeof n !== "object") continue;
    const comune = {
      text: String(n.text || "").trim().slice(0, TESTO_MAX),
      color: coloreDalKindle(n.color),
      createdAt: oraDelKindle(n.datetime) || 0,
      ...(n.note ? { note: String(n.note).trim() } : {}),
    };
    const kindle = { doc: documento, ora: String(n.updated || n.datetime || "") };
    if (pdf) {
      for (const p of Array.isArray(n.pages) ? n.pages : []) {
        const pagina = Number(p?.page);
        const rects = (Array.isArray(p?.rects) ? p.rects : []).filter((r) => r && [r.x, r.y, r.w, r.h].every(Number.isFinite));
        if (!Number.isInteger(pagina) || pagina < 1 || !rects.length) continue;
        fuori.push({ id: idDellaNota(documento, n, (n.pages.length > 1 && pagina) || null), cfi: String(pagina), ...comune, rects, kindle });
      }
    } else if (typeof n.xp0 === "string" && typeof n.xp1 === "string" && n.xp0 && n.xp1) {
      fuori.push({ id: idDellaNota(documento, n), cfi: null, ...comune, kindle: { ...kindle, xp0: n.xp0, xp1: n.xp1 } });
    }
  }
  return fuori;
}

// un'evidenziazione del Kindle che aspetta il suo CFI
export const daTradurre = (h) => !!h && !h.deleted && !h.cfi && !!h.kindle?.xp0 && !!h.kindle?.xp1;

const stessiCapi = (a, b) => a?.kindle?.xp0 === b?.kindle?.xp0 && a?.kindle?.xp1 === b?.kindle?.xp1;

// LO STATO DEL KINDLE SU UN LIBRO. `intere`: le evidenziazioni del libro con
// le lapidi (`evidenziazioniIntere`). Torna le vive nuove e cosa e' cambiato
export function fondiDalKindle(intere, note, documento, opzioni = {}) {
  const tutte = Array.isArray(intere) ? intere : [];
  const lapidi = new Set(tutte.filter((h) => h?.deleted).map((h) => h.id));
  const vive = tutte.filter((h) => h && !h.deleted);
  const arrivate = evidenziazioniDelKindle(note, documento, opzioni);
  const ids = new Set(arrivate.map((h) => h.id));
  let tolte = 0, nuove = 0, cambiate = 0;
  const restano = vive.filter((h) => {
    const via = h.kindle?.doc === documento && !ids.has(h.id);
    if (via) tolte += 1;
    return !via;
  });
  const per = new Map(restano.map((h) => [h.id, h]));
  const aggiunte = [];
  for (const k of arrivate) {
    if (lapidi.has(k.id)) continue;
    const c = per.get(k.id);
    if (!c) {
      aggiunte.push(k);
      nuove += 1;
    } else if (c.kindle?.ora !== k.kindle.ora || !stessiCapi(c, k)) {
      // Un dispositivo tornato online può ripresentare una revisione precedente.
      const arrivo = oraDelKindle(k.kindle.ora);
      if (arrivo && arrivo < oraDelKindle(c.kindle?.ora)) continue;
      // cambiata sul Kindle: vince lui. Il CFI gia' tradotto resta se i capi
      // sono gli stessi
      per.set(k.id, { ...k, cfi: k.cfi ?? (stessiCapi(c, k) ? c.cfi : null) });
      cambiate += 1;
    }
  }
  return { lista: [...restano.map((h) => per.get(h.id)), ...aggiunte], nuove, cambiate, tolte };
}

// --- le parole ---

// il titolo del Kindle e quello della scheda: senza maiuscole, accenti e
// punteggiatura
const pianoTitolo = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// Di che libro e' una parola: il documento che il plugin ha visto con quel
// titolo, se l'app sa di che libro e'; se no la scheda con lo stesso titolo,
// una sola. Senza libro la parola entra lo stesso, col titolo del Kindle
export function libroDelTitolo(titolo, { titoli = {}, libroDelDocumento = () => null, libri = [] } = {}) {
  if (!titolo) return null;
  const daDoc = titoli[titolo] && libroDelDocumento(titoli[titolo]);
  if (daDoc) return daDoc;
  const p = pianoTitolo(titolo);
  const uguali = p ? libri.filter((b) => b && pianoTitolo(b.title) === p) : [];
  return uguali.length === 1 ? uguali[0] : null;
}

// LE PAROLE DEL KINDLE NEL QUADERNO, come una ricerca fatta qui: la parola,
// la frase attorno (prima e dopo, come le tiene KOReader) e il libro. La voce
// ricorda l'ora dell'ultima ricerca del Kindle presa (`kindle`, in secondi):
// le righe arrivano tutte insieme e si prendono dalla piu' vecchia, quindi
// una ricerca non piu' nuova di quella e' gia' contata. Una parola tolta dal
// quaderno dopo la ricerca resta tolta.
// `voci`: le risposte del dizionario gia' in mano, per chiave
export function paroleDalKindle(quaderno, righe, { libroDi = () => null, voci = new Map(), adesso = Date.now() } = {}) {
  let q = Array.isArray(quaderno) ? quaderno : [];
  let nuove = 0;
  const ordinate = (Array.isArray(righe) ? righe : [])
    .filter((r) => r && typeof r.word === "string" && r.word.trim() && Number.isFinite(Number(r.time)))
    .sort((a, b) => Number(a.time) - Number(b.time));
  for (const r of ordinate) {
    const parola = r.word.trim();
    const id = chiaveParola(parola);
    if (!id) continue;
    const ora = Number(r.time) * 1000;
    const c = q.find((v) => v && v.id === id);
    if (c && !c.deleted && Number(r.time) <= (Number(c.kindle) || 0)) continue;
    if (c?.deleted && (Number(c.updatedAt) || 0) >= ora) continue;
    const forma = String(r.highlight || parola).trim();
    const contesto = [r.prev, forma, r.next].filter(Boolean).join(" ");
    const libro = libroDi(r.title) || (r.title ? { id: null, title: String(r.title) } : null);
    const voce = voci.get(id) || { id, parola };
    q = annota(q, voce, { libro, frase: fraseAttorno(contesto, forma), forma, ora });
    q = q.map((v) => (v && v.id === id ? { ...v, kindle: Number(r.time), updatedAt: adesso } : v));
    nuove += 1;
  }
  return { quaderno: q, nuove };
}

// Le parole del Kindle ancora senza resa ne' definizione, da chiedere al
// dizionario: le piu' recenti prima, mai una gia' chiesta (`cercata`)
export function paroleDaCompletare(quaderno, n = 8) {
  return (Array.isArray(quaderno) ? quaderno : [])
    .filter((v) => v && !v.deleted && Number(v.kindle) > 0 && !v.resa && !v.definizione && !v.cercata)
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, n);
}

// la risposta del dizionario sulla voce (`voce` da `daAnnotare`, o null se
// non ha risposto): si chiede una volta sola
export function completaParola(quaderno, id, voce, adesso = Date.now()) {
  return (Array.isArray(quaderno) ? quaderno : []).map((v) =>
    v && v.id === id && !v.deleted
      ? {
          ...v,
          resa: v.resa || voce?.resa || "",
          definizione: v.definizione || voce?.definizione || "",
          pos: v.pos || voce?.pos || "",
          cercata: true,
          updatedAt: adesso,
        }
      : v
  );
}

// --- il giro, dentro quello del Kindle nella sincronizzazione ---

// le ore delle righe gia' prese: una riga che non e' cambiata non si rilegge
// (prenderla di nuovo non cambierebbe niente, costerebbe solo i byte)
export const CHIAVE_VISTE = "bc_kindle_note_viste";
export const CHIAVE_PAROLE = "bc_kindle_parole_ora";

function leggiJson(st, k, base) {
  try {
    const v = JSON.parse(st.getItem(k) || "null");
    return v && typeof v === "object" ? v : base;
  } catch {
    return base;
  }
}

// La rete e la memoria sono iniettate: `leggiOre()` da' { documento, ora }
// di ogni riga delle note, `leggiNote(documenti)` le righe intere,
// `oraParole()` l'ora delle parole (o null), `leggiParole()` { parole, titoli },
// `documentiPer({ documenti })` di che libro e' ogni documento. Un documento
// che l'app non sa ancora di chi sia resta da prendere al giro dopo.
export async function giroNoteKindle({
  leggiOre,
  leggiNote,
  oraParole,
  leggiParole,
  documentiPer,
  libri = new Map(),
  intere,
  cambia,
  leggiQuaderno,
  scriviQuaderno,
  st = globalThis.localStorage,
  adesso = Date.now(),
}) {
  const esito = { nuove: 0, cambiate: 0, tolte: 0, libri: 0, parole: 0 };
  const viste = leggiJson(st, CHIAVE_VISTE, {});
  const daLeggere = (await leggiOre()).filter((r) => r?.documento && viste[r.documento] !== r.ora).map((r) => r.documento);
  if (daLeggere.length) {
    const di = new Map((await documentiPer({ documenti: daLeggere, libri: [] })).map((d) => [d.documento, d.libro]));
    const noti = daLeggere.filter((d) => di.has(d));
    for (const r of noti.length ? await leggiNote(noti) : []) {
      const id = di.get(r.documento);
      const libro = libri.get(id);
      if (!libro) continue;
      const tipo = String(libro.fileType || "").toLowerCase();
      if (tipo === "epub" || tipo === "pdf") {
        const f = fondiDalKindle(intere(id), r.note, r.documento, { pdf: tipo === "pdf" });
        if (f.nuove || f.cambiate || f.tolte) {
          cambia(id, f.lista);
          esito.libri += 1;
        }
        esito.nuove += f.nuove;
        esito.cambiate += f.cambiate;
        esito.tolte += f.tolte;
      }
      viste[r.documento] = r.ora;
    }
    st.setItem(CHIAVE_VISTE, JSON.stringify(viste));
  }

  const ora = await oraParole();
  if (ora != null && String(ora) !== st.getItem(CHIAVE_PAROLE)) {
    const { parole = [], titoli = {} } = (await leggiParole()) || {};
    const documenti = [...new Set(Object.values(titoli || {}).filter(Boolean))];
    const di = new Map(documenti.length ? (await documentiPer({ documenti, libri: [] })).map((d) => [d.documento, d.libro]) : []);
    const tutti = [...libri.values()];
    const libroDi = (titolo) => libroDelTitolo(titolo, { titoli: titoli || {}, libroDelDocumento: (d) => libri.get(di.get(d)) || null, libri: tutti });
    const { quaderno, nuove } = paroleDalKindle(leggiQuaderno(), parole, { libroDi, adesso });
    if (nuove) scriviQuaderno(quaderno);
    esito.parole = nuove;
    st.setItem(CHIAVE_PAROLE, String(ora));
  }
  if (esito.nuove || esito.cambiate || esito.parole) st.setItem(CHIAVE_ULTIMO, JSON.stringify({ ...esito, ora: Math.floor(adesso / 1000) }));
  return esito;
}

// L'ULTIMA VOLTA CHE QUALCOSA E' ARRIVATO, per le Impostazioni: si vede che
// il plugin vive. Gli zeri non si dicono
export const CHIAVE_ULTIMO = "bc_kindle_note_ultimo";
export const ultimoDelleNote = (st = globalThis.localStorage) => leggiJson(st, CHIAVE_ULTIMO, null);
export function fraseNoteKindle(u, adesso = Date.now()) {
  if (!u?.ora) return "";
  const pezzi = [];
  const ev = (u.nuove || 0) + (u.cambiate || 0);
  if (ev) pezzi.push(`${ev === 1 ? "un'evidenziazione" : `${ev} evidenziazioni`}${u.libri > 1 ? ` in ${u.libri} libri` : ""}`);
  if (u.parole) pezzi.push(u.parole === 1 ? "una parola nel Quaderno" : `${u.parole} parole nel Quaderno`);
  return pezzi.length ? `Ultimo arrivo dal Kindle, ${quandoDalKindle(u.ora, adesso)}: ${pezzi.join(", ")}.` : "";
}

// Le parole del Kindle senza definizione, chieste al dizionario dell'app
// poche alla volta: `cerca(parola)` da' la voce (`daAnnotare`) o null
export async function completaParoleDelKindle({ cerca, leggiQuaderno, scriviQuaderno, n = 8, vivo = () => true }) {
  let fatte = 0;
  for (const v of paroleDaCompletare(leggiQuaderno(), n)) {
    if (!vivo()) break;
    // un dizionario che non ha risposto (rete giu') non e' un «non la
    // conosco»: la parola resta da chiedere al giro dopo
    let voce;
    try {
      voce = await cerca(v.parola);
    } catch {
      continue;
    }
    scriviQuaderno(completaParola(leggiQuaderno(), v.id, voce));
    fatte += 1;
  }
  return fatte;
}
