// LE PAGINE DI UN PDF DI FUMETTI, COM'ERANO (chiesto dal lettore: «sì,
// aggiungi la conversione da PDF a CBZ», per i volumi di Kingdom arrivati
// in PDF). Un manga in PDF e' quasi sempre un JPG per pagina messo in una
// busta: disegnarlo con pdf.js e rifarne un JPG lo ricomprime, e ogni
// ricompressione perde qualcosa. Qui la busta si apre a mano e il JPG esce
// coi suoi byte, identico a quello che lo scanner aveva messo dentro.
//
// Solo quel che si e' sicuri di capire: una pagina che disegna UN'immagine
// JPG dritta e nient'altro (niente testo, niente tratti, niente maschere,
// niente colori da tradurre). Ogni altra pagina torna `null` e la disegna
// pdf.js (`pdfInCbz.js`), e un PDF che qui non si legge (un filtro che non
// conosciamo, un indice rotto) torna `null` intero: lo disegna tutto pdf.js.
// Niente browser: si prova in Node.

import { nuovoZip } from "./zipScritto.js";

const SPAZIO = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);

export class Nome {
  constructor(s) {
    this.s = s;
  }
}
class Rif {
  constructor(n, g) {
    this.n = n;
    this.g = g;
  }
}
class Parola {
  constructor(s) {
    this.s = s;
  }
}
const STRINGA = Object.freeze({ stringa: true });

const nomeDi = (v) => (v instanceof Nome ? v.s : null);
const testoDi = (b, da, a) => {
  let s = "";
  for (let i = da; i < a; i++) s += String.fromCharCode(b[i]);
  return s;
};

// UN LETTORE DI VALORI PDF, da una posizione: numeri, nomi, stringhe,
// tabelle, dizionari, rimandi («12 0 R») e le parole chiave (gli operatori
// di una pagina, «obj», «stream»)
function lettore(b, pos = 0) {
  const r = {
    pos,
    salta() {
      while (r.pos < b.length) {
        const c = b[r.pos];
        if (SPAZIO.has(c)) r.pos++;
        else if (c === 37) while (r.pos < b.length && b[r.pos] !== 10 && b[r.pos] !== 13) r.pos++;
        else break;
      }
    },
    parola() {
      const da = r.pos;
      while (r.pos < b.length && !SPAZIO.has(b[r.pos]) && !DELIM.has(b[r.pos])) r.pos++;
      return testoDi(b, da, r.pos);
    },
    valore() {
      r.salta();
      if (r.pos >= b.length) throw new Error("PDF finito prima del tempo");
      const c = b[r.pos];
      if (c === 60 && b[r.pos + 1] === 60) {
        r.pos += 2;
        const d = Object.create(null);
        for (;;) {
          r.salta();
          if (b[r.pos] === 62 && b[r.pos + 1] === 62) {
            r.pos += 2;
            return d;
          }
          const k = r.valore();
          if (!(k instanceof Nome)) throw new Error("dizionario storto");
          d[k.s] = r.valore();
        }
      }
      if (c === 60) {
        while (r.pos < b.length && b[r.pos] !== 62) r.pos++;
        r.pos++;
        return STRINGA;
      }
      if (c === 40) {
        let fondo = 0;
        while (r.pos < b.length) {
          const x = b[r.pos++];
          if (x === 92) r.pos++;
          else if (x === 40) fondo++;
          else if (x === 41 && --fondo === 0) break;
        }
        return STRINGA;
      }
      if (c === 91) {
        r.pos++;
        const t = [];
        for (;;) {
          r.salta();
          if (b[r.pos] === 93) {
            r.pos++;
            return t;
          }
          t.push(r.valore());
        }
      }
      if (c === 47) {
        r.pos++;
        return new Nome(r.parola().replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
      }
      if (c === 123 || c === 125 || c === 93 || c === 62 || c === 41) {
        r.pos++;
        return new Parola(String.fromCharCode(c));
      }
      const p = r.parola();
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(p)) {
        // «12 0 R»: un intero, un intero, la R
        if (/^\d+$/.test(p)) {
          const torna = r.pos;
          r.salta();
          const g = r.parola();
          if (/^\d+$/.test(g)) {
            r.salta();
            if (b[r.pos] === 82 && (r.pos + 1 >= b.length || SPAZIO.has(b[r.pos + 1]) || DELIM.has(b[r.pos + 1]))) {
              r.pos++;
              return new Rif(Number(p), Number(g));
            }
          }
          r.pos = torna;
        }
        return Number(p);
      }
      if (p === "true") return true;
      if (p === "false") return false;
      if (p === "null") return null;
      if (!p) throw new Error(`carattere inatteso nel PDF (${c})`);
      return new Parola(p);
    },
  };
  return r;
}

const trova = (b, s, da = 0) => {
  const c = [...s].map((x) => x.charCodeAt(0));
  fuori: for (let i = da; i <= b.length - c.length; i++) {
    for (let k = 0; k < c.length; k++) if (b[i + k] !== c[k]) continue fuori;
    return i;
  }
  return -1;
};
const trovaIndietro = (b, s, da) => {
  const c = [...s].map((x) => x.charCodeAt(0));
  fuori: for (let i = Math.min(da, b.length - c.length); i >= 0; i--) {
    for (let k = 0; k < c.length; k++) if (b[i + k] !== c[k]) continue fuori;
    return i;
  }
  return -1;
};

async function inflate(byte) {
  const s = new Blob([byte]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// ASCII85 e esadecimale: involucri di testo attorno ai byte veri (reportlab
// mette i JPG in ASCII85)
function da85(d) {
  const out = [];
  let gruppo = [];
  for (let i = 0; i < d.length; i++) {
    const c = d[i];
    if (c === 126) break;
    if (SPAZIO.has(c)) continue;
    if (c === 122 && !gruppo.length) {
      out.push(0, 0, 0, 0);
      continue;
    }
    if (c < 33 || c > 117) throw new Error("ASCII85 storto");
    gruppo.push(c - 33);
    if (gruppo.length === 5) {
      const v = gruppo.reduce((n, x) => n * 85 + x, 0);
      out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
      gruppo = [];
    }
  }
  if (gruppo.length) {
    const n = gruppo.length;
    while (gruppo.length < 5) gruppo.push(84);
    const v = gruppo.reduce((m, x) => m * 85 + x, 0);
    out.push(...[(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].slice(0, n - 1));
  }
  return Uint8Array.from(out);
}
function daHex(d) {
  const cifre = testoDi(d, 0, d.length)
    .replace(/>.*$/s, "")
    .replace(/[^0-9a-f]/gi, "");
  const pari = cifre.length % 2 ? cifre + "0" : cifre;
  const out = new Uint8Array(pari.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(pari.slice(i * 2, i * 2 + 2), 16);
  return out;
}

// il predittore PNG (le tabelle dell'indice lo usano quasi sempre)
function senzaPredittore(d, colonne, colori = 1, bit = 8) {
  const bpp = Math.max(1, Math.ceil((colori * bit) / 8));
  const riga = Math.ceil((colonne * colori * bit) / 8);
  const righe = Math.floor(d.length / (riga + 1));
  const out = new Uint8Array(righe * riga);
  for (let y = 0; y < righe; y++) {
    const tipo = d[y * (riga + 1)];
    const src = y * (riga + 1) + 1;
    const qui = y * riga;
    const su = qui - riga;
    for (let x = 0; x < riga; x++) {
      const a = x >= bpp ? out[qui + x - bpp] : 0;
      const sopra = y ? out[su + x] : 0;
      const as = y && x >= bpp ? out[su + x - bpp] : 0;
      let v = d[src + x];
      if (tipo === 1) v += a;
      else if (tipo === 2) v += sopra;
      else if (tipo === 3) v += (a + sopra) >> 1;
      else if (tipo === 4) {
        const p = a + sopra - as;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - sopra);
        const pc = Math.abs(p - as);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? sopra : as;
      } else if (tipo !== 0) throw new Error("predittore PNG sconosciuto");
      out[qui + x] = v & 255;
    }
  }
  return out;
}

// UN PDF APERTO: l'indice (tabella classica, tabella in uno stream, le due
// insieme), gli oggetti, gli stream decodificati
export function apriPdf(b) {
  const voci = new Map();
  const oggetti = new Map();
  const pacchi = new Map();
  let trailer = null;

  const leggiOggetto = (pos) => {
    const r = lettore(b, pos);
    r.valore();
    r.valore();
    const kw = r.valore();
    if (!(kw instanceof Parola) || kw.s !== "obj") throw new Error("oggetto storto");
    const v = r.valore();
    r.salta();
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Nome) && b[r.pos] === 115 && testoDi(b, r.pos, r.pos + 6) === "stream") {
      let da = r.pos + 6;
      if (b[da] === 13) da++;
      if (b[da] === 10) da++;
      let lung = risolvi(v.Length);
      let fine = da + (typeof lung === "number" ? lung : -1);
      // una lunghezza che non torna: si cerca «endstream»
      const dopo = lettore(b, fine);
      if (!(typeof lung === "number" && fine <= b.length && (dopo.salta(), testoDi(b, dopo.pos, dopo.pos + 9) === "endstream"))) {
        const e = trova(b, "endstream", da);
        if (e < 0) throw new Error("stream senza fine");
        fine = e;
        if (b[fine - 1] === 10) fine--;
        if (b[fine - 1] === 13) fine--;
      }
      return { dict: v, dati: b.subarray(da, fine) };
    }
    return v;
  };

  function oggetto(n) {
    if (oggetti.has(n)) return oggetti.get(n);
    const e = voci.get(n);
    let v = null;
    if (e?.pos != null) v = leggiOggetto(e.pos);
    else if (e?.pacco != null) v = dalPacco(e.pacco, e.i, n);
    oggetti.set(n, v);
    return v;
  }
  function risolvi(v, giri = 0) {
    while (v instanceof Rif) {
      if (++giri > 32) throw new Error("rimandi in cerchio");
      v = oggetto(v.n);
    }
    return v;
  }
  function dalPacco(numero, i, n) {
    const p = pacchi.get(numero);
    if (!p) throw new Error("pacco di oggetti non pronto");
    const pos = p.posti.get(n);
    if (pos == null) return null;
    return lettore(p.dati, pos).valore();
  }

  // `fino`: quanti filtri sciogliere (il JPG resta l'ultimo, chiuso)
  async function decodifica(s, fino = Infinity) {
    const filtri = []
      .concat(risolvi(s.dict.Filter) ?? [])
      .map(nomeDi)
      .slice(0, fino);
    const parm = [].concat(risolvi(s.dict.DecodeParms) ?? []).map((x) => risolvi(x));
    let d = s.dati;
    for (const [k, f] of filtri.entries()) {
      if (f === "FlateDecode" || f === "Fl") {
        d = await inflate(d);
        const p = parm[k];
        const pred = p ? risolvi(p.Predictor) || 1 : 1;
        if (pred >= 10) d = senzaPredittore(d, risolvi(p.Columns) || 1, risolvi(p.Colors) || 1, risolvi(p.BitsPerComponent) || 8);
        else if (pred !== 1) throw new Error("predittore TIFF");
      } else if (f === "ASCII85Decode" || f === "A85") d = da85(d);
      else if (f === "ASCIIHexDecode" || f === "AHx") d = daHex(d);
      else throw new Error(`filtro ${f} non letto qui`);
    }
    return d;
  }

  async function prepara(numero) {
    if (pacchi.has(numero)) return;
    const s = risolvi(new Rif(numero, 0));
    if (!s?.dati) throw new Error("pacco di oggetti senza stream");
    const dati = await decodifica(s);
    const r = lettore(dati);
    const posti = new Map();
    const primo = risolvi(s.dict.First);
    for (let k = 0; k < risolvi(s.dict.N); k++) posti.set(r.valore(), primo + r.valore());
    pacchi.set(numero, { dati, posti });
  }

  async function indice(pos, visti) {
    if (visti.has(pos)) return;
    visti.add(pos);
    const r = lettore(b, pos);
    r.salta();
    let t;
    if (testoDi(b, r.pos, r.pos + 4) === "xref") {
      r.pos += 4;
      for (;;) {
        const v = r.valore();
        if (v instanceof Parola && v.s === "trailer") break;
        const conta = r.valore();
        for (let k = 0; k < conta; k++) {
          const off = r.valore();
          r.valore();
          const tipo = r.valore();
          // un posto libero non copre niente: in un PDF ibrido la tabella
          // dice «libero» gli oggetti che stanno nei pacchi (`XRefStm`)
          if (!voci.has(v + k) && tipo instanceof Parola && tipo.s === "n" && off > 0) voci.set(v + k, { pos: off });
        }
      }
      t = r.valore();
      if (typeof risolvi(t.XRefStm) === "number") await indice(t.XRefStm, visti);
    } else {
      const s = leggiOggetto(r.pos);
      if (nomeDi(s?.dict?.Type) !== "XRef") throw new Error("indice storto");
      t = s.dict;
      const d = await decodifica(s);
      const w = t.W.map(Number);
      const giri = t.Index || [0, t.Size];
      let q = 0;
      const campo = (n, def) => {
        if (!n) return def;
        let x = 0;
        for (let k = 0; k < n; k++) x = x * 256 + d[q++];
        return x;
      };
      for (let g = 0; g < giri.length; g += 2) {
        for (let k = 0; k < giri[g + 1]; k++) {
          const tipo = campo(w[0], 1);
          const a = campo(w[1], 0);
          const c = campo(w[2], 0);
          const n = giri[g] + k;
          if (voci.has(n)) continue;
          voci.set(n, tipo === 1 ? { pos: a } : tipo === 2 ? { pacco: a, i: c } : { libero: true });
        }
      }
    }
    if (!trailer) trailer = t;
    if (typeof t.Prev === "number") await indice(t.Prev, visti);
  }

  return {
    async prepara() {
      const sx = trovaIndietro(b, "startxref", b.length - 9);
      if (sx < 0) throw new Error("PDF senza indice");
      const r = lettore(b, sx + 9);
      await indice(r.valore(), new Set());
      for (const e of voci.values()) if (e.pacco != null) await prepara(e.pacco);
    },
    risolvi,
    decodifica,
    get trailer() {
      return trailer;
    },
  };
}

// le pagine in ordine, con le risorse e la rotazione ereditate
function pagine(pdf) {
  const radice = pdf.risolvi(pdf.trailer.Root);
  const out = [];
  const visti = new Set();
  const giu = (nodo, eredi) => {
    const d = pdf.risolvi(nodo);
    if (!d || visti.has(d)) return;
    visti.add(d);
    const qui = {
      Resources: d.Resources ?? eredi.Resources,
      Rotate: d.Rotate ?? eredi.Rotate,
    };
    const figli = pdf.risolvi(d.Kids);
    if (nomeDi(d.Type) === "Pages" || (Array.isArray(figli) && nomeDi(d.Type) !== "Page")) for (const k of figli || []) giu(k, qui);
    else out.push({ d, ...qui });
  };
  giu(radice.Pages, {});
  return out;
}

// un testo che non scrive niente («BT /F1 12 Tf ET», reportlab ne apre uno
// a ogni pagina) non e' un disegno: lo sono le parole scritte
const OPERATORI_DI_DISEGNO = new Set(["f", "F", "f*", "B", "B*", "b", "b*", "S", "s", "sh", "Tj", "TJ", "'", '"', "BI", "d0", "d1"]);
const SPAZI_BUONI = new Set(["DeviceRGB", "DeviceGray"]);

// cosa disegna una pagina: le immagini chiamate con «Do», le trasformazioni
// («cm»), e se fa altro (testo, tratti, immagini in linea)
function cosaDisegna(contenuto) {
  const r = lettore(contenuto);
  const ops = [];
  const fa = { usi: [], matrici: [], altro: false };
  for (;;) {
    r.salta();
    if (r.pos >= contenuto.length) break;
    const v = r.valore();
    if (!(v instanceof Parola)) {
      ops.push(v);
      continue;
    }
    if (v.s === "Do") fa.usi.push(nomeDi(ops.at(-1)));
    else if (v.s === "cm") fa.matrici.push(ops.slice(-6));
    else if (OPERATORI_DI_DISEGNO.has(v.s)) fa.altro = true;
    ops.length = 0;
    if (fa.altro) break;
  }
  return fa;
}

// lo spazio dei colori di un JPG che un browser mostra com'e'
function spazioBuono(pdf, cs) {
  cs = pdf.risolvi(cs);
  if (cs == null) return true;
  if (SPAZI_BUONI.has(nomeDi(cs))) return true;
  if (Array.isArray(cs) && nomeDi(cs[0]) === "ICCBased") {
    const n = pdf.risolvi(pdf.risolvi(cs[1])?.dict?.N);
    return n === 1 || n === 3;
  }
  return false;
}

const unisci = (parti) => {
  const tutto = new Uint8Array(parti.reduce((n, x) => n + x.length + 1, 0));
  let q = 0;
  for (const x of parti) {
    tutto.set(x, q);
    tutto[q + x.length] = 10;
    q += x.length + 1;
  }
  return tutto;
};
const dritta = (m) => m[0] > 0 && m[1] === 0 && m[2] === 0 && m[3] > 0;

// Il contenuto di una pagina (o di una forma che la pagina chiama, fino a
// `FONDO` forme una dentro l'altra) che disegna un JPG solo, dritto
const FONDO = 3;
async function jpegDelContenuto(pdf, contenuto, risorse, fondo = 0) {
  const fa = cosaDisegna(contenuto);
  if (fa.altro || fa.usi.length !== 1 || !fa.matrici.every(dritta)) return null;
  const xo = pdf.risolvi(pdf.risolvi(pdf.risolvi(risorse)?.XObject)?.[fa.usi[0]]);
  const d = xo?.dict;
  if (!d) return null;
  if (nomeDi(d.Subtype) === "Form") {
    const m = pdf.risolvi(d.Matrix);
    if (fondo >= FONDO || (m && !dritta(m.map((x) => pdf.risolvi(x))))) return null;
    return jpegDelContenuto(pdf, unisci([await pdf.decodifica(xo)]), d.Resources ?? risorse, fondo + 1);
  }
  if (nomeDi(d.Subtype) !== "Image") return null;
  const filtri = [].concat(pdf.risolvi(d.Filter) ?? []).map(nomeDi);
  if (!["DCTDecode", "DCT"].includes(filtri.at(-1))) return null;
  if (d.SMask || d.Mask || d.Decode || pdf.risolvi(d.ImageMask) === true) return null;
  if ((pdf.risolvi(d.BitsPerComponent) ?? 8) !== 8 || !spazioBuono(pdf, d.ColorSpace)) return null;
  // gli involucri attorno al JPG (ASCII85, Flate) si sciolgono, il JPG no
  const j = filtri.length > 1 ? await pdf.decodifica(xo, filtri.length - 1) : xo.dati;
  if (j.length < 4 || j[0] !== 0xff || j[1] !== 0xd8) return null;
  return j;
}

async function jpegDellaPagina(pdf, p) {
  if ((Number(pdf.risolvi(p.Rotate)) || 0) % 360 !== 0) return null;
  const pezzi = [].concat(pdf.risolvi(p.d.Contents) ?? []).map((c) => pdf.risolvi(c));
  const parti = [];
  for (const c of pezzi) parti.push(await pdf.decodifica(c));
  return jpegDelContenuto(pdf, unisci(parti), p.Resources);
}

// Una voce per pagina, nell'ordine del PDF: i byte del JPG che la pagina
// e', o `null` dove la pagina va disegnata. `null` intero se il PDF non si
// legge qui.
export async function jpegDellePagine(byte) {
  try {
    const pdf = apriPdf(byte);
    await pdf.prepara();
    const tutte = pagine(pdf);
    if (!tutte.length) return null;
    const out = [];
    for (const p of tutte) out.push(await jpegDellaPagina(pdf, p).catch(() => null));
    return out;
  } catch {
    return null;
  }
}

// IL CBZ DI UN PDF, una pagina dopo l'altra nello stesso ordine (il segno di
// lettura e' un numero di pagina, nel PDF come nel fumetto): il JPG com'era
// dove c'e', se no la pagina disegnata (`disegna(p)`, un JPG). Lo zip cresce
// voce per voce, e un manga si porta dietro il verso (`ComicInfo.xml`).
export const nomePagina = (n, ext = "jpg") => `${String(n).padStart(4, "0")}.${ext}`;
export const COMIC_INFO_MANGA = (pagine) =>
  [`<?xml version="1.0" encoding="utf-8"?>`, `<ComicInfo>`, `  <PageCount>${pagine}</PageCount>`, `  <Manga>YesAndRightToLeft</Manga>`, `</ComicInfo>`].join("\n");

export async function cbzDalPdf({ totale, grezze = null, disegna, manga = false, vivo = () => true, onProgress }) {
  if (!(totale > 0)) throw new Error("il PDF non ha pagine");
  const zip = nuovoZip({ tipo: "application/vnd.comicbook+zip" });
  let intatte = 0;
  for (let p = 1; p <= totale; p++) {
    if (!vivo()) throw Object.assign(new Error("conversione fermata"), { fermato: true });
    let jpg = grezze?.[p - 1] || null;
    if (jpg) intatte += 1;
    else jpg = await disegna(p);
    if (!jpg?.length) throw new Error(`la pagina ${p} non si è lasciata disegnare`);
    zip.aggiungi(nomePagina(p), jpg);
    onProgress?.({ letti: p, misura: totale, pagine: p, intatte });
  }
  if (manga) zip.aggiungi("ComicInfo.xml", new TextEncoder().encode(COMIC_INFO_MANGA(totale)));
  return { cbz: zip.chiudi(), intatte, disegnate: totale - intatte };
}
