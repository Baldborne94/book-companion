import { chiaviAuxPrefisso, getFile } from "./bookStore.js";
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
  // Una volta per dispositivo ricalcola le soglie dalle fonti già in cache.
  const migrazione = "bc.oracolo.fonti.1";
  if (!localStorage.getItem(migrazione)) {
    for (const key of await chiaviAuxPrefisso("schede_")) {
      const k = prefisso + key.slice("schede_".length);
      if (!localStorage.getItem(k)) localStorage.setItem(k, crypto.randomUUID());
    }
    localStorage.setItem(migrazione, "1");
  }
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
// Soglia di riserva quando manca un paragrafo verificabile.
export function dopo(segno, tipo) {
  const s = String(segno || "");
  if (tipo === "pdf" && /^[1-9]\d{0,5}$/.test(s)) return Number(s) + 1;
  const m = tipo === "epub" && s.match(/^epubcfi\(\/\d+\/(\d+)(?:\[[^\]]*\])?!/);
  const n = Number(m?.[1]);
  return n > 0 && n <= 200000 && n % 2 === 0 ? n / 2 + 1 : null;
}

function aliasNelleFonti(dato) {
  return (dato.alias || []).every(alias =>
    dato.passaggi.some(p => p.testo?.toLowerCase().includes(alias.toLowerCase())));
}

export function prepara(dato, libro, tipo, catalogo, stato) {
  const qui = dato?.tappe?.at(-1);
  if (typeof dato?.answer !== "string" || !dato.answer.trim() || !dato.nome || qui?.libro?.id !== libro.id ||
      !dato.passaggi?.length || !valido(libro.documento)) return null;
  const prima = dopo(qui.fino, tipo);
  let ultima = 0;
  if (!prima) return null;
  const volumi = [];
  for (const p of dato.passaggi) {
    const id = p.libro?.id;
    if (id === libro.id) {
      const limite = dopo(p.cfi, tipo);
      if (!limite || limite > prima) return null;
      ultima = Math.max(ultima, limite);
      continue;
    }
    const v = catalogo.find(b => b.id === id);
    if (!v || !valido(v.documento) || !v.saga || v.saga !== libro.saga ||
        v.serie !== libro.serie || !(v.ordine > 0 && v.ordine < libro.ordine) ||
        v.stato !== "read" || stato(id) !== "read") return null;
    if (!volumi.some(b => b.id === id)) volumi.push({ id, documento:v.documento, ordine:v.ordine });
  }
  // I vecchi alias possono provenire da parti del capitolo non citate.
  const aliasSicuri = aliasNelleFonti(dato);
  const soglia = aliasSicuri && ultima ? ultima : prima;
  return { nome:dato.nome, testo:dato.answer, prima:soglia, tipo, volumi };
}

// Il CFI identifica la menzione, ma al modello arriva anche il resto del
// paragrafo. Verifica il testo e conta soltanto i p diretti del body, come
// negli XPointer di KOReader. Altri layout mantengono il limite di sezione.
export function fineFonti(doc, passaggi, risolvi) {
  const paragrafi = Array.from(doc.body.children).filter(el => el.localName === "p");
  let ultimo = 0;
  for (const p of passaggi) {
    const nodo = risolvi(p.cfi);
    const el = (nodo?.parentElement || nodo)?.closest("p");
    const numero = paragrafi.indexOf(el) + 1;
    const testo = p.testo?.replace(/^…|…$/g,"").trim();
    if (!numero || !testo || !el.textContent.replace(/\s+/g," ").includes(testo)) return null;
    ultimo = Math.max(ultimo, numero);
  }
  return ultimo || null;
}

async function precisa(voce, dato, id, apri) {
  const fonti = dato.passaggi.filter(p => p.libro.id === id && dopo(p.cfi,"epub") === voce.prima);
  if (!fonti.length || !aliasNelleFonti(dato)) return;
  const { eb, CFI } = await apri();
  const item = eb.spine.get(voce.prima-2);
  if (!item || item.index !== voce.prima-2) return;
  try {
    await item.load(eb.load.bind(eb));
    const fine = fineFonti(item.document, fonti, cfi => {
      if (eb.spine.get(cfi) !== item) return null;
      return new CFI(cfi).toRange(item.document)?.startContainer;
    });
    if (fine) voce.ultimoParagrafo = fine;
  } finally { item.unload(); }
}

async function leggi(url) {
  const r = await fetch(url, {cache:"no-store", signal:AbortSignal.timeout(12000)});
  if (r.status === 404) return null;
  if (!r.ok) throw Error();
  return r.json();
}

async function trasferisci(id, stato, conferma) {
  const voci = await leggiSchede(id);
  if (!voci.length) {
    conferma();
    return "Nessuna scheda salvata su questo dispositivo.";
  }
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
  let epub;
  async function apri() {
    const { default: ePub } = await import("epubjs");
    if (!epub) epub = ePub(await (await getFile(id)).arrayBuffer());
    await epub.ready;
    return { eb:epub, CFI:ePub.CFI };
  }
  try {
    for (const { dato } of voci) {
      const voce = prepara(dato, libro, tipo, libri, stato);
      if (!voce || !(await Promise.all(voce.volumi.map(verifica))).every(Boolean)) continue;
      if (tipo === "epub") await precisa(voce, dato, id, apri).catch(() => {});
      n++;
      if (a.schede.some(v => JSON.stringify(v) === JSON.stringify(voce))) continue;
      a.schede = a.schede.filter(v => v.nome !== voce.nome || v.testo !== voce.testo);
      a.schede.push(voce);
      nuove++;
    }
  } finally { epub?.destroy(); }
  if (nuove) {
    const body = JSON.stringify(a);
    if (new Blob([body]).size > 1900000) return "Archivio pieno. Schede precedenti conservate.";
    const r = await fetch(url, {method:"PUT", body, signal:AbortSignal.timeout(15000)});
    if (!r.ok || JSON.stringify(await leggi(url)) !== body) throw Error();
  }
  if (n === voci.length) conferma();
  return "Schede sul NAS: "+n+" di "+voci.length+". Le schede non verificabili restano sul dispositivo.";
}

// Le fonti esterne richiedono il controllo di stato ed edizione nel catalogo.
export function profiloLocale(archivio, id, doc, nome, segno, verificati = new Set()) {
  if (!archivio) return null;
  if (!valido(doc) || archivio.id !== id || archivio.documento !== doc ||
      archivio.versione !== 1 || !Array.isArray(archivio.schede)) throw Error();
  const normal = s => s.normalize().toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").trim();
  const cerca = normal(nome);
  if (!cerca) return null;
  let migliore, trovato = false;
  for (const c of archivio.schede) {
    if (c?.azione !== "profilo" || c.revisione !== 2 ||
        ![c.nome,...(Array.isArray(c.alias) ? c.alias : [])].some(n => typeof n === "string" && normal(n) === cerca)) continue;
    trovato = true;
    const qui = dopo(segno,c.tipo);
    if (!qui || !Number.isInteger(c.prima) || c.prima < 2 || qui-1 < c.prima ||
        !Array.isArray(c.volumi) || (c.volumi.length && !verificati.has(c)) || typeof c.testo !== "string" || !c.testo.trim()) continue;
    if (!migliore || c.prima >= migliore.prima) migliore = c;
  }
  if (migliore) return {answer:migliore.testo};
  return trovato ? {error:"posizioneKindle"} : null;
}

export async function dalKindle(id, nome, segno) {
  if (!sulServerLocale()) return null;
  const blob = await getFile(id);
  if (!blob) throw Error();
  const doc = await improntaDelFile(blob);
  const [a, profili] = await Promise.all(["oracolo-", "profili-"].map(p => leggi(base+p+doc+".json")));
  let locale = profiloLocale(profili,id,doc,nome,segno);
  if (profili?.schede?.some(c=>c?.volumi?.length)) {
    const { ammessi } = await import("./dalKindle.js");
    const catalogo = await leggi(base+"bookcompanion.json");
    const verificati = ammessi(profili,id,doc,catalogo?.libri||[]);
    const conFonti = profiloLocale(profili,id,doc,nome,segno,new Set(verificati));
    if(conFonti?.answer) locale=conFonti;
  }
  if (!a) return locale;
  if (a.id !== id || a.documento !== doc || a.versione !== 1) throw Error();
  const normal = s => s.normalize().toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").replace(/^[ .,!?;:«»"]+|[ .,!?;:«»"]+$/g,"");
  const c = a.schede.find(v => v.azione === "chi" && normal(v.nome) === normal(nome));
  if (!c) return locale;
  const qui = dopo(segno,c.tipo);
  if (!qui || !Number.isInteger(c.prima) || c.prima < 2 || qui-1 < c.prima ||
      c.volumi?.length !== 0 || typeof c.testo !== "string") return locale || {error:"posizioneKindle"};
  return {answer:c.testo};
}
