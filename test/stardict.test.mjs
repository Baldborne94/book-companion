// UN DIZIONARIO STARDICT (`lib/stardict.js`), riletto qui da un lettore scritto
// a parte, con zlib di Node e non con pako: come `sdcv` di KOReader, apre il
// solo pezzo di dictzip che serve, cerca la voce nell'indice per ricerca
// binaria nell'ordine di StarDict e segue gli altri nomi del `.syn`.
// Il banco con `sdcv` vero di KOReader e' raccontato in docs/STORIA.md.
import { inflateRawSync, constants, gunzipSync } from "node:zlib";
import { dizionarioStarDict, confronta, PEZZO } from "../src/lib/stardict.js";

const enc = new TextEncoder();
const utf8 = (s) => enc.encode(s);
const dec = new TextDecoder();
const byte = async (b) => new Uint8Array(await b.arrayBuffer());

// le voci dell'indice (o del .syn, con `syn`) in fila
function leggiIndice(buf, syn = false) {
  const fuori = [];
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let i = 0; i < buf.length; ) {
    const fine = buf.indexOf(0, i);
    const parola = buf.subarray(i, fine);
    if (syn) {
      fuori.push({ parola, n: dv.getUint32(fine + 1) });
      i = fine + 5;
    } else {
      fuori.push({ parola, posto: dv.getUint32(fine + 1), peso: dv.getUint32(fine + 5) });
      i = fine + 9;
    }
  }
  return fuori;
}

// il dictzip letto come lo legge `sdcv`: la tavola dei pezzi nella testata
function apriDictzip(dz) {
  const t = { pezzo: 0, misure: [], dati: 0 };
  if (dz[0] !== 0x1f || dz[1] !== 0x8b || !(dz[3] & 4)) throw new Error("non e' un gzip con la testata in piu'");
  const xlen = dz[10] | (dz[11] << 8);
  const extra = dz.subarray(12, 12 + xlen);
  if (extra[0] !== 0x52 || extra[1] !== 0x41) throw new Error("manca il campo RA di dictzip");
  const dv = new DataView(extra.buffer, extra.byteOffset + 4, extra.length - 4);
  t.versione = dv.getUint16(0, true);
  t.pezzo = dv.getUint16(2, true);
  const quanti = dv.getUint16(4, true);
  for (let i = 0; i < quanti; i++) t.misure.push(dv.getUint16(6 + 2 * i, true));
  t.dati = 12 + xlen;
  const leggi = (posto, peso) => {
    const parti = [];
    for (let p = Math.floor(posto / t.pezzo); p * t.pezzo < posto + peso; p++) {
      let da = t.dati;
      for (let i = 0; i < p; i++) da += t.misure[i];
      parti.push(inflateRawSync(dz.subarray(da, da + t.misure[p]), { finishFlush: constants.Z_SYNC_FLUSH }));
    }
    const tutto = Buffer.concat(parti);
    const inizio = posto % t.pezzo;
    return dec.decode(tutto.subarray(inizio, inizio + peso));
  };
  return { ...t, leggi };
}

function cerca(idx, parola) {
  const p = enc.encode(parola);
  let lo = 0;
  let hi = idx.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const c = confronta(idx[m].parola, p);
    if (c === 0) return m;
    if (c < 0) lo = m + 1;
    else hi = m - 1;
  }
  return -1;
}

export default async (t) => {
  const voci = [
    ["Horus Lupercal", '<p>Il Primarca dei <a href="bword://Luna Wolves">Luna Wolves</a>.</p>'],
    ["Luna Wolves", "<p>La Legione.</p>"],
    ["horus", "<p>minuscolo</p>"],
    ["Ångström", "<p>accento</p>"],
    ["Zed", "<p>z</p>"],
    ["_under", "<p>u</p>"],
    ["Garro (Novel)", "<p>romanzo</p>"],
    ["Luna Wolves", "<p>la seconda volta</p>"],
    ["  ", "<p>vuota</p>"],
  ];
  // tante voci per molti pezzi di dictzip, e una che ne scavalca uno
  for (let i = 0; i < 3000; i++) voci.push([`Voce ${String(i).padStart(4, "0")}`, `<p>${"testo della voce ".repeat(10 + (i % 7))}${i}</p>`]);
  voci.push(["Lunga", `<p>${"x".repeat(PEZZO + 100)}</p>`]);
  const sd = dizionarioStarDict({ nome: "Prova BC", base: "prova", descrizione: "una\nriga  sola", data: "2026.12.07" });
  for (const [p, h] of voci) sd.voce(p, h);
  for (const s of [["Horus", "Horus Lupercal"], ["Garro", "Garro (Novel)"], ["Niente", "Non esiste"], ["Zed", "Luna Wolves"], ["Horus", "Zed"]]) sd.sinonimo(...s);
  const { file, voci: n, sinonimi } = sd.fine();
  t.eq("i quattro file", Object.keys(file).sort().join(" "), "prova.dict.dz prova.idx prova.ifo prova.syn");

  const ifo = dec.decode(await byte(file["prova.ifo"]));
  const idxB = await byte(file["prova.idx"]);
  const righe = Object.fromEntries(ifo.trim().split("\n").slice(1).map((r) => r.split(/=(.*)/s).slice(0, 2)));
  t.c("la prima riga e' quella di StarDict", ifo.startsWith("StarDict's dict ifo file\nversion=3.0.0\n"));
  t.eq("le voci contate", righe.wordcount, String(n));
  t.eq("una voce ripetuta e una senza nome non contano", n, voci.length - 2);
  t.eq("il peso dell'indice", righe.idxfilesize, String(idxB.length));
  t.eq("la definizione e' HTML", righe.sametypesequence, "h");
  t.eq("gli altri nomi contati", righe.synwordcount, String(sinonimi));
  t.eq("la descrizione su una riga", righe.description, "una riga sola");
  t.eq("e la data", righe.date, "2026.12.07");

  const idx = leggiIndice(idxB);
  t.eq("l'indice ha tutte le voci", idx.length, n);
  let inOrdine = true;
  for (let i = 1; i < idx.length; i++) if (confronta(idx[i - 1].parola, idx[i].parola) >= 0) inOrdine = false;
  t.c("l'indice e' nell'ordine di StarDict", inOrdine);
  t.c("a pari lettere senza maiuscole decide il byte, come StarDict", confronta(utf8("Horus"), utf8("horus")) < 0 && confronta(utf8("horus"), utf8("Horus")) > 0 && confronta(utf8("Horus"), utf8("Horus")) === 0);
  const nomi = idx.map((r) => dec.decode(r.parola));
  t.c("prima senza maiuscole, poi byte per byte: «Horus Lupercal» dopo «horus»", nomi.indexOf("horus") < nomi.indexOf("Horus Lupercal"));
  t.c("«_under» prima di «Zed»: le maiuscole si leggono minuscole (in ASCII «Z» viene prima di «_»)", nomi.indexOf("_under") < nomi.indexOf("Zed"));

  const dz = await byte(file["prova.dict.dz"]);
  const z = apriDictzip(dz);
  t.eq("dictzip versione 1", z.versione, 1);
  t.eq("coi pezzi di dictzip", z.pezzo, PEZZO);
  t.c("piu' di un pezzo", z.misure.length > 2, `${z.misure.length}`);
  t.eq("i pezzi stanno nel file, fino alla coda", z.dati + z.misure.reduce((s, m) => s + m, 0) + 10 + 8 >= dz.length, true);
  const tutto = dec.decode(gunzipSync(Buffer.from(dz)));
  t.eq("ed e' anche un gzip intero, coi controlli", tutto.length > 0, true);

  const definizione = (parola) => {
    const i = cerca(idx, parola);
    return i < 0 ? null : z.leggi(idx[i].posto, idx[i].peso);
  };
  t.eq("una voce", definizione("Luna Wolves"), "<p>La Legione.</p>");
  t.eq("la prima definizione di una voce ripetuta", definizione("Luna Wolves"), "<p>La Legione.</p>");
  t.eq("maiuscole e minuscole sono due voci", definizione("horus"), "<p>minuscolo</p>");
  t.eq("l'accento", definizione("Ångström"), "<p>accento</p>");
  for (const k of [0, 1500, 2999]) t.eq(`la voce ${k}, in un pezzo qualunque`, definizione(`Voce ${String(k).padStart(4, "0")}`), `<p>${"testo della voce ".repeat(10 + (k % 7))}${k}</p>`);
  t.eq("una voce a cavallo di due pezzi", definizione("Lunga"), `<p>${"x".repeat(PEZZO + 100)}</p>`);
  t.eq("una voce che non c'e'", definizione("Niente"), null);

  const syn = leggiIndice(await byte(file["prova.syn"]), true);
  let synOrdine = true;
  for (let i = 1; i < syn.length; i++) if (confronta(syn[i - 1].parola, syn[i].parola) >= 0) synOrdine = false;
  t.c("gli altri nomi in ordine", synOrdine);
  const altro = (nome) => {
    const r = syn.find((s) => dec.decode(s.parola) === nome);
    return r ? nomi[r.n] : null;
  };
  t.eq("un altro nome porta alla sua voce, dopo l'ordine", altro("Horus"), "Horus Lupercal");
  t.eq("anche con le parentesi", altro("Garro"), "Garro (Novel)");
  t.eq("un altro nome di una voce che non c'e' non entra", altro("Niente"), null);
  t.eq("un altro nome uguale a una voce non entra", syn.filter((s) => dec.decode(s.parola) === "Zed").length, 0);
  t.eq("un altro nome ripetuto tiene il primo", syn.filter((s) => dec.decode(s.parola) === "Horus").length, 1);

  // senza altri nomi niente .syn, e un dizionario vuoto si legge lo stesso
  const vuoto = dizionarioStarDict({ nome: "Vuoto", base: "v" }).fine();
  t.eq("senza altri nomi niente .syn", Object.keys(vuoto.file).sort().join(" "), "v.dict.dz v.idx v.ifo");
  t.c("il dictzip vuoto e' un gzip valido", gunzipSync(Buffer.from(await byte(vuoto.file["v.dict.dz"]))).length === 0);
};
