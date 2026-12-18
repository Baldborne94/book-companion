// IL PUNTO DI LETTURA CONDIVISO CON KOREADER (chiesto dal lettore: «sì vai,
// prepara il punto di lettura condiviso»). Il Kindle sbloccato legge con
// KOReader e manda il punto al NAS col protocollo della sua sincronizzazione
// (kosync); il NAS lo scrive in Supabase (`kosync_*` in supabase/schema.sql,
// la porta 8099 in nginx.conf). Qui l'app fa le sue tre parti:
//
// - L'IMPRONTA DEI FILE. KOReader non dice il titolo: dice l'md5 di dodici
//   campioni da 1 KB del file (`util.partialMD5`). L'app la calcola sui file
//   del NAS, gli stessi che il Kindle scarica dal catalogo, e la scrive in
//   `kosync_documenti` (documento -> libro).
// - LA POSIZIONE. Nei PDF e nei fumetti KOReader dice la pagina, come l'app.
//   Negli ePub dice un xpointer di crengine
//   («/body/DocFragment[11]/body/p[53]/span[1]/text().142»): il capitolo
//   della spina, il cammino degli elementi, il testo e il carattere. Si
//   traduce sul documento XML del capitolo, quello che legge crengine
//   (epub.js impagina come HTML, e una tabella prende un tbody che crengine
//   non ha), con le sue regole misurate su KOReader vero: gli spazi fra due
//   blocchi non sono nodi, quelli fra due elementi in riga si',
//   e il carattere si conta con le corse di spazi raccolte in uno.
// - LE DECISIONI. Si decide sullo stato: un punto del Kindle si prende se e'
//   piu' nuovo della lettura di qui (l'ora la mette il database), una volta
//   per punto e per dispositivo; il punto dell'app si manda dopo la lettura.

// IL KINDLE ANCHE FUORI CASA (chiesto dal lettore: «sì, prova Tailscale, ho
// un Paperwhite»). La porta 8099 e' quella di casa, ma il Tailscale del NAS
// la pubblica anche nella rete Tailscale (`deploy/nas/serve.json`, in chiaro
// come in casa: la rete Tailscale e' gia' cifrata). Il Kindle con Tailscale
// ci arriva dal proxy di tailscaled, che risolve il nome `.ts.net`: l'app
// servita dal NAS conosce quel nome, e' quello da cui e' arrivata.
const PORTA_KINDLE = 8099;
import { registraInvii, registraScambio } from "./scambi.js";

export function kindleDaFuori(origine = globalThis.location?.origin) {
  try {
    const host = new URL(origine).hostname;
    return /\.ts\.net$/.test(host) ? `http://${host}:${PORTA_KINDLE}` : null;
  } catch {
    return null;
  }
}

// --- md5 (KOReader lo usa per l'impronta; il browser non lo ha) ---

const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

export function md5(byte) {
  const n = byte.length;
  const pieno = ((n + 8) >>> 6 << 6) + 64;
  const m = new Uint8Array(pieno);
  m.set(byte);
  m[n] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(pieno - 8, (n * 8) >>> 0, true);
  dv.setUint32(pieno - 4, Math.floor(n / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const w = new Uint32Array(16);
  for (let off = 0; off < pieno; off += 64) {
    for (let j = 0; j < 16; j++) w[j] = dv.getUint32(off + j * 4, true);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const s = S[(i >>> 4) * 4 + (i % 4)];
      const t = (a + f + K[i] + w[g]) >>> 0;
      a = d; d = c; c = b;
      b = (b + ((t << s) | (t >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  return [a0, b0, c0, d0].map((x) => [0, 8, 16, 24].map((s) => ((x >>> s) & 0xff).toString(16).padStart(2, "0")).join("")).join("");
}

export const md5Testo = (s) => md5(new TextEncoder().encode(s));

// --- l'impronta di KOReader ---

// `util.partialMD5`: dodici letture da 1 KB, a 1024 << 2i per i da -1 a 10.
// Per i = -1 LuaJIT riduce lo spostamento a 30 bit e 1024 << 30 esce dai 32:
// il primo campione e' al byte ZERO, non al 256 (misurato su KOReader vero)
export const CAMPIONE = 1024;
export const POSTI = [0, ...Array.from({ length: 11 }, (_, i) => CAMPIONE * 4 ** i)];

// i pezzi da leggere, [da, a) — la lettura si ferma al primo posto oltre la fine
export const campioniDi = (peso) => POSTI.filter((p) => p < peso).map((p) => [p, Math.min(peso, p + CAMPIONE)]);

export function improntaDai(pezzi) {
  const tot = pezzi.reduce((s, p) => s + p.length, 0);
  const tutto = new Uint8Array(tot);
  let i = 0;
  for (const p of pezzi) { tutto.set(p, i); i += p.length; }
  return md5(tutto);
}

// l'impronta del file di qui, per sapere se il Kindle legge lo stesso
export async function improntaDelFile(blob) {
  const pezzi = await Promise.all(campioniDi(blob.size).map(async ([da, a]) => new Uint8Array(await blob.slice(da, a).arrayBuffer())));
  return improntaDai(pezzi);
}

// I CAMPIONI IN UNA DOMANDA SOLA: nginx risponde a piu' intervalli con un
// multipart/byteranges. Ogni parte dice il suo Content-Range, e la parte va
// al suo posto da li', non dall'ordine
export function partiDelMultipart(byte, tipo) {
  const confine = /boundary=("?)([^";]+)\1/i.exec(tipo || "")?.[2];
  if (!confine) return null;
  const testo = new TextDecoder("latin1").decode(byte);
  const parti = new Map();
  const segno = `--${confine}`;
  let i = testo.indexOf(segno);
  while (i >= 0) {
    const testa = testo.indexOf("\r\n\r\n", i);
    if (testa < 0) break;
    const r = /content-range:\s*bytes\s+(\d+)-(\d+)/i.exec(testo.slice(i, testa));
    if (!r) break;
    const da = Number(r[1]), a = Number(r[2]) + 1;
    parti.set(da, byte.slice(testa + 4, testa + 4 + (a - da)));
    i = testo.indexOf(segno, testa + 4 + (a - da));
  }
  return parti;
}

// l'impronta di un file del NAS: una domanda con tutti gli intervalli; chi
// risponde altrimenti (un intervallo solo, o il file intero) si serve uguale
export async function improntaSulNas(url, peso, { chiedi = globalThis.fetch } = {}) {
  const pezzi = campioniDi(peso);
  if (!pezzi.length) return md5(new Uint8Array(0));
  const r = await chiedi(url, { headers: { Range: `bytes=${pezzi.map(([da, a]) => `${da}-${a - 1}`).join(",")}` } });
  if (!r.ok) throw new Error(`NAS ${r.status}`);
  const byte = new Uint8Array(await r.arrayBuffer());
  const tipo = r.headers.get("content-type") || "";
  if (r.status === 206 && /multipart\/byteranges/i.test(tipo)) {
    const parti = partiDelMultipart(byte, tipo);
    const presi = pezzi.map(([da]) => parti?.get(da));
    if (presi.every((p, k) => p && p.length === pezzi[k][1] - pezzi[k][0])) return improntaDai(presi);
    throw new Error("campioni incompleti");
  }
  if (r.status === 200 && byte.length === peso) return improntaDai(pezzi.map(([da, a]) => byte.slice(da, a)));
  if (r.status === 206 && pezzi.length === 1 && byte.length === pezzi[0][1] - pezzi[0][0]) return improntaDai([byte]);
  throw new Error("risposta senza campioni");
}

// i libri del NAS senza impronta per il loro peso di adesso (un file
// cambiato e' un altro documento per KOReader): solo i formati che KOReader
// apre, al piu' `quanti` per giro, prima i letti da poco (`letto`: l'ora
// della lettura), perche' il punto di un libro aspetta la sua impronta e una
// biblioteca intera sono ore di giri. `fatte` sono le coppie «libro|peso»
export const IMPRONTE_PER_GIRO = 300;
const DA_KOREADER = /\.(epub|pdf|cbz)$/i;
export const fattaDi = (id, peso) => `${id}|${peso}`;
// le impronte di ogni libro, per peso: un libro ha un'impronta per file (il
// fumetto e la sua copia per il Kindle), e vale quella del peso di adesso
export function documentiPerLibro(righe = []) {
  const m = new Map();
  for (const r of righe) {
    if (!r?.libro || !r.documento) continue;
    if (!m.has(r.libro)) m.set(r.libro, new Map());
    m.get(r.libro).set(String(r.peso), r.documento);
  }
  return m;
}
export function impronteDaFare(sulNas = {}, fatte = new Set(), quanti = IMPRONTE_PER_GIRO, letto = () => 0) {
  const fuori = [];
  for (const [id, v] of Object.entries(sulNas)) {
    if (!v?.pezzi?.length || !(v.byte > 0) || !DA_KOREADER.test(v.pezzi.at(-1))) continue;
    if (fatte.has(fattaDi(id, v.byte))) continue;
    fuori.push({ id, pezzi: v.pezzi, peso: v.byte, letto: letto(id) || 0 });
  }
  return fuori.sort((a, b) => b.letto - a.letto).slice(0, quanti).map(({ letto: _, ...f }) => f);
}

// le impronte da scrivere: una riga per documento. Due schede possono avere
// lo stesso file (stesso titolo e saga prendono lo stesso file, e le copie
// identiche), e un documento gia' scritto per un altro libro resta suo: due
// righe con lo stesso documento in un upsert lo rifiutano intero, e quel
// lotto tornava a fallire a ogni giro
export function unaPerDocumento(righe, gia = new Set()) {
  const visti = new Set(gia);
  return righe.filter((r) => !visti.has(r.documento) && visti.add(r.documento));
}

// --- l'xpointer di crengine ---

const BLOCCHI = new Set(
  "address article aside blockquote body caption center dd details dialog dir div dl dt fieldset figcaption figure footer form frameset h1 h2 h3 h4 h5 h6 header hgroup hr html legend li main menu nav ol p pre section summary table tbody td tfoot th thead tr ul".split(" ")
);
const nome = (n) => String(n.localName || n.nodeName || "").toLowerCase();
const eElemento = (n) => n?.nodeType === 1;
const eTesto = (n) => n?.nodeType === 3 || n?.nodeType === 4;
const inRiga = (n) => eElemento(n) && !BLOCCHI.has(nome(n));
const soloSpazi = (s) => !/[^ \t\n\r]/.test(s);

// i figli come li vede crengine: elementi e testi (niente commenti); un
// testo di soli spazi resta solo fra due elementi in riga
// («<em>a</em> <em>b</em>»), mai in testa, in coda o accanto a un blocco
// (`fuori`: le suture della ricucitura, che il file del Kindle non ha)
const figli = (padre, fuori) => [...(padre?.childNodes || [])].filter((n) => !fuori?.has(n));
function figliVisti(padre, fuori) {
  const tutti = figli(padre, fuori).filter((n) => eElemento(n) || eTesto(n));
  return tutti.filter((n, i) => !eTesto(n) || !soloSpazi(n.data) || (inRiga(tutti[i - 1]) && inRiga(tutti[i + 1])));
}

// il carattere come lo conta crengine: per punti di codice, con ogni corsa
// di spazi, a capo e tabulazioni raccolta in uno
export function aCrengine(testo, indice) {
  let c = 0, i = 0, prima = false;
  for (const ch of testo) {
    if (i >= indice) break;
    const sp = /[ \t\n\r]/.test(ch);
    if (!(sp && prima)) c++;
    prima = sp;
    i += ch.length;
  }
  return c;
}
export function daCrengine(testo, conto) {
  let c = 0, i = 0, prima = false;
  for (const ch of testo) {
    const sp = /[ \t\n\r]/.test(ch);
    const conta = !(sp && prima);
    if (conta && c === conto) return i;
    if (conta) c++;
    prima = sp;
    i += ch.length;
  }
  return testo.length;
}

const XP = /^\/body\/DocFragment(?:\[(\d+)\])?\/body((?:\/[^/]+)*)$/;

// il capitolo della spina (da 1), o null se non e' un xpointer di un ePub
export function frammentoDi(xp) {
  const m = XP.exec(String(xp || ""));
  return m ? Number(m[1] || 1) : null;
}

// dove punta un xpointer dentro il documento del suo capitolo: il nodo e
// l'indice per un Range. Un passo che non si trova ferma la discesa
// all'ultimo elemento trovato (`vicino`): meglio il paragrafo giusto che
// niente. In un libro ricucito (`vista`) il «body» di un capitolo di prima
// e' la sua sutura (`radice`), e le suture non sono figli di nessuno (`fuori`)
export function nodoDaXpointer(doc, xp, { radice, fuori } = {}) {
  const m = XP.exec(String(xp || ""));
  const corpo = m && (radice || doc?.body || doc?.getElementsByTagName?.("body")?.[0]);
  if (!corpo) return null;
  const passi = m[2].split("/").filter(Boolean);
  let n = corpo, offset = 0;
  for (let k = 0; k < passi.length; k++) {
    let passo = passi[k];
    if (k === passi.length - 1) {
      const o = /^(.*)\.(\d+)$/.exec(passo);
      if (o) { passo = o[1]; offset = Number(o[2]); }
    }
    const t = /^text\(\)(?:\[(\d+)\])?$/.exec(passo);
    if (t) {
      const testo = figliVisti(n, fuori).filter(eTesto)[Number(t[1] || 1) - 1];
      if (!testo) return { nodo: n, offset: 0, vicino: true };
      return { nodo: testo, offset: daCrengine(testo.data, offset) };
    }
    const e = /^([^[\]]+)(?:\[(\d+)\])?$/.exec(passo);
    const figlio = e && figli(n, fuori).filter((c) => eElemento(c) && nome(c) === e[1].toLowerCase())[Number(e[2] || 1) - 1];
    if (!figlio) return { nodo: n, offset: 0, vicino: true };
    n = figlio;
  }
  // un elemento (un'immagine): il Range sta davanti a lui, nel padre
  return n === corpo ? { nodo: n, offset: 0 } : { nodo: n.parentNode, offset: [...n.parentNode.childNodes].indexOf(n) };
}

// l'xpointer di un punto (il nodo e l'indice di un Range) nel capitolo
// `frammento` (da 1) di una spina di `capitoli`; `vista` come sopra
export function xpointerDi(nodo, offset, frammento, capitoli = 2, { radice, fuori } = {}) {
  let n = nodo, coda = "";
  const passi = [];
  const inCima = (x) => (radice ? x === radice : nome(x) === "body");
  if (eElemento(n) && n.childNodes?.[offset] && !inCima(n)) n = n.childNodes[offset];
  // gli spazi che crengine non vede (epub.js mette li' il punto davanti a
  // un'immagine): il punto e' il primo nodo che vede, dopo di loro
  if (eTesto(n) && !figliVisti(n.parentNode, fuori).includes(n)) {
    const visti = figliVisti(n.parentNode, fuori);
    let dopo = n.nextSibling;
    while (dopo && !visti.includes(dopo)) dopo = dopo.nextSibling;
    n = dopo || n.parentNode;
  }
  if (eTesto(n)) {
    const testi = figliVisti(n.parentNode, fuori).filter(eTesto);
    const k = testi.indexOf(n);
    if (k >= 0) {
      passi.push(testi.length > 1 ? `text()[${k + 1}]` : "text()");
      coda = `.${aCrengine(n.data, nodo === n ? offset : 0)}`;
    }
    n = n.parentNode;
  } else if (!eElemento(n)) n = n?.parentNode;
  // un'immagine o un svg: crengine scrive l'elemento col suo «.0»
  else if (!inCima(n)) coda = ".0";
  while (n && !inCima(n)) {
    const padre = n.parentNode;
    if (!eElemento(padre)) return null;
    const stessi = figli(padre, fuori).filter((c) => eElemento(c) && nome(c) === nome(n));
    passi.unshift(stessi.length > 1 ? `${nome(n)}[${stessi.indexOf(n) + 1}]` : nome(n));
    n = padre;
  }
  if (!n) return null;
  const testa = `/body/DocFragment${capitoli > 1 ? `[${frammento}]` : ""}/body`;
  return passi.length ? `${testa}/${passi.join("/")}${coda}` : testa;
}

// --- l'utente di KOReader ---

// il lettore lo sceglie nell'app: KOReader manda il nome e l'md5 della
// password a ogni domanda, e il database tiene solo quello (la password
// non si salva da nessuna parte). Il nome sta nell'intestazione di KOReader
export const UTENTE = /^[A-Za-z0-9._-]{2,40}$/;
export const PASSWORD_MIN = 6;
export function controllaUtenteKindle(utente, password) {
  if (!UTENTE.test(String(utente || "").trim())) return "Il nome: da 2 a 40 lettere, cifre, punti, trattini.";
  if (String(password || "").length < PASSWORD_MIN) return `La password: almeno ${PASSWORD_MIN} caratteri.`;
  return null;
}
export const chiaveKindle = (password) => md5Testo(String(password));

// --- quel che passa fra l'app e il database ---

export const DISPOSITIVO = "Book Companion";
export const PREFISSO_APP = "bc:";
export const PUNTO_PRONTO = "bc:punto-kindle";
const CHIAVE_MANDARE = "bc_kosync_mandare";
const CHIAVE_FATTI = "bc_kosync_fatti";
const chiavePunto = (id) => `bc_kosync_${id}`;

const leggiJson = (st, k, vuoto) => {
  try {
    const v = JSON.parse(st.getItem(k));
    return v && typeof v === "object" ? v : vuoto;
  } catch {
    return vuoto;
  }
};

// IL PUNTO DELL'APP DA MANDARE AL KINDLE: i lettori lo segnano chiudendo o
// fermandosi (`flush`), e il giro della sincronizzazione lo manda. Un libro,
// un punto: quello nuovo prende il posto del vecchio. Di un ePub ricucito il
// punto ha due forme: sul file di qui (`progresso`, con la sua `impronta`) e
// sul file di prima (`originale`), e ogni impronta del libro prende la sua
export function segnaPerKoreader(id, { progresso, percentuale, originale, impronta }, st = globalThis.localStorage, ora = Date.now()) {
  if (!id || progresso == null || progresso === "" || !Number.isFinite(percentuale)) return;
  const punto = { progresso: String(progresso), percentuale, ora };
  if (originale) Object.assign(punto, { originale: String(originale), impronta });
  st.setItem(CHIAVE_MANDARE, JSON.stringify({ ...leggiJson(st, CHIAVE_MANDARE, {}), [id]: punto }));
  if (typeof window !== "undefined" && st === window.localStorage && window.dispatchEvent)
    window.dispatchEvent(new CustomEvent(PUNTO_PRONTO, { detail: id }));
}
export const daMandare = (st = globalThis.localStorage) => leggiJson(st, CHIAVE_MANDARE, {});
// via solo i punti mandati: uno segnato a giro in corso resta per il giro dopo
export function mandati(visti, ids, st = globalThis.localStorage) {
  const v = daMandare(st);
  for (const id of ids) if (v[id]?.ora === visti[id]?.ora) delete v[id];
  st.setItem(CHIAVE_MANDARE, JSON.stringify(v));
}

// un punto che aspetta un'impronta (il libro non ancora guardato sul NAS)
// resta in attesa, ma non per sempre
export const ATTESA_MAX = 30 * 24 * 3600 * 1000;

// le righe da scrivere per i punti in attesa: una per ogni impronta del
// libro (il Kindle puo' avere il file di prima), mai un libro che il Kindle
// non ha, e mai se il Kindle ha un punto piu' nuovo per quel libro, su
// qualunque impronta (l'ha gia' preso il giro, prima di mandare)
export function righeDaMandare(attesa, documenti, { dispositivo, ora = Date.now(), remote = new Map() } = {}) {
  const fuori = { righe: [], fatti: [], scaduti: [] };
  for (const [id, p] of Object.entries(attesa)) {
    const suoi = documenti.filter((d) => d.libro === id);
    if (!suoi.length) {
      if (ora - (p.ora || 0) > ATTESA_MAX) fuori.scaduti.push(id);
      continue;
    }
    fuori.fatti.push(id);
    // Confronta la lettura, non l'arrivo di una coda offline sul NAS.
    const recente = Math.max(0, ...suoi.map(d => remote.get(d.documento))
      .filter(Boolean).map(r => Number(r.modifica_ms) || r.ora * 1000));
    if (recente > (p.ora || 0)) continue;
    for (const d of suoi) {
      const progresso = p.originale && d.documento !== p.impronta ? p.originale : p.progresso;
      fuori.righe.push({ documento: d.documento, progresso, modifica_ms: p.ora, percentuale: p.percentuale, dispositivo: DISPOSITIVO, dispositivo_id: `${PREFISSO_APP}${dispositivo || "?"}` });
    }
  }
  return fuori;
}

// I PUNTI DEL KINDLE DA PRENDERE. Il punto di un documento si prende se:
// non l'ha scritto l'app (quelli viaggiano gia' con la scheda), il documento
// e' di un libro di qui, non e' gia' stato preso su questo dispositivo, e
// non e' piu' vecchio della lettura di qui. «Pari» si prende: l'altro
// dispositivo dell'app che l'ha preso prima posa la stessa ora sulla
// lettura, e anche qui il punto deve arrivare
export function puntiDaPrendere(righe, documenti, { letturaAt = () => 0, fatti = {}, esiste = () => true } = {}) {
  const libroDi = new Map(documenti.map((d) => [d.documento, d.libro]));
  const fuori = [];
  for (const r of righe) {
    if (!r?.documento || String(r.dispositivo_id || "").startsWith(PREFISSO_APP)) continue;
    const id = libroDi.get(r.documento);
    if (!id || !esiste(id)) continue;
    if (fatti[r.documento] === r.ora) continue;
    if (r.ora * 1000 < letturaAt(id)) continue;
    fuori.push({ id, riga: r });
  }
  return fuori;
}

export const fattiKoreader = (st = globalThis.localStorage) => leggiJson(st, CHIAVE_FATTI, {});
export function segnaFatto(documento, ora, st = globalThis.localStorage) {
  st.setItem(CHIAVE_FATTI, JSON.stringify({ ...fattiKoreader(st), [documento]: ora }));
}

// il punto di un ePub preso dal Kindle aspetta l'apertura del libro: solo
// li' c'e' il capitolo su cui tradurlo. Vale finche' la lettura di qui non
// e' andata oltre
export function posaPuntoKoreader(id, punto, st = globalThis.localStorage) {
  st.setItem(chiavePunto(id), JSON.stringify(punto));
}
export function puntoKoreader(id, letturaAt = 0, st = globalThis.localStorage) {
  const p = leggiJson(st, chiavePunto(id), null);
  if (!p?.xp || !frammentoDi(p.xp)) return null;
  return p.ora * 1000 >= letturaAt ? p : null;
}
export const dimenticaPuntoKoreader = (id, st = globalThis.localStorage) => st.removeItem(chiavePunto(id));

// COSA SI FA DEL PUNTO DEL KINDLE, sul formato della scheda (`fileType`):
// un ePub tiene l'xpointer per l'apertura, un PDF o un fumetto la pagina.
// Si leggeva `format`, che la scheda non ha: ogni ePub cadeva fra le pagine,
// l'xpointer non era una pagina, e il punto si buttava a ogni giro
export function puntoDalKindle(libro, riga) {
  const percentuale = Math.min(1, Math.max(0, Number(riga.percentuale) || 0));
  if (libro?.fileType === "epub") {
    if (!frammentoDi(riga.progresso)) throw new Error("xpointer");
    return { percentuale, xp: { xp: riga.progresso, percentuale, dispositivo: riga.dispositivo || "", ora: riga.ora, documento: riga.documento } };
  }
  const pagina = paginaDa(riga.progresso);
  if (!pagina) throw new Error("pagina");
  return { percentuale, pagina };
}

// FINITO SUL KINDLE E' FINITO (come nei lettori dell'app, dal 97%): un
// libro da leggere o in lettura diventa letto, uno da leggere col punto
// avanti diventa in lettura; letto e abbandonato restano come sono
export const FINITO = 0.97;
export function statoDalKindle(stato, percentuale) {
  if (stato !== "unread" && stato !== "reading") return null;
  if (percentuale >= FINITO) return "read";
  return percentuale > 0 && stato === "unread" ? "reading" : null;
}

// L'ULTIMO PUNTO DEL KINDLE, per libro, sul dispositivo: la scheda lo dice
// («Sul Kindle: 56% · ieri 00:49»), anche quando la lettura di qui e' piu'
// nuova e il punto non si prende
const CHIAVE_ULTIMI = "bc_kosync_ultimi";
export const ultimiDalKindle = (st = globalThis.localStorage) => leggiJson(st, CHIAVE_ULTIMI, {});
export function ricordaDalKindle(righe, documenti, st = globalThis.localStorage) {
  const libroDi = new Map(documenti.map((d) => [d.documento, d.libro]));
  const ultimi = ultimiDalKindle(st);
  let cambiati = 0;
  for (const r of righe) {
    const id = libroDi.get(r?.documento);
    if (!id || String(r.dispositivo_id || "").startsWith(PREFISSO_APP) || !(r.ora > (ultimi[id]?.ora || 0))) continue;
    ultimi[id] = { percentuale: Math.min(1, Math.max(0, Number(r.percentuale) || 0)), ora: r.ora, dispositivo: String(r.dispositivo || "") };
    cambiati++;
  }
  if (cambiati) st.setItem(CHIAVE_ULTIMI, JSON.stringify(ultimi));
  return cambiati;
}
const DUE = (n) => String(n).padStart(2, "0");
// Gli orari descrivono il passaggio dal NAS, non una conferma di lettura sul Kindle.
export function statoGiroKindle(prima, giro, ora = Date.now()) {
  const stato = { ...prima, verifica: ora, errori: giro?.errori || [] };
  if (giro?.mandati) stato.invio = ora;
  if (giro?.presi) stato.ricezione = ora;
  return stato;
}

export function quandoDalKindle(ora, adesso = Date.now()) {
  const d = new Date(ora * 1000);
  const giorno = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const oggi = giorno(new Date(adesso));
  const ore = `${DUE(d.getHours())}:${DUE(d.getMinutes())}`;
  if (giorno(d) === oggi) return `oggi\u00a0${ore}`;
  if (Math.round((oggi - giorno(d)) / 86400000) === 1) return `ieri\u00a0${ore}`;
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date(adesso).getFullYear() ? { year: "numeric" } : {}) });
}
// il piu' recente, per le Impostazioni: [id, punto] o null
export const ultimoDalKindle = (ultimi = {}) => Object.entries(ultimi).reduce((m, e) => (!m || e[1].ora > m[1].ora ? e : m), null);
// (nella scheda «Kindle»: il nome del dispositivo, «KindlePaperWhite5SE», non
// sta nella colonna della copertina; le Impostazioni lo dicono intero)
const puntoEOra = (p, adesso) => `${Math.round(p.percentuale * 100)}% · ${quandoDalKindle(p.ora, adesso)}`;
export const fraseDalKindle = (p, adesso = Date.now()) => (p?.ora ? `Sul Kindle: ${puntoEOra(p, adesso)}` : "");
export const fraseUltimoDalKindle = (titolo, p, adesso = Date.now()) =>
  titolo && p?.ora ? `Ultimo punto arrivato${p.dispositivo ? ` da ${p.dispositivo}` : ""}: «${titolo}», ${puntoEOra(p, adesso)}` : "";

// il punto del Kindle sul libro di qui: la pagina nei PDF e nei fumetti, e
// negli ePub l'xpointer che aspetta l'apertura (solo li' c'e' il capitolo su
// cui tradurlo). L'ora della lettura e' quella del Kindle: la lettura di qui
// piu' nuova di lei vince, come fra due dispositivi dell'app. Finito sul
// Kindle e' finito quando il Kindle l'ha detto, non quando l'app l'ha saputo.
// La biblioteca arriva da fuori (`lib`: le funzioni di `library.js`)
export function applicaDalKindle(libro, riga, lib, st = globalThis.localStorage) {
  const { percentuale: pct, xp, pagina } = puntoDalKindle(libro, riga);
  if (xp) posaPuntoKoreader(libro.id, xp, st);
  else lib.setCfi(libro.id, String(pagina));
  lib.setProgress(libro.id, pct);
  const stato = statoDalKindle(lib.getStatus(libro.id), pct);
  if (stato) lib.setStatus(libro.id, stato);
  if (stato === "read") lib.setDates(libro.id, { finished: riga.ora * 1000 });
  lib.posaLettura(libro.id, riga.ora * 1000);
}

// IL GIRO, a ogni sincronizzazione e prima di lei (le schede cambiate dal
// Kindle partono nello stesso giro): si prendono i punti del Kindle, poi si
// mandano quelli dell'app. La rete e il libro di qui arrivano da fuori:
// `leggiProgressi()`, `documentiPer({ documenti, libri })`, `scrivi(righe)`;
// `qui.letturaAt(id)`, `qui.esiste(id)`, `qui.applica(id, riga)`. Un punto che
// non si applica e' di quel libro, e si riprova al giro dopo
export async function giroKoreader({ leggiProgressi, documentiPer, scrivi, qui, dispositivo, st = globalThis.localStorage, ora = Date.now() }) {
  const remote = await leggiProgressi();
  const fatti = fattiKoreader(st);
  const nuovi = remote.filter((r) => !String(r.dispositivo_id || "").startsWith(PREFISSO_APP) && fatti[r.documento] !== r.ora);
  const attesa = daMandare(st);
  const libri = Object.keys(attesa);
  if (!nuovi.length && !libri.length) return { presi: 0, mandati: 0 };
  const documenti = await documentiPer({ documenti: [...new Set(nuovi.map((r) => r.documento))], libri });
  ricordaDalKindle(nuovi, documenti, st);
  let presi = 0;
  for (const { id, riga } of puntiDaPrendere(nuovi, documenti, { letturaAt: qui.letturaAt, fatti, esiste: qui.esiste })) {
    try {
      qui.applica(id, riga);
      registraScambio(id, "Kindle → app", riga, st, ora);
      segnaFatto(riga.documento, riga.ora, st);
      presi++;
    } catch {
      /* il giro dopo riprova */
    }
  }
  const { righe, fatti: andati, scaduti } = righeDaMandare(attesa, documenti, { dispositivo, ora, remote: new Map(remote.map((r) => [r.documento, r])) });
  if (righe.length) {
    await scrivi(righe);
    registraInvii(righe, documenti, st, ora);
  }
  mandati(attesa, [...andati, ...scaduti], st);
  return { presi, mandati: righe.length };
}

// la pagina di KOReader nei PDF e nei fumetti: un intero da 1
export function paginaDa(progresso) {
  const n = Number(String(progresso ?? "").trim());
  return Number.isInteger(n) && n >= 1 ? n : null;
}

// --- la traduzione negli ePub, sul libro aperto da epub.js ---

// IL LIBRO RICUCITO (`cucitureDi` in `unisciEpub.js`): il Kindle legge il
// file com'era, l'app quello ricucito. Con `mappa` un capitolo di prima e'
// un pezzo di un capitolo di adesso: il capo senza le suture, o una sutura.
// Senza mappa (libro mai ricucito, o il Kindle che ha lo stesso file di
// qui) i capitoli sono quelli
const sutureDi = (doc, mappa, sezione) =>
  new Map(mappa.filter((v) => v.sezione === sezione && v.ancora).map((v) => [v.ancora, doc.querySelector(`[id="${v.ancora}"]`)]).filter(([, el]) => el));

// le suture che valgono per un punto del Kindle: quelle del file di qui
// (`{ impronta, mappa }`), se il Kindle non legge proprio questo file
export const suturePer = (file, documento) => (file && file.impronta !== documento ? file.mappa : null);

// l'xpointer del Kindle diventa un CFI: il capitolo si carica (il documento
// XML, come lo legge crengine) e il punto si cerca li'
// il capitolo del Kindle (un frammento) nel file di qui: la sezione della
// spina e, sul libro ricucito, la parte di documento che era quel capitolo
const voceDi = (xp, mappa) => {
  const f = frammentoDi(xp);
  return mappa ? mappa[f - 1] : { sezione: f - 1, ancora: null };
};
const vistaDi = (doc, mappa, voce) => {
  if (!mappa) return {};
  const suture = sutureDi(doc, mappa, voce.sezione);
  if (voce.ancora && !suture.get(voce.ancora)) return null;
  return { radice: voce.ancora ? suture.get(voce.ancora) : null, fuori: new Set(suture.values()) };
};
async function capitoloDi(eb, xp, mappa) {
  const voce = voceDi(xp, mappa);
  const sezione = voce && eb?.spine?.get(voce.sezione);
  if (!sezione) return null;
  const radice = await sezione.load(eb.load.bind(eb));
  const doc = radice?.ownerDocument || radice;
  const vista = vistaDi(doc, mappa, voce);
  return vista && { sezione, doc, vista };
}

export async function cfiDaXpointer(eb, xp, EpubCFI, mappa = null) {
  const cap = await capitoloDi(eb, xp, mappa);
  if (!cap) return null;
  const { sezione, doc, vista } = cap;
  const punto = nodoDaXpointer(doc, xp, vista);
  if (!punto) return null;
  // davanti a un elemento (un'immagine) il CFI e' quello dell'elemento:
  // quello di un Range davanti a un primo figlio epub.js lo rilegge dopo
  const elemento = eElemento(punto.nodo) && punto.nodo.childNodes[punto.offset];
  if (eElemento(elemento)) return { cfi: new EpubCFI(elemento, sezione.cfiBase).toString(), vicino: !!punto.vicino };
  const r = doc.createRange();
  r.setStart(punto.nodo, punto.offset);
  r.collapse(true);
  return { cfi: new EpubCFI(r, sezione.cfiBase).toString(), vicino: !!punto.vicino };
}

// UN'EVIDENZIAZIONE DEL KINDLE (`noteKindle.js`): due xpointer, un CFI con
// i due capi nello stesso file della spina (l'app evidenzia dentro un
// capitolo): una che finisce in un capitolo che qui sta in un altro file si
// ferma in fondo al file (con le suture che il Kindle ha attraversato)
export async function cfiDiUnPasso(eb, xp0, xp1, EpubCFI, mappa = null) {
  const cap = await capitoloDi(eb, xp0, mappa);
  if (!cap) return null;
  const { sezione, doc, vista } = cap;
  const da = nodoDaXpointer(doc, xp0, vista);
  if (!da || da.vicino) return null;
  // la fine nello stesso file (sul ricucito anche in un altro capitolo del
  // Kindle, cucito qui), se no in fondo al capitolo di partenza
  const voceFine = voceDi(xp1, mappa);
  const vistaFine = voceFine?.sezione === sezione.index ? vistaDi(doc, mappa, voceFine) : null;
  const a = vistaFine ? nodoDaXpointer(doc, xp1, vistaFine) : null;
  if (a?.vicino) return null;
  const r = doc.createRange();
  r.setStart(da.nodo, da.offset);
  if (a) r.setEnd(a.nodo, a.offset);
  else {
    const fondo = doc.body || doc.documentElement;
    r.setEnd(fondo, fondo.childNodes.length);
  }
  if (r.collapsed) return null;
  return new EpubCFI(r, sezione.cfiBase).toString();
}

// e il CFI dell'app diventa un xpointer, sul capitolo gia' caricato (quello
// a schermo): niente attese, si chiama anche chiudendo il libro
export function xpointerDaCfi(eb, cfi, EpubCFI, mappa = null) {
  const sezione = eb?.spine?.get(cfi);
  const doc = sezione?.document;
  if (!doc) return null;
  const c = new EpubCFI(cfi);
  const r = c.toRange(doc);
  if (!r) return null;
  let nodo = r.startContainer, offset = r.startOffset;
  // un CFI senza carattere nomina l'elemento, non il suo primo figlio
  if (!c.range && c.path?.terminal?.offset == null && eElemento(nodo) && eElemento(nodo.parentNode)) {
    offset = [...nodo.parentNode.childNodes].indexOf(nodo);
    nodo = nodo.parentNode;
  }
  if (!mappa) return xpointerDi(nodo, offset, sezione.index + 1, eb.spine.length);
  // il capitolo di prima e' la sutura piu' vicina che contiene il punto
  const suture = sutureDi(doc, mappa, sezione.index);
  const fuori = new Set(suture.values());
  let su = nodo;
  while (su && !fuori.has(su)) su = su.parentNode;
  const ancora = su ? su.getAttribute("id") : null;
  const k = mappa.findIndex((v) => v.sezione === sezione.index && v.ancora === ancora);
  if (k < 0) return null;
  return xpointerDi(nodo, offset, k + 1, mappa.length, { radice: su || null, fuori });
}
