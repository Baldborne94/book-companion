// I CAPITOLI SCIOLTI RIUNITI NEI LORO VOLUMI (chiesto dal lettore con Kingdom:
// «finiscono i volumi e riesco a recuperare solo i capitoli», e poi «io lo
// farei a volume, basandoti sui capitoli che ogni volume ha»). I volumi
// tradotti si fermano molto prima di quelli giapponesi, e dopo l'ultimo ci
// sono solo i capitoli, un file per capitolo («[ME] Kingdom [760]
// @MangaEstate.pdf»): sul Kindle arriverebbe un capitolo alla volta, e il
// giorno che esce il volume i capitoli gli resterebbero accanto.
//
// Quali capitoli stanno in quale volume lo dice la lista dei capitoli di
// Wikipedia («List of Kingdom chapters»: ogni volume coi suoi capitoli
// numerati, e in fondo quelli non ancora in un volume), letta dal browser.
// Mai a memoria, mai a blocchi di dieci: il volume fatto qui deve essere lo
// stesso volume che un giorno uscira', cosi' prende il suo posto e basta.
//
// Qui niente rete e niente tela: si decide e si prova in Node. Il volume si
// scrive in `volumeDaCapitoli.js`, la rete si passa da fuori.
import { nucleoSerie } from "./sagaBooks.js";
import { senzaFirme as firme } from "./sagaDalTitolo.js";

// le firme di chi ha fatto il file (`senzaFirme`, la regola del titolo) e
// le etichette fra parentesi in coda: l'anno, «Digital», il gruppo
const ETICHETTE_IN_CODA = /(?:\s*\((?:[^()]*)\))+\s*$/;
const PACCHETTO = /\d\s*[-–]\s*\d{1,4}(?:\.\d{1,2})?\s*[\])]?$/;
const VOLUME = /(?:^|[\s_\-[(])(?:v|vol\.?|volume|tomo|t\.)\s?\d/i;
const CAPITOLO = /^(.+?)\s*(?:[-–—:]\s*)?[[(]?\s*(?:ch\.?|chapter|chap\.?|capitolo|cap\.?|c\.?|#)?\s*(\d{1,4}(?:\.\d{1,2})?)\s*[\])]?$/i;

function nomePulito(nome = "") {
  let s = String(nome).replace(/\.(pdf|cbz|cbr|zip)$/i, "").replace(/_+/g, " ").trim();
  for (let prima = null; prima !== s; ) {
    prima = s;
    s = firme(s).replace(ETICHETTE_IN_CODA, "").trim();
  }
  return s;
}

// «[ME] Kingdom [760] @MangaEstate.pdf» → { serie: "Kingdom", capitolo: 760 }
export function capitoloDalNome(nome = "") {
  const s = nomePulito(nome);
  // un volume non e' un capitolo, e nemmeno un pacchetto («c150-151»)
  if (!s || VOLUME.test(s) || PACCHETTO.test(s)) return null;
  const m = CAPITOLO.exec(s);
  if (!m) return null;
  const serie = m[1].replace(/[\s\-–—:]+$/, "").trim();
  if (!/\p{L}/u.test(serie)) return null;
  const capitolo = Number(m[2]);
  return Number.isFinite(capitolo) && capitolo > 0 ? { serie, capitolo } : null;
}

// LA LISTA DI WIKIPEDIA, com'e' scritta: un blocco «{{Graphic novel list»
// per volume (`VolumeNumber`, `OriginalRelDate`) e dentro le liste numerate
// dei capitoli, «{{#invoke:list|ordered|start=747» con un capitolo per riga.
// Dopo l'ultimo volume, le liste fuori dai blocchi sono i capitoli non
// ancora in un volume.
const LISTA = /\{\{#invoke:list\|ordered(?:\|start=(\d+))?\s*\n([\s\S]*?)\n\}\}/g;

function capitoliDelleListe(testo) {
  const fuori = [];
  for (const m of testo.matchAll(LISTA)) {
    const da = Number(m[1] || 1);
    const righe = m[2].split("\n").filter((r) => r.startsWith("|")).length;
    if (righe) fuori.push([da, da + righe - 1]);
  }
  return fuori;
}

const MESI = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MESI_IT = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
// «July 19, 2023» → «19 luglio 2023»; quel che non si riconosce resta com'e'
function inItaliano(data) {
  const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(data);
  const i = m ? MESI.indexOf(m[1].toLowerCase()) : -1;
  return i >= 0 ? `${Number(m[2])} ${MESI_IT[i]} ${m[3]}` : data;
}
const pulita = (s) => String(s || "").replace(/<ref[\s\S]*?(?:<\/ref>|\/>)/gi, "").replace(/\{\{[^{}]*\}\}/g, "").trim();

function volumiDaWikitext(testo = "") {
  const t = String(testo);
  const pezzi = t.split(/\{\{Graphic novel list\s*\n/);
  const volumi = [];
  let coda = pezzi[0];
  for (const p of pezzi.slice(1)) {
    // il blocco finisce dove comincia il prossimo o dove chiude la tavola
    const fine = p.search(/\{\{Graphic novel list\/footer\}\}/);
    const blocco = fine >= 0 ? p.slice(0, fine) : p;
    if (fine >= 0) coda = p.slice(fine);
    const v = /\|\s*VolumeNumber\s*=\s*(\d+)/.exec(blocco);
    if (!v) continue;
    const liste = capitoliDelleListe(blocco);
    if (!liste.length) continue;
    const data = /\|\s*OriginalRelDate\s*=\s*([^\n]*)/.exec(blocco);
    volumi.push({
      volume: Number(v[1]),
      da: Math.min(...liste.map((l) => l[0])),
      a: Math.max(...liste.map((l) => l[1])),
      data: data ? inItaliano(pulita(data[1])) : "",
    });
  }
  const dopo = capitoliDelleListe(coda);
  const senzaVolume = dopo.length ? { da: Math.min(...dopo.map((l) => l[0])), a: Math.max(...dopo.map((l) => l[1])) } : null;
  return { volumi, senzaVolume };
}

// le pagine di Wikipedia che una lista divide in pezzi («{{:List of One
// Piece chapters (1–186)}}»)
const pezziDellaLista = (testo = "") => [...String(testo).matchAll(/\{\{:(List of [^}|]+?chapters[^}|]*)\}\}/gi)].map((m) => m[1].trim());

const API = "https://en.wikipedia.org/w/api.php";
const PEZZI_MAX = 12;

// La lista dei capitoli della serie, da Wikipedia inglese (`origin=*`: il
// browser la legge senza un nostro server). Prima «List of <serie>
// chapters», poi la ricerca. `fetch` si passa da fuori.
// UNA RISPOSTA «TROPPE DOMANDE» O UN GUASTO DI LA' SI ASPETTANO (trovato
// alla prova: Wikipedia rispondeva 429): quanto dice `Retry-After`, al piu'
// `ATTESA_MAX`, per `RIPROVE` volte. `aspetta` si passa da fuori.
const RIPROVE = 3;
const ATTESA_MAX = 30000;
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function tavolaDaWikipedia(serie, { fetch: rete = globalThis.fetch, aspetta = dorme } = {}) {
  const prendi = async (u) => {
    for (let i = 0; ; i++) {
      const r = await rete(u);
      if (r.ok || i >= RIPROVE || !(r.status === 429 || r.status >= 500)) return r;
      const dopo = Number(r.headers?.get?.("retry-after")) * 1000;
      await aspetta(Math.min(ATTESA_MAX, dopo > 0 ? dopo : 2000 * (i + 1)));
    }
  };
  const leggiPagina = async (titolo) => {
    const u = `${API}?action=parse&page=${encodeURIComponent(titolo)}&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*`;
    const r = await prendi(u);
    if (!r.ok) throw new Error(`Wikipedia risponde ${r.status}`);
    const j = await r.json();
    return j?.parse ? { titolo: j.parse.title, testo: j.parse.wikitext || "" } : null;
  };
  let pagina = await leggiPagina(`List of ${serie} chapters`);
  if (!pagina) {
    const u = `${API}?action=query&list=search&srsearch=${encodeURIComponent(`${serie} chapters list manga`)}&srnamespace=0&srlimit=10&format=json&origin=*`;
    const r = await prendi(u);
    if (!r.ok) throw new Error(`Wikipedia risponde ${r.status}`);
    const k = nucleoSerie(serie);
    const titolo = ((await r.json())?.query?.search || [])
      .map((x) => x.title)
      .find((x) => /^List of .+ chapters/i.test(x) && nucleoSerie(x.replace(/^List of\s+|\s+chapters.*$/gi, "")) === k);
    if (titolo) pagina = await leggiPagina(titolo);
  }
  if (!pagina) return null;
  let testo = pagina.testo;
  for (const pezzo of pezziDellaLista(testo).slice(0, PEZZI_MAX)) {
    const p = await leggiPagina(pezzo);
    if (p) testo += `\n${p.testo}`;
  }
  const tavola = volumiDaWikitext(testo);
  return tavola.volumi.length ? { pagina: pagina.titolo, ...tavola } : null;
}

// IL PIANO: per ogni volume della lista che ha almeno un capitolo fra quelli
// scelti, i capitoli presenti e quelli che mancano. Un volume che hai gia'
// (`hai`: col file, da qualche parte) non si rifa': i suoi capitoli sono
// doppioni. Si fa solo un volume COMPLETO, a meno che il lettore non lo
// chieda: un volume a meta' non e' il volume che uscira'. I capitoli dopo
// l'ultimo volume restano sciolti, e si dicono.
export function pianoDeiVolumi(capitoli = [], tavola = { volumi: [] }, { hai = new Set() } = {}) {
  const perNumero = new Map();
  for (const c of capitoli) perNumero.set(c.capitolo, c);
  const usati = new Set();
  const volumi = [];
  for (const v of tavola.volumi || []) {
    const dentro = [...perNumero.values()].filter((c) => Math.floor(c.capitolo) >= v.da && Math.floor(c.capitolo) <= v.a);
    if (!dentro.length) continue;
    dentro.sort((x, y) => x.capitolo - y.capitolo);
    for (const c of dentro) usati.add(c.capitolo);
    const mancano = [];
    for (let n = v.da; n <= v.a; n++) if (!perNumero.has(n)) mancano.push(n);
    volumi.push({ ...v, capitoli: dentro, mancano, completo: !mancano.length, giaTuo: hai.has(v.volume) });
  }
  const ultimo = Math.max(0, ...(tavola.volumi || []).map((v) => v.a));
  const resto = [...perNumero.values()].filter((c) => !usati.has(c.capitolo)).sort((x, y) => x.capitolo - y.capitolo);
  return {
    volumi,
    senzaVolume: resto.filter((c) => Math.floor(c.capitolo) > ultimo),
    fuoriLista: resto.filter((c) => Math.floor(c.capitolo) <= ultimo),
  };
}

// da fare, se il lettore non tocca niente: i volumi completi che non hai
export const daFareDiSolito = (piano) => new Set(piano.volumi.filter((v) => v.completo && !v.giaTuo).map((v) => v.volume));

// gli intervalli che mancano, scritti corti: «736–740, 744»
export function intervalli(numeri = []) {
  const n = [...numeri].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < n.length; i++) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    out.push(j > i ? `${n[i]}–${n[j]}` : String(n[i]));
    i = j;
  }
  return out.join(", ");
}

export const nomeDelVolume = (serie, volume) => `${serie} v${String(volume).padStart(2, "0")}`;

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// la scheda dentro il CBZ: la serie e il numero li legge l'import
// (`leggiComicInfo`), e il verso dei manga anche
export function comicInfo({ serie, volume, da, a, pagine = 0, manga = true }) {
  return [
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`,
    `  <Title>${xml(nomeDelVolume(serie, volume))}</Title>`,
    `  <Series>${xml(serie)}</Series>`,
    `  <Number>${volume}</Number>`,
    `  <Notes>${xml(`Capitoli ${da}–${a}, riuniti da Book Companion`)}</Notes>`,
    pagine ? `  <PageCount>${pagine}</PageCount>` : "",
    manga ? `  <Manga>YesAndRightToLeft</Manga>` : "",
    `</ComicInfo>`,
  ]
    .filter(Boolean)
    .join("\n");
}

// i volumi della serie che hai gia', col file da qualche parte: stessa
// raccolta (o serie) per nucleo, numero intero, non una scheda senza file.
// E UN NUMERO OLTRE L'ULTIMO VOLUME DELLA LISTA E' UN CAPITOLO (`ultimo`):
// «[ME] Kingdom [760]» entrato da solo sta nella raccolta col posto 760, e
// il volume 760 non c'e'. Il nome non basta: «Kingdom 67» e' un volume.
export function volumiChaiGia(libri = [], serie = "", { senzaFile = () => false, ultimo = Infinity } = {}) {
  const k = nucleoSerie(serie);
  const out = new Set();
  if (!k) return out;
  for (const b of libri) {
    if (nucleoSerie(b.saga) !== k && nucleoSerie(b.series) !== k) continue;
    const n = Number(b.sagaOrder);
    if (n > ultimo || senzaFile(b)) continue;
    out.add(n);
  }
  return out;
}
