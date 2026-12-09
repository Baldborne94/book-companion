// UN PDF DI FUMETTI DIVENTA CBZ, nel browser (le regole e il CBZ in
// `pdfImmagini.js`). La pagina che e' un JPG solo esce coi suoi byte; le
// altre (testo sopra, un PNG, un disegno) le disegna pdf.js e diventano JPG
// alla misura delle immagini che hanno, mai oltre `LATO_MAX`. Lo stesso
// giro vale per i capitoli in PDF (`volumeDaCapitoli.js`).
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { loadPdf, chiudiPdf } from "./pdfThumb.js";
import { jpegDellePagine, cbzDalPdf } from "./pdfImmagini.js";

export const LATO_MAX = 2400;
// senza immagini dentro (un PDF disegnato), la larghezza di una scansione
const SENZA_MISURA = 1600;
const QUALITA = 0.9;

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

async function disegnaPagina(pdf, p, tela) {
  const pagina = await pdf.getPage(p);
  try {
    const viewport = pagina.getViewport({
      scale: await scalaDellaPagina(pagina),
    });
    tela.width = Math.round(viewport.width);
    tela.height = Math.round(viewport.height);
    const g = tela.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, tela.width, tela.height);
    await pagina.render({ canvasContext: g, viewport }).promise;
    const jpg = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", QUALITA));
    if (!jpg?.size) throw new Error(`la pagina ${p} non si è lasciata disegnare`);
    return new Uint8Array(await jpg.arrayBuffer());
  } finally {
    pagina.cleanup?.();
  }
}

// Le pagine di un PDF aperto: quante sono, i JPG com'erano (`grezze`, una
// voce per pagina o `null`), e chi disegna le altre. Le pagine le conta
// pdf.js: se la lettura a mano ne trova un numero diverso non vale niente.
export async function apriPagineDelPdf(file) {
  const byte = new Uint8Array(await file.arrayBuffer());
  let grezze = await jpegDellePagine(byte);
  // a pdf.js una copia: il suo worker si prende il buffer che riceve
  const pdf = await loadPdf(byte.slice());
  if (grezze && grezze.length !== pdf.numPages) grezze = null;
  const tela = document.createElement("canvas");
  return {
    totale: pdf.numPages,
    grezze,
    disegna: (p) => disegnaPagina(pdf, p, tela),
    chiudi() {
      tela.width = tela.height = 0;
      chiudiPdf(pdf);
    },
  };
}

// Torna { cbz, intatte, disegnate }
export async function pdfInCbz(file, { manga = false, onProgress, vivo } = {}) {
  const pagine = await apriPagineDelPdf(file);
  try {
    return await cbzDalPdf({ ...pagine, manga, onProgress, vivo });
  } finally {
    pagine.chiudi();
  }
}
