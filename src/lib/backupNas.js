import { nasDelPosto, casaSulNas, caricaSulNas, urlNas } from "./nas.js";
import { indiceSoloSchede } from "./exportLibrary.js";
import { dispositivo } from "./tempo.js";
import { COPIE } from "./copiaDisco.js";

export const EVENTO_COPIA = "bc:copia-automatica";
const chiave = "bc_backup_nas";
export function statoBackup() {
  try { return JSON.parse(localStorage.getItem(chiave)) || {}; }
  catch { return {}; }
}

export async function scriviBackup({ base, indice, nome, chiedi = fetch }) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("biblioteca.json", JSON.stringify(indice));
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  const casa = await casaSulNas(base, { chiedi });
  const pezzi = [...casa.pezzi, COPIE, "automatiche", nome];
  await caricaSulNas(base, pezzi, blob, { chiedi });
  const r = await chiedi(urlNas(base, pezzi), { cache: "no-store" });
  if (!r.ok) throw Error("Rilettura non riuscita");
  const a = new Uint8Array(await blob.arrayBuffer());
  const b = new Uint8Array(await r.arrayBuffer());
  if (a.length !== b.length || !a.every((byte, i) => byte === b[i])) throw Error("Copia incompleta");
  return pezzi.slice(casa.pezzi.length).join("/");
}

let occupato = false;
export async function backupNas(uid) {
  const base = nasDelPosto();
  if (!uid || !base || new URL(base).origin !== location.origin || occupato) return;
  const id = dispositivo();
  if (!id || !/^[a-z0-9-]+$/i.test(id)) return;
  const ora = new Date();
  const giorno = ora.toISOString().slice(0, 10);
  const prima = statoBackup();
  if (!/^[a-z0-9-]+$/i.test(uid)) return;
  const nome = "biblioteca-" + giorno + "-" + uid + "-" + id + ".zip";
  if (prima.nome === nome && prima.uid === uid && !prima.errore) return;
  if (prima.errore && Date.now() - prima.tentativo < 60000) return;
  occupato = true;
  try {
    const indice = indiceSoloSchede(ora);
    if (!indice.books.length) return;
    const percorso = await scriviBackup({ base, indice, nome });
    localStorage.setItem(chiave, JSON.stringify({ nome, uid, percorso, ora: Date.now(), libri: indice.books.length }));
  } catch {
    localStorage.setItem(chiave, JSON.stringify({ ...prima, errore: true, tentativo: Date.now() }));
  } finally {
    occupato = false;
    window.dispatchEvent(new Event(EVENTO_COPIA));
  }
}
