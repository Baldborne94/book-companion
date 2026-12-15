import { getFile } from "./bookStore.js";
import { apriZip } from "./zipAFette.js";
import { dir, risolvi } from "./percorsi.js";
import { indirizzoNas, sulNas, prendiDalNas } from "./nas.js";

async function verificaEpub(file, signal) {
  const zip = await apriZip(file);
  async function xml(nome) {
    const testo = new TextDecoder().decode(await zip.leggi(nome));
    const doc = new DOMParser().parseFromString(testo, "application/xml");
    if (doc.querySelector("parsererror")) throw Error("XML illeggibile in " + nome);
    return doc;
  }
  const contenitore = await xml("META-INF/container.xml");
  const opf = contenitore.querySelector("rootfile")?.getAttribute("full-path");
  if (!opf) throw Error("Percorso OPF mancante");
  const doc = await xml(opf);
  const risorse = new Map([...doc.querySelectorAll("manifest > item")].map(el => [el.id, el.getAttribute("href")]));
  const capitoli = doc.querySelectorAll("spine > itemref");
  if (!capitoli.length) throw Error("Nessun capitolo indicato");
  for (const voce of capitoli) {
    signal.throwIfAborted();
    const href = risorse.get(voce.getAttribute("idref"));
    if (!href) throw Error("Capitolo assente dal manifest");
    const nome = decodeURIComponent(risolvi(dir(opf), href));
    if (!(await zip.leggi(nome)).length) throw Error("Capitolo vuoto: " + nome);
  }
}

export async function verificaLibro(b, disco, remoto, signal) {
  if (b.fileType === "nessuno") return "Scheda senza file";
  let file;
  try { file = await getFile(b.id); }
  catch { return "Archivio locale non accessibile"; }
  if (!file) {
    const voce = sulNas(b.id);
    if (!voce) {
      if (disco?.has(b.id)) return "Copia su disco da verificare";
      if (b.fileTolto) return "Copia locale rimossa";
      return "File assente qui, verifica le copie esterne";
    }
    const base = indirizzoNas();
    if (!remoto || !base) return "Copia NAS da verificare";
    try { file = await prendiDalNas(base, voce, { segnale: signal }); }
    catch (e) { return e.motivo === "manca" ? "File mancante sul NAS" : "Copia NAS non accessibile"; }
  }
  if (!file.size) return "File vuoto";
  try {
    if (b.fileType === "epub") await verificaEpub(file, signal);
    else if (b.fileType === "pdf") {
      const { apriPdfDa, chiudiPdf } = await import("./pdfThumb.js");
      const pdf = await apriPdfDa(file);
      try {
        if (!pdf.numPages) return "PDF senza pagine";
        for (let i = 1; i <= pdf.numPages; i++) {
          signal.throwIfAborted();
          const pagina = await pdf.getPage(i);
          pagina.cleanup();
        }
      } finally { await chiudiPdf(pdf); }
    } else return "Formato non verificato";
    return null;
  } catch (e) {
    signal.throwIfAborted();
    return e.name === "PasswordException" ? "PDF protetto" : "Errore di lettura: " + e.message;
  }
}
