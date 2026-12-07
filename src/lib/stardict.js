// UN DIZIONARIO STARDICT, il formato che KOReader legge in `data/dict` (lo
// legge `sdcv`, a ogni ricerca, dai file). Quattro file:
// - `.ifo`: il cartellino (nome, quante voci, il peso dell'indice);
// - `.idx`: le voci in ordine, ognuna col suo posto nel `.dict`;
// - `.dict.dz`: le definizioni una dopo l'altra, compresse con dictzip (un
//   gzip a pezzi che si leggono da soli: `sdcv` apre solo il pezzo che serve);
// - `.syn`: gli altri nomi di una voce (i rinvii del wiki).
// L'ORDINE e' quello di StarDict (`stardict_strcmp`): prima senza badare alle
// maiuscole dell'alfabeto inglese, poi byte per byte; con un altro ordine la
// ricerca binaria di `sdcv` non trova le voci.
// Provato col `sdcv` di KOReader (`test/stardict.test.mjs` lo rilegge in Node).
import pako from "pako";

// la misura dei pezzi di dictzip: quella di `dictzip`, e un pezzo compresso
// sta sempre nei sedici bit della sua tavola
export const PEZZO = 58315;

const enc = new TextEncoder();

const minuscola = (c) => (c >= 65 && c <= 90 ? c + 32 : c);
export function confronta(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = minuscola(a[i]) - minuscola(b[i]);
    if (d) return d;
  }
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];

let tavolaCrc = null;
function crc32(crc, dati) {
  if (!tavolaCrc) {
    tavolaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tavolaCrc[n] = c >>> 0;
    }
  }
  let c = ~crc >>> 0;
  for (let i = 0; i < dati.length; i++) c = tavolaCrc[(c ^ dati[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

// IL .dict.dz: i pezzi compressi uno per uno nello stesso flusso, ognuno
// chiuso a un confine di byte e senza memoria di quello prima (Z_FULL_FLUSH),
// poi il blocco finale vuoto fuori dalla tavola, come fa `dictzip`. Le
// definizioni entrano una alla volta (`metti`): in memoria resta solo il
// compresso, mai il testo di tutte
export function dictzip({ pezzo = PEZZO } = {}) {
  // livello 6: su cinquantamila voci meta' del tempo del 9, per un file piu'
  // grande del 4% (misurato): sul tablet il giro e' in secondo piano
  const def = new pako.Deflate({ raw: true, level: 6 });
  const uscita = [];
  let scritti = 0;
  def.onData = (c) => {
    uscita.push(c);
    scritti += c.length;
  };
  const misure = [];
  let crc = 0;
  let n = 0;
  const buf = new Uint8Array(pezzo);
  let pieno = 0;
  const svuota = () => {
    const p = buf.subarray(0, pieno);
    crc = crc32(crc, p);
    const prima = scritti;
    def.push(p, pako.Z_FULL_FLUSH);
    // pako da' l'uscita solo a buffer pieno, a Z_SYNC_FLUSH e a Z_FINISH: dopo
    // Z_FULL_FLUSH il pezzo resta nel buffer, e la sua misura sarebbe sbagliata
    const strm = def.strm;
    if (strm.next_out > 0) {
      def.onData(strm.output.subarray(0, strm.next_out));
      strm.avail_out = 0;
    }
    misure.push(scritti - prima);
    pieno = 0;
  };
  const metti = (parte) => {
    n += parte.length;
    for (let da = 0; da < parte.length; ) {
      const quanti = Math.min(pezzo - pieno, parte.length - da);
      buf.set(parte.subarray(da, da + quanti), pieno);
      pieno += quanti;
      da += quanti;
      if (pieno === pezzo) svuota();
    }
  };
  const fine = () => {
    if (pieno) svuota();
    def.push(new Uint8Array(0), pako.Z_FINISH);
    const sottocampo = 6 + 2 * misure.length;
    const extra = [0x52, 0x41, sottocampo & 255, sottocampo >> 8, 1, 0, pezzo & 255, pezzo >> 8, misure.length & 255, misure.length >> 8];
    for (const m of misure) extra.push(m & 255, m >> 8);
    const xlen = extra.length;
    if (xlen > 0xffff) throw new Error("dizionario troppo grande per dictzip");
    const testa = new Uint8Array([0x1f, 0x8b, 8, 4, 0, 0, 0, 0, 2, 3, xlen & 255, xlen >> 8, ...extra]);
    const tot = n >>> 0;
    const coda = new Uint8Array([crc & 255, (crc >>> 8) & 255, (crc >>> 16) & 255, crc >>> 24, tot & 255, (tot >>> 8) & 255, (tot >>> 16) & 255, tot >>> 24]);
    return new Blob([testa, ...uscita, coda]);
  };
  return { metti, fine };
}

// UN DIZIONARIO, VOCE PER VOCE. Le definizioni vanno nel `.dict` nell'ordine
// in cui arrivano (l'indice dice dove sta ognuna, l'ordine li' non conta), e
// l'indice si mette in ordine alla fine: in memoria restano i nomi, non i
// testi. Una parola ripetuta tiene la prima definizione; un sinonimo di una
// parola che non c'e', o uguale a una parola, non entra.
// `voce(parola, html)`, `sinonimo(altro, parola)`, `fine()` -> { file: { nome: Blob }, voci, sinonimi }
export function dizionarioStarDict({ nome, base, descrizione = "", data = "", pezzo = PEZZO }) {
  const dz = dictzip({ pezzo });
  const righe = [];
  const viste = new Set();
  const altri = [];
  let posto = 0;
  const voce = (parola, html) => {
    const p = String(parola || "").trim();
    if (!p || viste.has(p)) return false;
    const d = enc.encode(String(html));
    viste.add(p);
    righe.push({ p, b: enc.encode(p), posto, peso: d.length });
    dz.metti(d);
    posto += d.length;
    return true;
  };
  const sinonimo = (altro, parola) => altri.push([altro, parola]);
  const fine = () => {
    righe.sort((a, b) => confronta(a.b, b.b));
    const numero = new Map();
    let pesoIdx = 0;
    const idx = righe.map((r, i) => {
      numero.set(r.p, i);
      const e = new Uint8Array(r.b.length + 9);
      e.set(r.b, 0);
      e.set([0, ...u32(r.posto), ...u32(r.peso)], r.b.length);
      pesoIdx += e.length;
      return e;
    });
    const syn = [];
    const sinViste = new Set();
    for (const [altro, parola] of altri) {
      const a = String(altro || "").trim();
      if (!a || viste.has(a) || sinViste.has(a) || !numero.has(parola)) continue;
      sinViste.add(a);
      syn.push({ b: enc.encode(a), i: numero.get(parola) });
    }
    syn.sort((x, y) => confronta(x.b, y.b));
    const ifo = [
      "StarDict's dict ifo file",
      "version=3.0.0",
      `bookname=${nome}`,
      `wordcount=${righe.length}`,
      ...(syn.length ? [`synwordcount=${syn.length}`] : []),
      `idxfilesize=${pesoIdx}`,
      "sametypesequence=h",
      ...(descrizione ? [`description=${descrizione.replace(/\s+/g, " ")}`] : []),
      ...(data ? [`date=${data}`] : []),
      "",
    ].join("\n");
    const file = {
      [`${base}.ifo`]: new Blob([ifo]),
      [`${base}.idx`]: new Blob(idx),
      [`${base}.dict.dz`]: dz.fine(),
    };
    if (syn.length) {
      file[`${base}.syn`] = new Blob(
        syn.map((s) => {
          const e = new Uint8Array(s.b.length + 5);
          e.set(s.b, 0);
          e.set([0, ...u32(s.i)], s.b.length);
          return e;
        })
      );
    }
    return { file, voci: righe.length, sinonimi: syn.length };
  };
  return { voce, sinonimo, fine };
}
