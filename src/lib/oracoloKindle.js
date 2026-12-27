import { getFile } from "./bookStore.js";
import { leggiSchede } from "./schedeCache.js";
import { improntaDelFile } from "./kosync.js";

import { sulServerLocale } from "./iaLocale.js";

const prefisso = "bc.oracolo.invio.";
const attivi = new Map();

// Una nuova scheda può arrivare durante un PUT. Cancella solo la revisione inviata.
export function accodaSchede(id, stato) {
  if (!sulServerLocale()) return;
  localStorage.setItem(prefisso + id, crypto.randomUUID());
  return inviaSchede(id, stato).catch(() => {});
}

export async function riprovaSchede(stato) {
  if (!sulServerLocale()) return;
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith(prefisso)) await inviaSchede(k.slice(prefisso.length), stato).catch(() => {});
  }
}

export function inviaSchede(id, stato) {
  if (attivi.has(id)) return attivi.get(id);
  const k = prefisso + id;
  const invio = (async () => {
    let revisione, esito;
    do {
      revisione = localStorage.getItem(k);
      esito = await trasferisci(id, stato, () => {
        if (revisione && localStorage.getItem(k) === revisione) localStorage.removeItem(k);
      });
    } while (localStorage.getItem(k) && localStorage.getItem(k) !== revisione);
    return esito;
  })().finally(() => attivi.delete(id));
  attivi.set(id, invio);
  return invio;
}

const base = "/libri/book-companion/_Kindle/";
const valido = doc => /^[a-f0-9]{32}$/.test(doc);

// L'Oracolo usa il paragrafo intero, anche quando il CFI cade a metà.
// Attendere la sezione successiva evita di esporne la fine su KOReader.
export function dopo(segno, tipo) {
  const s = String(segno || "");
  if (tipo === "pdf" && /^[1-9]\d{0,5}$/.test(s)) return Number(s) + 1;
  const m = tipo === "epub" && s.match(/^epubcfi\(\/\d+\/(\d+)(?:\[[^\]]*\])?!/);
  const n = Number(m?.[1]);
  return n > 0 && n <= 200000 && n % 2 === 0 ? n / 2 + 1 : null;
}

export function prepara(dato, libro, tipo, catalogo, stato) {
  const qui = dato?.tappe?.at(-1);
  if (typeof dato?.answer !== "string" || !dato.answer.trim() || !dato.nome || qui?.libro?.id !== libro.id ||
      !dato.passaggi?.length || !valido(libro.documento)) return null;
  const prima = dopo(qui.fino, tipo);
  if (!prima) return null;
  const volumi = [];
  for (const p of dato.passaggi) {
    const id = p.libro?.id;
    if (id === libro.id) {
      const limite = dopo(p.cfi, tipo);
      if (!limite || limite > prima) return null;
      continue;
    }
    const v = catalogo.find(b => b.id === id);
    if (!v || !valido(v.documento) || !v.saga || v.saga !== libro.saga ||
        v.serie !== libro.serie || !(v.ordine > 0 && v.ordine < libro.ordine) ||
        v.stato !== "read" || stato(id) !== "read") return null;
    if (!volumi.some(b => b.id === id)) volumi.push({ id, documento:v.documento, ordine:v.ordine });
  }
  return { nome:dato.nome, testo:dato.answer, prima, tipo, volumi };
}

async function leggi(url) {
  const r = await fetch(url, {cache:"no-store", signal:AbortSignal.timeout(12000)});
  if (r.status === 404) return null;
  if (!r.ok) throw Error();
  return r.json();
}

async function trasferisci(id, stato, conferma) {
  const voci = await leggiSchede(id);
  if (!voci.length) return "Nessuna scheda salvata su questo dispositivo.";
  const { libri } = await leggi(base+"bookcompanion.json");
  const libro = libri.find(v => v.id === id);
  const tipo = libro?.percorso?.split(".").pop().toLowerCase();
  const verificati = new Map();
  async function verifica(v) {
    if (!verificati.has(v.id)) {
      const blob = await getFile(v.id);
      verificati.set(v.id, blob && await improntaDelFile(blob));
    }
    return valido(v.documento) && verificati.get(v.id) === v.documento;
  }
  if (!libro || !await verifica(libro)) return "Edizione non verificabile. Controlla la copia locale e il catalogo.";
  const { documento } = libro;
  const url = base+"schede-"+documento+".json";
  const a = await leggi(url) ?? { versione:1, id, documento, schede:[] };
  if (a.versione !== 1 || a.documento !== documento || a.id !== id || !Array.isArray(a.schede)) throw Error();
  let n = 0, nuove = 0;
  for (const { dato } of voci) {
    const voce = prepara(dato, libro, tipo, libri, stato);
    if (!voce || !(await Promise.all(voce.volumi.map(verifica))).every(Boolean)) continue;
    n++;
    if (a.schede.some(v => JSON.stringify(v) === JSON.stringify(voce))) continue;
    a.schede.push(voce);
    nuove++;
  }
  if (nuove) {
    const body = JSON.stringify(a);
    if (new Blob([body]).size > 1900000) return "Archivio pieno. Schede precedenti conservate.";
    const r = await fetch(url, {method:"PUT", body, signal:AbortSignal.timeout(15000)});
    if (!r.ok || JSON.stringify(await leggi(url)) !== body) throw Error();
  }
  if (n === voci.length) conferma();
  return "Schede sul NAS: "+n+" di "+voci.length+". Le schede non verificabili restano sul dispositivo.";
}
