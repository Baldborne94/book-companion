// UN VOLUME SCRITTO DAI SUOI CAPITOLI, nel browser (le regole in
// `capitoliInVolumi.js`). I capitoli in fila, ognuno com'e' arrivato: un
// PDF si disegna pagina per pagina con pdf.js e diventa JPG (alla misura
// delle sue immagini, mai oltre `LATO_MAX`); un CBZ o un CBR da' le sue
// pagine com'erano, senza ricomprimerle. Lo zip cresce voce per voce
// (`nuovoZip`): il volume intero non sta mai in memoria, e un capitolo si
// apre e si chiude prima del prossimo. In coda la scheda (`ComicInfo.xml`)
// con serie, numero e il verso dei manga, che l'import legge.
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { loadPdf, chiudiPdf } from "./pdfThumb.js";
import { apriFumetto } from "./archivioFumetto.js";
import { cheArchivio } from "./fumetto.js";
import { nuovoZip } from "./zipScritto.js";
import { comicInfo, nomeDelVolume } from "./capitoliInVolumi.js";

export const LATO_MAX = 2400;
// senza immagini dentro (un PDF disegnato), la larghezza di una scansione
const SENZA_MISURA = 1600;
const QUALITA = 0.9;

const fermato = () => Object.assign(new Error("fermato"), { fermato: true });
const estensione = (nome) => (/\.([a-z0-9]+)$/i.exec(nome || "")?.[1] || "jpg").toLowerCase();
const nomePagina = (n, ext) => `${String(n).padStart(4, "0")}.${ext}`;

// la scala che disegna la pagina alla misura dell'immagine piu' larga che ha
async function scalaDellaPagina(pagina) {
  const base = pagina.getViewport({ scale: 1 });
  let larga = 0;
  try {
    const ops = await pagina.getOperatorList();
    for (let i = 0; i < ops.fnArray.length; i++) {
      if (ops.fnArray[i] === OPS.paintImageXObject || ops.fnArray[i] === OPS.paintInlineImageXObject) {
        const a = ops.argsArray[i];
        const w = Number(a?.[1] ?? a?.[0]?.width) || 0;
        if (w > larga) larga = w;
      }
    }
  } catch {
    /* senza l'elenco si disegna alla misura di una scansione */
  }
  const voluta = Math.min(LATO_MAX, Math.max(base.width, larga || SENZA_MISURA));
  return voluta / base.width;
}

async function paginePdf(file, aggiungi, { vivo, tela }) {
  const pdf = await loadPdf(await file.arrayBuffer());
  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      if (!vivo()) throw fermato();
      const pagina = await pdf.getPage(p);
      try {
        const viewport = pagina.getViewport({ scale: await scalaDellaPagina(pagina) });
        tela.width = Math.round(viewport.width);
        tela.height = Math.round(viewport.height);
        const g = tela.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, tela.width, tela.height);
        await pagina.render({ canvasContext: g, viewport }).promise;
        const jpg = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", QUALITA));
        if (!jpg?.size) throw new Error(`la pagina ${p} non si è lasciata disegnare`);
        aggiungi("jpg", new Uint8Array(await jpg.arrayBuffer()));
      } finally {
        pagina.cleanup?.();
      }
    }
  } finally {
    chiudiPdf(pdf);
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
  const tela = document.createElement("canvas");
  let n = 0;
  const aggiungi = (ext, byte) => zip.aggiungi(nomePagina(++n, ext), byte);
  try {
    for (const [i, c] of voce.capitoli.entries()) {
      if (!vivo()) throw fermato();
      onCapitolo?.(i, voce.capitoli.length, c.capitolo);
      const { formato } = cheArchivio(new Uint8Array(await c.file.slice(0, 8).arrayBuffer()));
      const prima = n;
      if (formato === "pdf") await paginePdf(c.file, aggiungi, { vivo, tela });
      else if (formato === "cbz" || formato === "cbr") await pagineArchivio(c.file, aggiungi, { vivo });
      else throw new Error(`il capitolo ${c.capitolo} non è un PDF né un fumetto`);
      if (n === prima) throw new Error(`il capitolo ${c.capitolo} non ha pagine`);
    }
  } finally {
    tela.width = tela.height = 0;
  }
  zip.aggiungi("ComicInfo.xml", new TextEncoder().encode(comicInfo({ ...voce, pagine: n, manga })));
  return new File([zip.chiudi()], `${nomeDelVolume(voce.serie, voce.volume)}.cbz`, { type: "application/vnd.comicbook+zip" });
}
