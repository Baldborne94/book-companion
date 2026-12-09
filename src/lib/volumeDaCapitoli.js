// UN VOLUME SCRITTO DAI SUOI CAPITOLI, nel browser (le regole in
// `capitoliInVolumi.js`). I capitoli in fila, ognuno com'e' arrivato: di un
// PDF le pagine che sono un JPG escono com'erano e le altre si disegnano
// (`pdfInCbz.js`); un CBZ o un CBR da' le sue pagine com'erano, senza
// ricomprimerle. Lo zip cresce voce per voce
// (`nuovoZip`): il volume intero non sta mai in memoria, e un capitolo si
// apre e si chiude prima del prossimo. In coda la scheda (`ComicInfo.xml`)
// con serie, numero e il verso dei manga, che l'import legge.
import { apriPagineDelPdf } from "./pdfInCbz.js";
import { apriFumetto } from "./archivioFumetto.js";
import { cheArchivio } from "./fumetto.js";
import { nuovoZip } from "./zipScritto.js";
import { comicInfo, nomeDelVolume } from "./capitoliInVolumi.js";

const fermato = () => Object.assign(new Error("fermato"), { fermato: true });
const estensione = (nome) => (/\.([a-z0-9]+)$/i.exec(nome || "")?.[1] || "jpg").toLowerCase();
const nomePagina = (n, ext) => `${String(n).padStart(4, "0")}.${ext}`;

// le pagine di un capitolo in PDF: i JPG com'erano dove si puo', le altre
// disegnate (`pdfInCbz.js`)
async function paginePdf(file, aggiungi, { vivo }) {
  const pdf = await apriPagineDelPdf(file);
  try {
    for (let p = 1; p <= pdf.totale; p++) {
      if (!vivo()) throw fermato();
      aggiungi("jpg", pdf.grezze?.[p - 1] || (await pdf.disegna(p)));
    }
  } finally {
    pdf.chiudi();
  }
}

async function pagineArchivio(file, aggiungi, { vivo }) {
  const a = await apriFumetto(file);
  try {
    for (let i = 0; i < a.pagine.length; i++) {
      if (!vivo()) throw fermato();
      aggiungi(estensione(a.pagine[i]), new Uint8Array(await a.leggi(i)));
    }
  } finally {
    a.chiudi?.();
  }
}

// `voce`: { serie, volume, da, a, capitoli: [{ file, capitolo }] } in ordine
export async function volumeDaCapitoli(voce, { manga = true, onCapitolo, vivo = () => true } = {}) {
  const zip = nuovoZip({ tipo: "application/vnd.comicbook+zip" });
  let n = 0;
  const aggiungi = (ext, byte) => zip.aggiungi(nomePagina(++n, ext), byte);
  for (const [i, c] of voce.capitoli.entries()) {
    if (!vivo()) throw fermato();
    onCapitolo?.(i, voce.capitoli.length, c.capitolo);
    const { formato } = cheArchivio(new Uint8Array(await c.file.slice(0, 8).arrayBuffer()));
    const prima = n;
    if (formato === "pdf") await paginePdf(c.file, aggiungi, { vivo });
    else if (formato === "cbz" || formato === "cbr") await pagineArchivio(c.file, aggiungi, { vivo });
    else throw new Error(`il capitolo ${c.capitolo} non è un PDF né un fumetto`);
    if (n === prima) throw new Error(`il capitolo ${c.capitolo} non ha pagine`);
  }
  zip.aggiungi("ComicInfo.xml", new TextEncoder().encode(comicInfo({ ...voce, pagine: n, manga })));
  return new File([zip.chiudi()], `${nomeDelVolume(voce.serie, voce.volume)}.cbz`, { type: "application/vnd.comicbook+zip" });
}
