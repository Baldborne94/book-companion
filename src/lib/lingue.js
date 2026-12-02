// I LIBRI IN ALTRE LINGUE (chiesto dal lettore: «mi fai un check su tutti i
// romanzi che ho e mi dici se ci sono libri diversi dall'italiano o
// inglese?», poi «aggiungi il controllo delle lingue in manutenzione»). La
// scheda la lingua non la sa: la sa il file. Si legge quella che il file
// dichiara e un pezzo del testo, e vince il testo: la lingua dichiarata mente
// spesso (come nei PDF, `linguaDelTesto`: il programma che ha fatto il file
// scrive la sua), e un romanzo polacco dichiarato «en» resta polacco.
import { linguaDelTesto } from "./vocePdf.js";

export const DI_CASA = new Set(["it", "en"]);
export const NOMI_LINGUE = {
  it: "italiano",
  en: "inglese",
  fr: "francese",
  es: "spagnolo",
  de: "tedesco",
  pt: "portoghese",
  nl: "olandese",
  pl: "polacco",
  ru: "russo",
  ja: "giapponese",
  zh: "cinese",
  ko: "coreano",
  sv: "svedese",
  cs: "ceco",
  hu: "ungherese",
  ca: "catalano",
  altra: "un'altra lingua",
};
const TRE = { ita: "it", eng: "en", fre: "fr", fra: "fr", spa: "es", ger: "de", deu: "de", por: "pt", dut: "nl", nld: "nl", pol: "pl", rus: "ru", jpn: "ja", chi: "zh", zho: "zh", kor: "ko", swe: "sv", cze: "cs", ces: "cs", hun: "hu", cat: "ca" };
const PER_NOME = { italian: "it", italiano: "it", english: "en", inglese: "en", french: "fr", spanish: "es", german: "de", portuguese: "pt", dutch: "nl", polish: "pl", russian: "ru", japanese: "ja", chinese: "zh", korean: "ko", swedish: "sv", czech: "cs", hungarian: "hu", catalan: "ca" };

// «en-US», «eng», «English», «por» → «en», «pt»; quel che non si
// riconosce → «». Un codice di tre lettere che ha la sua forma di due
// prende quella (la regola di Unicode, `Intl`): «por» e' «pt», «cmn» «zh»
export function codiceLingua(s) {
  const t = String(s || "").trim().toLowerCase();
  if (!t) return "";
  if (PER_NOME[t]) return PER_NOME[t];
  const testa = t.split(/[-_]/)[0];
  if (testa.length === 2 && /^[a-z]{2}$/.test(testa)) return testa;
  if (TRE[testa]) return TRE[testa];
  if (!/^[a-z]{3}$/.test(testa) || testa === "und") return "";
  try {
    return Intl.getCanonicalLocales(testa)[0].toLowerCase();
  } catch {
    return "";
  }
}

// il nome in italiano di ogni lingua: la tavola per le solite, poi quel che
// sa il browser («rumeno», «galiziano», «norvegese bokmål»)
let nomiDelBrowser = null;
export function nomeLingua(c) {
  if (NOMI_LINGUE[c]) return NOMI_LINGUE[c];
  try {
    nomiDelBrowser ??= new Intl.DisplayNames(["it"], { type: "language" });
    const n = nomiDelBrowser.of(c);
    if (n && n.toLowerCase() !== String(c).toLowerCase()) return n;
  } catch {
    /* un codice che il browser non conosce: si dice com'e' */
  }
  return c;
}

// TUTTE LE LINGUE: chi le nomina sta in `linguaPerFranc.js` (franc pesa
// cento kilobyte, e la Libreria che legge solo `nomeLingua` non lo carica);
// il controllo lo passa a `verdettoLingua` come `nomina`

// la prima <dc:language> dell'OPF
export function linguaDellOpf(opf) {
  const m = /<(?:[\w-]+:)?language\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?language\s*>/i.exec(String(opf || ""));
  return m ? codiceLingua(m[1]) : "";
}

// il testo di un capitolo, senza tag, stili e script
export function testoDaHtml(html) {
  return String(html || "")
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ITALIANO, INGLESE O UN'ALTRA LINGUA, dal testo, anche quando
// `linguaDelTesto` non sa dire quale (le sue liste sono per la voce dei PDF,
// e non conosce il polacco, il russo, il giapponese). Si contano le parole
// che sono SOLO dell'italiano o solo dell'inglese (non «la», «una», «con»,
// «era», che sono anche spagnole): un romanzo vero ne ha tante (misurato su
// prosa vera, non su frasi fatte), uno in un'altra lingua quasi nessuna. Un
// testo in un altro alfabeto non ha parole latine da contare.
const SOLO = {
  it: new Set(["il", "di", "che", "non", "della", "del", "nel", "gli", "sono", "anche", "più", "questo", "questa", "quella", "perché", "alla", "dalla", "come", "per", "ancora", "allora", "aveva", "erano"]),
  en: new Set(["the", "and", "of", "that", "was", "with", "his", "her", "had", "he", "she", "you", "they", "were", "but", "not", "would", "could", "into", "from", "what", "which", "their"]),
};
export const PAROLE_MIN = 150;
export const QUOTA_DI_CASA = 0.05;
export function casaDelTesto(testo) {
  const t = String(testo || "");
  const lettere = t.match(/\p{L}/gu) || [];
  if (lettere.length >= 600 && (t.match(/\p{Script=Latin}/gu) || []).length < lettere.length * 0.2) return "altra";
  const latine = t.toLowerCase().match(/\p{Script=Latin}+/gu) || [];
  if (latine.length < PAROLE_MIN) return "";
  const quota = (l) => latine.filter((w) => SOLO[l].has(w)).length / latine.length;
  const [it, en] = [quota("it"), quota("en")];
  if (Math.max(it, en) < QUOTA_DI_CASA) return "altra";
  return it >= en ? "it" : "en";
}

// IL VERDETTO di un libro: il testo, se sa dire la lingua (e se non e' di
// casa, col nome che gli da' franc); poi il testo che non e' di casa (col
// nome di franc, o quello dichiarato se non e' di casa anche lui) o che lo
// e'; poi quel che il file dichiara; se no non si sa
export function verdettoLingua({ dichiarata = "", testo = "" } = {}, nomina = () => "") {
  const dalTesto = linguaDelTesto(testo);
  // l'italiano e l'inglese li dicono le parole di casa; ogni altra lingua
  // la dice franc, che le conosce tutte (le liste brevi scambiano il
  // galiziano per spagnolo)
  const perFranc = dalTesto && DI_CASA.has(dalTesto) ? "" : nomina(testo);
  const fuori = perFranc && !DI_CASA.has(perFranc) ? perFranc : "";
  if (dalTesto) return { lingua: DI_CASA.has(dalTesto) ? dalTesto : fuori || dalTesto, da: "testo", dichiarata };
  const casa = casaDelTesto(testo);
  if (casa === "altra" || (!casa && fuori)) return { lingua: fuori || (dichiarata && !DI_CASA.has(dichiarata) ? dichiarata : "altra"), da: "testo", dichiarata };
  if (casa) return { lingua: casa, da: "testo", dichiarata };
  if (dichiarata) return { lingua: dichiarata, da: "file", dichiarata };
  return { lingua: "", da: null, dichiarata };
}

// quanto testo basta, e da dove si prende: dal primo terzo della spina in
// poi, dove sta il romanzo (in testa ci sono copertina, frontespizio,
// dediche e colophon, spesso in un'altra lingua del libro)
export const CAMPIONE = 4000;
export function capitoliDaLeggere(spina = []) {
  const da = Math.floor(spina.length / 3);
  return [...spina.slice(da), ...spina.slice(0, da)];
}

// il campione di un ePub: la lingua dichiarata e un pezzo di testo.
// `apri` e' `apriEpubAFette` (iniettato: in Node si prova con un finto)
export async function campioneEpub(blob, { apri, voglio = CAMPIONE } = {}) {
  const e = await apri(blob);
  if (!e) return null;
  let testo = "";
  for (const p of capitoliDaLeggere(e.info.spina)) {
    if (testo.length >= voglio) break;
    try {
      testo += ` ${testoDaHtml(await e.libro.archive.getText(`/${p}`))}`;
    } catch {
      /* un capitolo che non si legge: il prossimo */
    }
  }
  return { dichiarata: linguaDellOpf(e.opf), testo: testo.trim(), titolo: e.info.title || "" };
}

// il campione di un PDF gia' aperto: la lingua dei suoi metadati e il testo
// di qualche pagina dal primo terzo in poi. `testoPagina(pdf, n)` e' quello
// della ricerca (`pageText`)
export async function campionePdf(pdf, { testoPagina, voglio = CAMPIONE } = {}) {
  let dichiarata = "";
  let titolo = "";
  try {
    const m = await pdf.getMetadata();
    dichiarata = codiceLingua(m?.info?.Language);
    titolo = String(m?.info?.Title || "").trim();
  } catch {
    /* senza metadati: si guarda il testo */
  }
  const tot = pdf.numPages || 0;
  const ordine = capitoliDaLeggere(Array.from({ length: tot }, (_, i) => i + 1));
  let testo = "";
  for (const n of ordine.slice(0, 12)) {
    if (testo.length >= voglio) break;
    try {
      testo += ` ${await testoPagina(pdf, n)}`;
    } catch {
      /* una pagina che non si legge: la prossima */
    }
  }
  return { dichiarata, testo: testo.replace(/\s+/g, " ").trim(), titolo };
}

// IL GIRO: un file alla volta, un intoppo e' di quel file. `voci`:
// [{ nome, dove, tipo: "epub" | "pdf", leggi: () => Promise<Blob> }];
// `campione[tipo](blob)` dice { dichiarata, testo, titolo }.
export async function controllaLingue(voci = [], { campione, onPasso, vivo = () => true, nomina } = {}) {
  const esiti = [];
  let i = 0;
  for (const v of voci) {
    if (!vivo()) break;
    onPasso?.(++i, voci.length, v);
    let esito;
    try {
      const c = await campione[v.tipo]?.(await v.leggi());
      esito = c ? { ...v, titolo: c.titolo, ...verdettoLingua(c, nomina) } : { ...v, lingua: "", da: null, guaio: "non si apre" };
    } catch (e) {
      esito = { ...v, lingua: "", da: null, guaio: e?.message || "non si legge" };
    }
    delete esito.leggi;
    esiti.push(esito);
  }
  return rapportoLingue(esiti);
}

// il rapporto: le altre lingue per lingua (le piu' piene prima), i libri di
// cui non si sa, e il conto di quelli di casa
export function rapportoLingue(esiti = []) {
  const altre = new Map();
  const incerti = [];
  let diCasa = 0;
  for (const e of esiti) {
    if (!e.lingua) incerti.push(e);
    else if (DI_CASA.has(e.lingua)) diCasa += 1;
    else altre.set(e.lingua, [...(altre.get(e.lingua) || []), e]);
  }
  return {
    guardati: esiti.length,
    diCasa,
    // quella che non si sa dire («altra») sempre in fondo
    altre: [...altre.entries()].sort((a, b) => (a[0] === "altra") - (b[0] === "altra") || b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).map(([lingua, libri]) => ({ lingua, nome: nomeLingua(lingua), libri })),
    incerti,
  };
}

export function fraseLingue(r) {
  if (!r.guardati) return "Non ho trovato ePub né PDF da guardare.";
  const fuori = r.altre.reduce((s, x) => s + x.libri.length, 0);
  const testa = `Guardati ${r.guardati === 1 ? "un libro" : `${r.guardati} libri`}: `;
  const corpo = fuori ? `${fuori === 1 ? "uno è" : `${fuori} sono`} in altre lingue (${r.altre.map((x) => `${x.nome} ${x.libri.length}`).join(", ")})` : "tutti in italiano o inglese";
  const dubbi = r.incerti.length ? `; di ${r.incerti.length === 1 ? "uno" : r.incerti.length} non ho capito la lingua` : "";
  return `${testa}${corpo}${dubbi}.`;
}
