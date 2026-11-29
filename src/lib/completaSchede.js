// COMPLETA LE SCHEDE (chiesto dal lettore: «puoi identificare tu l'autore,
// il genere, la saga e distinguere tra serie e libri singoli, e mettere
// tutto nell'ordine corretto di lettura?»). Hardcover sa di ogni libro chi
// l'ha scritto, i generi e la serie col numero: qui si decide cosa
// chiedergli e cosa proporre, senza rete (la rete si inietta), così la
// regola si prova in Node.
//
// SI PROPONE, MAI SI RISCRIVE: quello che il lettore ha scritto resta, si
// riempie solo un campo vuoto, e anche quello solo se è ancora vuoto quando
// la proposta si applica (`applica`). Una saga tolta a mano resta tolta, e un
// libro che una guida dell'app riconosce prende la saga dalla guida
// («🔖 Riconosci saghe e cicli»), non da qui.
//
// UNA DOMANDA PER SAGA, NON PER VOLUME: i quaranta Berserk senza autore sono
// una domanda sola (il primo volume) e l'autore e il genere vanno a tutti.
// Un libro senza saga è una domanda sua: lì Hardcover dice anche se è parte
// di una serie, e a che numero, o se è un libro singolo.
import { SEP, famigliaDi } from "../data/generi.js";
import { autoreDi, ChiaveRifiutata } from "./hardcover.js";
import { inAltroAlfabeto } from "./alfabeto.js";
import { chiaveAutore, nucleoSerie, nomeInBiblioteca, riconosci } from "./sagaBooks.js";
import { senzaEtichette } from "./titoli.js";

export const MEMORIA = "bc_completa";
// chi cambia cosa manca a una scheda alza la versione: i gruppi gia' visti si riguardano
export const VERSIONE = 2;

const vuoto = (s) => !String(s ?? "").trim();
const sciolta = (b) => vuoto(b?.saga) && !b?.sagaTolta;
// IL SOTTOGENERE (chiesto dal lettore: «catalogati non solo come genere ma
// anche con sottogeneri»): un genere scritto senza sottogenere («Fantasy») si
// completa nella stessa famiglia («Fantasy · Grimdark»), mai cambiandola
const senzaSotto = (b) => !vuoto(b?.genre) && !String(b.genre).includes(SEP.trim());
const raffina = (scritto, proposto) =>
  !String(scritto || "").includes(SEP.trim()) && String(proposto || "").includes(SEP.trim()) && famigliaDi(scritto).toLowerCase() === famigliaDi(proposto).toLowerCase();
const manca = (b) => vuoto(b?.author) || vuoto(b?.genre) || senzaSotto(b) || sciolta(b);

const parole = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((w) => w && !VUOTE.has(w));
const VUOTE = new Set(["the", "a", "an", "il", "lo", "la", "i", "gli", "le", "l", "un", "una", "of", "di", "de", "del", "della", "and", "e", "vol", "volume", "tome", "tomo", "book", "libro", "v"]);

// IL TITOLO DA CERCARE: senza l'etichetta di chi ha impacchettato il file,
// coi trattini bassi dei nomi da disco come spazi, e «v01» come «1»
export function titoloDaCercare(titolo) {
  return senzaEtichette(String(titolo || "").replace(/_+/g, " "))
    .replace(/\bv(\d{1,3})\b/gi, (_, n) => String(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

// I GRUPPI: uno per saga (nel suo nucleo: «The Black Company» e «Black
// Company» sono una), uno per libro sciolto. Si cerca col primo volume.
// I gruppi già visti non tornano (`visti`): un «non trovato» si ricorda.
export function daCompletare(libri = [], visti = {}) {
  const gruppi = new Map();
  for (const b of libri) {
    if (!b?.id || vuoto(b.title) || !manca(b)) continue;
    const saga = String(b.saga || "").trim();
    const k = saga ? `saga:${nucleoSerie(saga) || saga.toLowerCase()}` : `libro:${b.id}`;
    // un libro gia' cercato non si ricerca perche' ha cambiato gruppo (la
    // saga che il giro stesso gli ha dato)
    if (visti[k] || visti[`libro:${b.id}`]) continue;
    if (!gruppi.has(k)) gruppi.set(k, { chiave: k, saga, libri: [] });
    gruppi.get(k).libri.push(b);
  }
  for (const g of gruppi.values()) {
    g.libri.sort((a, b) => (a.sagaOrder ?? Infinity) - (b.sagaOrder ?? Infinity) || String(a.title).localeCompare(String(b.title), "it", { numeric: true }));
    const primo = g.libri[0];
    // per una saga si cerca il suo primo volume con l'autore che qualcuno ha scritto
    const autore = g.libri.map((b) => String(b.author || "").trim()).find(Boolean) || "";
    // prima il solo titolo (con l'autore dentro, il libro giusto usciva
    // dai primi risultati: «A Game of Thrones»), poi col nome
    g.domande = [titoloDaCercare(primo.title), autore ? `${titoloDaCercare(primo.title)} ${autore}` : ""].filter(Boolean);
    g.titolo = primo.title;
    g.autore = autore;
  }
  return [...gruppi.values()];
}

const principale = (t) => String(t || "").split(/\s*[:(–—]\s*|\s+-\s+/)[0];
const CONTENITORI = /\b(omnibus|box(ed)? set|complete|collection|collected|deluxe|prestige|anthology|antologia|cofanetto|coffret)\b/i;
// LO STESSO TITOLO, non uno che lo contiene: «Dune» non è «God Emperor of
// Dune», «A Game of Thrones» non è «A Game Of Thrones #5» (presi così al
// primo giro, misurato sul vero Hardcover)
const stesseParole = (a, b) => a.length > 0 && a.length === b.length && a.every((w) => b.includes(w));
const autoriDelDoc = (d) => [...(d?.contributions || []).map((c) => c?.author?.name), ...(d?.author_names || [])].filter(Boolean);
// lo stesso autore: le parole del nome scritto stanno tutte in uno dei suoi
const stessoAutore = (scritto, d) => {
  const w = chiaveAutore(scritto).split(" ").filter((x) => x.length > 1);
  return w.length > 0 && autoriDelDoc(d).some((n) => {
    const a = new Set(chiaveAutore(n).split(" "));
    return w.every((p) => a.has(p));
  });
};
const nomeSerie = (d) => d?.featured_series?.series?.name || "";
// la serie di Hardcover è la saga scritta: le parole del nucleo dell'una
// stanno tutte nell'altra («Astérix» è «Asterix», «クレイモア / Claymore» è
// «Claymore»). Un'altra edizione («Berserk Deluxe Edition, Vol. 1») cade
// già sul titolo, che la dice sempre.
const stessaSerie = (saga, d) => {
  const a = parole(nucleoSerie(saga));
  const b = parole(nucleoSerie(nomeSerie(d)));
  if (!a.length || !b.length) return false;
  const B = new Set(b);
  return a.every((w) => B.has(w));
};

// IL LIBRO GIUSTO FRA I RISULTATI. Per una saga: un libro della serie con
// quel nome. Per un libro solo: lo stesso titolo (le parole del titolo
// principale, prima dei due punti) e, se scritto, lo stesso autore. Mai una
// raccolta o un cofanetto, che non dicono il volume. Fra i buoni il più letto.
export function sceltaDelLibro(hits = [], { titolo = "", autore = "", saga = "" } = {}) {
  const docs = hits.map((h) => h?.document || h).filter((d) => d?.title);
  const nostro = parole(principale(titoloDaCercare(titolo)));
  const buoni = docs.filter((d) => {
    if (CONTENITORI.test(d.title) && !CONTENITORI.test(titolo)) return false;
    if (!vuoto(autore) && !stessoAutore(autore, d)) return false;
    if (saga) return stessaSerie(saga, d);
    return stesseParole(nostro, parole(principale(d.title))) || stesseParole(parole(titoloDaCercare(titolo)), parole(d.title));
  });
  return buoni.sort((a, b) => (b.users_count || 0) - (a.users_count || 0))[0] || null;
}

// I GENERI DI HARDCOVER NELLE FAMIGLIE DELL'APP. La famiglia è la prima che
// i generi del libro dicono, nel loro ordine (Hardcover mette prima il
// principale); quelli che non dicono la storia («Adventure», «Young Adult»,
// «Comics», «Manga») contano solo se non c'è altro. Il sottogenere è il
// primo della stessa famiglia, ovunque nella lista. Il manga è un tipo e non
// un genere: Berserk è Fantasy.
const FAMIGLIA = [
  [/\b(fantasy|fantastic|sword (and|&) sorcery|grimdark|romantasy|fairy tales?|mythology|mythic)\b/i, "Fantasy"],
  [/\b(science fiction|sci-?fi|space opera|cyberpunk|dystopi|post-?apocalyptic|time travel|alternate history|first contact)\b/i, "Fantascienza"],
  [/\b(horror|gothic|cosmic horror|lovecraft|vampires?|ghost stories)\b/i, "Horror"],
  [/\b(mystery|mysteries|crime|detective|noir|police procedural|cozy|whodunit|hard.?boiled)\b/i, "Giallo"],
  [/\b(thriller|suspense|espionage|spy)\b/i, "Thriller"],
  [/\b(historical fiction|historical)\b/i, "Storico"],
  [/\b(biography|autobiography|memoir)\b/i, "Biografia"],
  [/\b(poetry|poems|drama|plays)\b/i, "Poesia"],
  [/\b(non-?fiction|history|science|philosophy|politics|economics|essays)\b/i, "Saggistica"],
  [/\b(literary fiction|classics?|contemporary|coming of age|magical realism|romance)\b/i, "Romanzo"],
  [/\b(children|middle grade|picture books?)\b/i, "Ragazzi"],
];
const DEBOLI = [
  [/\b(adventure|action)\b/i, "Avventura"],
  [/\b(superheroes?|super heroes)\b/i, "Fumetti"],
];
const SOTTO = {
  Fantasy: [[/grimdark/i, "Grimdark"], [/epic|high fantasy/i, "Epico"], [/urban fantasy/i, "Urban fantasy"], [/sword (and|&) sorcery/i, "Sword & sorcery"], [/fairy tale|fables?/i, "Fiabesco"], [/romantasy/i, "Romantasy"], [/mytholog/i, "Mitologico"], [/portal/i, "Portale"], [/satire|satirical/i, "Satirico"], [/parody/i, "Parodia"], [/humou?r|comic fantasy/i, "Comico"]],
  Fantascienza: [[/space opera/i, "Space opera"], [/cyberpunk/i, "Cyberpunk"], [/dystopi/i, "Distopia"], [/alternate history/i, "Ucronia"], [/post-?apocalyptic/i, "Post-apocalittico"], [/hard science fiction|hard sci-?fi/i, "Hard SF"], [/time travel/i, "Viaggi nel tempo"], [/first contact/i, "Primo contatto"]],
  Horror: [[/gothic/i, "Gotico"], [/supernatural/i, "Soprannaturale"], [/\bweird\b/i, "Weird"], [/cosmic|lovecraft/i, "Cosmico"], [/psychological/i, "Psicologico"], [/splatter|gore/i, "Splatter"], [/vampire/i, "Vampiri"]],
  Giallo: [[/police procedural/i, "Poliziesco"], [/\bnoir\b/i, "Noir"], [/hard.?boiled/i, "Hard boiled"], [/cozy/i, "Cozy mystery"], [/legal/i, "Legal thriller"], [/historical/i, "Storico"]],
  Thriller: [[/psychological/i, "Psicologico"], [/espionage|\bspy\b/i, "Spionaggio"], [/techno/i, "Techno-thriller"], [/conspiracy/i, "Cospirazione"], [/legal/i, "Legale"]],
  Avventura: [[/pirates?|\bsea\b|nautical/i, "Mare"], [/explor/i, "Esplorazione"], [/western/i, "Western"], [/survival/i, "Sopravvivenza"]],
  Romanzo: [[/contemporary/i, "Contemporaneo"], [/coming of age/i, "Formazione"], [/classics?/i, "Classico"], [/short stories/i, "Racconti"], [/magical realism/i, "Realismo magico"], [/romance/i, "Rosa"]],
  Fumetti: [[/superhero/i, "Supereroi"]],
};
export function genereDa(generi = []) {
  const lista = (generi || []).map((g) => String(g || "").trim()).filter(Boolean);
  let famiglia = "";
  for (const tavola of [FAMIGLIA, DEBOLI]) {
    for (const g of lista) {
      const f = tavola.find(([re]) => re.test(g));
      if (f) {
        famiglia = f[1];
        break;
      }
    }
    if (famiglia) break;
  }
  if (!famiglia) return "";
  for (const g of lista) {
    const s = (SOTTO[famiglia] || []).find(([re]) => re.test(g));
    if (s) return famiglia + SEP + s[1];
  }
  return famiglia;
}

// la serie scritta come il lettore la legge: la parte latina di «クレイモア /
// Claymore», e la grafia di una raccolta che c'è già sullo scaffale
function sagaLeggibile(nome, libri) {
  const pezzi = String(nome || "").split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean);
  const latino = pezzi.find((p) => !inAltroAlfabeto(p));
  if (!latino) return "";
  const k = nucleoSerie(latino);
  const giaSua = libri.map((b) => String(b?.saga || "").trim()).find((s) => s && nucleoSerie(s) === k);
  return giaSua || nomeInBiblioteca(latino, libri);
}

// LA PROPOSTA di un gruppo, dato il libro trovato (o null: «non trovato»).
// Ogni libro prende solo quel che gli manca.
export function propostaDa(gruppo, doc, libri = []) {
  if (!doc) return { chiave: gruppo.chiave, trovato: false, righe: [] };
  const autore = autoreDi(doc.contributions) || String((doc.author_names || [])[0] || "").trim();
  const genere = genereDa(doc.genres);
  const fs = doc.featured_series;
  const pos = Number(fs?.position);
  // UNA SERIE CON UN ROMANZO SOLO NON È UNA SERIE («The Last Unicorn» e le
  // sue novelle): il libro è un singolo
  const vera = !!fs?.series && Number(fs.series.primary_books_count) >= 2;
  const serie = !gruppo.saga && vera && !fs.collection && Number.isInteger(pos) && pos > 0 ? sagaLeggibile(fs.series?.name, libri) : "";
  const righe = [];
  for (const b of gruppo.libri) {
    const dopo = {};
    if (vuoto(b.author) && autore && !inAltroAlfabeto(autore)) dopo.author = autore;
    if (genere && (vuoto(b.genre) || raffina(b.genre, genere))) dopo.genre = genere;
    // la guida dell'app sa la saga meglio di Hardcover: lì non si propone
    if (sciolta(b) && serie && !riconosci({ title: b.title, author: b.author || autore })) {
      dopo.saga = serie;
      dopo.sagaOrder = pos;
    }
    if (Object.keys(dopo).length) righe.push({ id: b.id, titolo: b.title, dopo });
  }
  return {
    chiave: gruppo.chiave,
    trovato: true,
    singolo: !gruppo.saga && !vera,
    titolo: gruppo.titolo,
    saga: gruppo.saga,
    quanti: gruppo.libri.length,
    righe,
  };
}

// LA RIGA DEL PANNELLO: un gruppo con quel che cambia, detto una volta
const nomeCampo = { author: (v) => v, genre: (v) => v, saga: (v, d) => `${v}${d.sagaOrder ? ` n. ${d.sagaOrder}` : ""}` };
export function fraseCampi(dopo = {}) {
  return ["author", "genre", "saga"]
    .filter((k) => dopo[k])
    .map((k) => nomeCampo[k](dopo[k], dopo))
    .join(" · ");
}
export function rigaDelPannello(p) {
  const campi = {};
  for (const r of p.righe) for (const [k, v] of Object.entries(r.dopo)) if (k !== "sagaOrder") campi[k] = v;
  const unico = p.righe.length === 1 ? p.righe[0].dopo : campi;
  const chi = p.saga ? `${p.saga} · ${p.righe.length} ${p.righe.length === 1 ? "volume" : "volumi"}` : p.titolo;
  return {
    id: p.chiave,
    sopra: chi,
    a: fraseCampi(unico),
    nota: p.singolo ? "Libro singolo: non fa parte di una serie" : unico.saga ? "Fa parte di una serie" : "",
  };
}

// APPLICARE: i campi si scrivono solo dove sono ancora vuoti adesso (il
// lettore può averli scritti mentre il giro girava). Torna la biblioteca
// nuova e gli id cambiati, da timbrare.
export function applica(libri = [], proposte = [], scelte = new Set()) {
  const perId = new Map();
  for (const p of proposte) if (scelte.has(p.chiave)) for (const r of p.righe) perId.set(r.id, r.dopo);
  const cambiati = [];
  const nuovi = libri.map((b) => {
    const d = perId.get(b.id);
    if (!d) return b;
    const n = { ...b };
    if (d.author && vuoto(b.author)) n.author = d.author;
    if (d.genre && (vuoto(b.genre) || raffina(b.genre, d.genre))) n.genre = d.genre;
    if (d.saga && sciolta(b)) {
      n.saga = d.saga;
      if (b.sagaOrder == null && d.sagaOrder != null) n.sagaOrder = d.sagaOrder;
    }
    const cambiato = n.author !== b.author || n.genre !== b.genre || n.saga !== b.saga || n.sagaOrder !== b.sagaOrder;
    if (!cambiato) return b;
    cambiati.push(b.id);
    return n;
  });
  return { libri: nuovi, cambiati };
}

// LA MEMORIA DEL DISPOSITIVO: i gruppi già guardati (anche i «non trovati»,
// che non si richiedono a ogni giro) e le proposte che aspettano il lettore
export function leggiMemoria(st = globalThis.localStorage) {
  try {
    const m = JSON.parse(st?.getItem(MEMORIA) || "{}") || {};
    // i gruppi guardati prima dei sottogeneri si riguardano una volta
    return { visti: m.versione === VERSIONE ? m.visti || {} : {}, proposte: Array.isArray(m.proposte) ? m.proposte : [] };
  } catch {
    return { visti: {}, proposte: [] };
  }
}
export function scriviMemoria(m, st = globalThis.localStorage) {
  try {
    st?.setItem(MEMORIA, JSON.stringify({ versione: VERSIONE, visti: m.visti || {}, proposte: m.proposte || [] }));
  } catch {
    /* memoria piena: il giro riparte dai gruppi non segnati */
  }
}
// le proposte che toccano ancora qualcosa: un libro tolto, o scritto a mano
// nel frattempo, non ha più niente da ricevere
export function proposteVive(proposte = [], libri = []) {
  const perId = new Map(libri.map((b) => [b.id, b]));
  return proposte
    .map((p) => ({
      ...p,
      righe: p.righe.filter((r) => {
        const b = perId.get(r.id);
        if (!b) return false;
        return (r.dopo.author && vuoto(b.author)) || (r.dopo.genre && (vuoto(b.genre) || raffina(b.genre, r.dopo.genre))) || (r.dopo.saga && sciolta(b));
      }),
    }))
    .filter((p) => p.righe.length);
}

// IL GIRO: un gruppo alla volta, una domanda per gruppo, `aspetta` fra
// l'una e l'altra (Hardcover ne regge sessanta al minuto). Un guasto di rete
// è di quel gruppo: non si segna visto, e al prossimo giro si riprova.
export async function completaSchede(libri, { chiedi, memoria, salva, aspetta = () => Promise.resolve(), vivo = () => true, onProgress } = {}) {
  const m = memoria || { visti: {}, proposte: [] };
  const gruppi = daCompletare(libri, m.visti);
  const mancano = libri.filter((b) => b?.id && !vuoto(b.title) && manca(b)).length;
  let trovati = 0;
  let nonTrovati = 0;
  let guasti = 0;
  let singoli = 0;
  for (const [i, g] of gruppi.entries()) {
    if (!vivo()) return { fermato: true, totale: gruppi.length, fatti: i, trovati, nonTrovati, guasti, singoli, mancano };
    onProgress?.({ i, totale: gruppi.length, titolo: g.saga || g.titolo, proposte: m.proposte.length });
    try {
      let doc = null;
      for (const [k, q] of g.domande.entries()) {
        if (k > 0) await aspetta();
        const s = await chiedi(`query($q: String!) { search(query: $q, query_type: "Book", per_page: 10) { results } }`, { q });
        doc = sceltaDelLibro(s?.search?.results?.hits || [], { titolo: g.titolo, autore: g.autore, saga: g.saga });
        if (doc) break;
      }
      const p = propostaDa(g, doc, libri);
      if (p.trovato) trovati += 1;
      else nonTrovati += 1;
      if (p.singolo) singoli += 1;
      if (p.righe.length) m.proposte = [...m.proposte.filter((x) => x.chiave !== p.chiave), p];
      m.visti = { ...m.visti, [g.chiave]: Date.now(), ...Object.fromEntries(g.libri.map((b) => [`libro:${b.id}`, Date.now()])) };
      salva?.(m);
    } catch (e) {
      if (e instanceof ChiaveRifiutata) throw e;
      guasti += 1;
    }
    if (i < gruppi.length - 1) await aspetta();
  }
  return { fermato: false, totale: gruppi.length, fatti: gruppi.length, trovati, nonTrovati, guasti, singoli, mancano };
}

export function fraseGiro(esito = {}) {
  // niente da cercare non vuol dire tutto a posto: quel che resta senza
  // autore o genere è stato già cercato, e Hardcover non lo sa
  if (!esito.totale)
    return esito.mancano
      ? `Niente di nuovo da cercare: ${esito.mancano === 1 ? "la scheda ancora incompleta l'ho già cercata" : `le ${esito.mancano} schede ancora incomplete le ho già cercate`}, e Hardcover non sa di più`
      : "Le schede hanno già autore, genere e saga";
  const pezzi = [`${esito.trovati} ${esito.trovati === 1 ? "trovato" : "trovati"} su Hardcover`];
  if (esito.singoli) pezzi.push(`${esito.singoli} ${esito.singoli === 1 ? "è un libro singolo" : "sono libri singoli"}`);
  if (esito.nonTrovati) pezzi.push(`${esito.nonTrovati} non ${esito.nonTrovati === 1 ? "trovato" : "trovati"}`);
  if (esito.guasti) pezzi.push(`${esito.guasti} da riprovare (rete)`);
  return `${esito.fermato ? "Fermato" : "Fatto"}: ${pezzi.join(", ")}`;
}
