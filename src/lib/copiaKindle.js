// LA COPIA PER IL KINDLE, nel browser (le regole in `fumettiKindle.js`).
// Una tavola alla volta: letta dall'archivio (a fette, anche dal NAS),
// decodificata con `createImageBitmap`, disegnata ritagliata e ridotta su
// una tela col pennello fine e il filtro del grigio, scritta in JPG nello
// zip che cresce voce per voce (`nuovoZip`: il volume intero non sta mai in
// memoria). I bordi si misurano una volta per volume, come nel lettore.
import { apriFumetto, misuraBordi } from "./archivioFumetto.js";
import { bordiDaMisure, tipoImmagine } from "./fumetto.js";
import { nuovoZip } from "./zipScritto.js";
import { pennelloFine } from "./copertina.js";
import { misuraDellaPagina, nomePagina, PAPERWHITE, QUALITA } from "./fumettiKindle.js";

const fermato = () => Object.assign(new Error("fermato"), { fermato: true });
const estensione = (nome) => (/\.([a-z0-9]+)$/i.exec(nome || "")?.[1] || "jpg").toLowerCase();

export async function copiaPerKindle(blob, { onPagina, vivo = () => true, schermo = PAPERWHITE } = {}) {
  const a = await apriFumetto(blob);
  const bordi = bordiDaMisure(await misuraBordi(a).catch(() => []));
  const zip = nuovoZip({ tipo: "application/vnd.comicbook+zip" });
  const tela = document.createElement("canvas");
  for (let i = 0; i < a.pagine.length; i++) {
    if (!vivo()) throw fermato();
    onPagina?.(i + 1, a.pagine.length);
    const byte = new Uint8Array(await a.leggi(i));
    let fatta = null;
    let immagine = null;
    try {
      immagine = await createImageBitmap(new Blob([byte], { type: tipoImmagine(a.pagine[i]) || "image/jpeg" }));
      const m = misuraDellaPagina(immagine.width, immagine.height, bordi, schermo);
      tela.width = m.dw;
      tela.height = m.dh;
      const g = pennelloFine(tela);
      g.filter = "grayscale(1)";
      g.fillStyle = "#fff";
      g.fillRect(0, 0, m.dw, m.dh);
      g.drawImage(immagine, m.sx, m.sy, m.sw, m.sh, 0, 0, m.dw, m.dh);
      const jpg = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", QUALITA));
      if (jpg?.size) fatta = new Uint8Array(await jpg.arrayBuffer());
    } catch {
      /* la tavola resta com'era, al suo posto */
    } finally {
      immagine?.close?.();
    }
    zip.aggiungi(fatta ? nomePagina(i) : nomePagina(i, estensione(a.pagine[i])), fatta || byte);
  }
  tela.width = tela.height = 0;
  a.chiudi?.();
  return zip.chiudi();
}
