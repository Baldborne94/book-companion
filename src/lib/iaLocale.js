import { frammentoDi, paginaDa } from "./kosync.js";

const base = "/libri/book-companion/_Kindle/";
export const sulServerLocale = () => globalThis.location?.hostname?.endsWith(".ts.net");
const chiave = id => "bc.ia2." + id;

export function richiesta(v, r) {
  if (!v || v.stato !== "reading" || !r || v.documento !== r.documento ||
      !/^[a-f0-9]{32}$/.test(v.documento)) return null;
  const tipo = v.percorso?.split(".").pop().toLowerCase();
  const prima = tipo === "epub" ? frammentoDi(r.progresso) : ["pdf","cbz"].includes(tipo) && /^\d+$/.test(String(r.progresso)) ? paginaDa(r.progresso) : null;
  if (!Number.isSafeInteger(prima) || prima < 1 || prima > 100000) return null;
  const m = tipo === "epub" && String(r.progresso).match(/^\/body\/DocFragment\[(\d+)\]\/body\/p\[(\d+)\](?:\/|$)/);
  const paragrafo = Number(m?.[2]);
  if (prima === 1 && !(Number.isSafeInteger(paragrafo) && paragrafo > 1)) return null;
  return { id: v.id, documento: v.documento, tipo, prima,
    ...(Number.isSafeInteger(paragrafo) && paragrafo > 1 ? {paragrafo} : {}) };
}

async function json(url) {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("Non disponibile");
  return r.json();
}

let ultimoCatalogo;
let scade = 0;
export async function accodaIA(righe, libri, lettura, stato, attesa) {
  if (!sulServerLocale() || !righe.length) return;
  if (Date.now() >= scade) {
    ultimoCatalogo = await json(base + "bookcompanion.json");
    scade = Date.now() + 60000;
  }
  const catalogo = ultimoCatalogo.libri;
  const perDoc = new Map(righe.map(r => [r.documento, r]));
  for (const v of catalogo) {
    if (!libri.has(v.id) || stato(v.id) !== "reading" || attesa[v.id]) continue;
    const r = perDoc.get(v.documento);
    const q = richiesta(v, r);
    const key = chiave(v.id);
    if (!q || lettura(v.id) > Math.max(Number(r.modifica_ms)||0, Number(r.ora)*1000+999)) {
      localStorage.removeItem(key);
      continue;
    }
    const meta = JSON.stringify({ ...q, lettura: lettura(v.id), posizione: 3 });
    if (localStorage.getItem(key) === meta) continue;
    const res = await fetch(base + "ia-coda/" + q.documento + ".json", {
      method: "PUT", body: JSON.stringify(q), signal: AbortSignal.timeout(10000)
    });
    if (res.ok) localStorage.setItem(key, meta);
  }
}

export function protetto(a, q, libri, letto) {
  const v = libri.find(b => b.id === q.id && b.documento === q.documento);
  const r = a?.richiesta;
  if (!q || !r || !Array.isArray(a.volumi) || !Number.isSafeInteger(q.prima) || !Number.isSafeInteger(r.prima) ||
      v?.stato !== "reading" || a?.versione !== 1 || r?.id !== q.id ||
      r.documento !== q.documento || r.tipo !== q.tipo || !(r.prima >= 1 && r.prima <= q.prima) ||
      (r.prima === 1 && !(r.tipo === "epub" && r.paragrafo > 1))) return null;
  if (r.prima === q.prima && r.paragrafo && !(q.paragrafo >= r.paragrafo)) return null;
  const volumi = a.volumi.filter(p => libri.some(b => b.id === p.id && b.id !== v.id &&
    b.documento === p.documento && b.stato === "read" && letto(b.id) &&
    b.saga && b.saga === v.saga && b.serie === v.serie && b.ordine === p.ordine &&
    b.ordine > 0 && b.ordine < v.ordine));
  const risultato = { ...a, volumi };
  if ((!volumi.length && !a.tris) || volumi.length !== a.volumi.length) delete risultato.sintesiSaga;
  return risultato;
}

export async function chiediOpus(id, lettura) {
  const pos = JSON.parse(localStorage.getItem(chiave(id)));
  if (!pos || pos.id !== id || pos.posizione !== 3 || pos.lettura !== lettura(id) || !/^[a-f0-9]{32}$/.test(pos.documento)) throw new Error();
  const { documento, tipo, prima, paragrafo } = pos;
  const nonce = crypto.randomUUID();
  const res = await fetch(base+"opus-coda/"+documento+".json", {
    method:"PUT", body:JSON.stringify({ nonce, tris:true, q:{id,documento,tipo,prima,paragrafo} })
  });
  if (!res.ok) throw new Error();
  localStorage.setItem("bc.opus."+id, nonce);
}

export async function statoOpus(id) {
  const q = JSON.parse(localStorage.getItem(chiave(id)));
  if (!q || !/^[a-f0-9]{32}$/.test(q.documento)) return null;
  const s = await json(base+"opus/"+q.documento+".status.json");
  return s.nonce === localStorage.getItem("bc.opus."+id) ? s.messaggio : null;
}

export async function caricaIA(id, lettura, stato, opus=false) {
  const q = JSON.parse(localStorage.getItem(chiave(id)));
  if (!q || q.id !== id || !/^[a-f0-9]{32}$/.test(q.documento) || q.lettura !== lettura(id)) return null;
  const [a, s] = await Promise.all([json(base+(opus ? "opus/" : "ia/")+q.documento+".json"), json(base+"bookcompanion.json")]);
  if (JSON.stringify(q) !== localStorage.getItem(chiave(id)) || lettura(id) !== q.lettura || stato(id) !== "reading") return null;
  return protetto(a, q, s.libri, k => stato(k) === "read");
}

export async function costiOpus() {
  async function carica(nome, iniziale) {
    const res = await fetch(base+"opus/"+nome+".json", {cache:"no-store", signal:AbortSignal.timeout(10000)});
    if (res.status === 404) return iniziale;
    if (!res.ok) throw new Error();
    return res.json();
  }
  const [righe, {centesimi}] = await Promise.all([carica("storico", []), carica("limite", {centesimi:500})]);
  if (!Array.isArray(righe) || !Number.isInteger(centesimi)) throw new Error();
  return {righe, centesimi};
}

export function totaleOpus(righe, mese) {
  return righe.filter(r => r.data.startsWith(mese)).reduce((s,r) => s+r.micro,0);
}

export async function salvaLimiteOpus(centesimi) {
  if (!Number.isInteger(centesimi) || centesimi < 0 || centesimi > 100000) throw new Error();
  const res = await fetch(base+"opus/limite.json", {
    method:"PUT", body:JSON.stringify({centesimi}), signal:AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error();
}
