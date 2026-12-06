// I PUNTI GIA' IN CORSO, AL KINDLE UNA VOLTA (chiesto dal lettore: «punti
// gia' in corso al Kindle»). Il punto dell'app va al Kindle solo dopo una
// mossa nel lettore (`lib/puntoFermo.js`): un libro che stavi leggendo prima
// di collegare il Kindle non ci arrivava finche' non lo riaprivi e voltavi.
// Una volta per libro, su ogni dispositivo che guarda il NAS: i libri «in
// lettura» col loro punto si mettono in fila (`segnaPerKoreader`) con l'ORA
// DELLA LETTURA, mai con quella di adesso, cosi' un punto del Kindle piu'
// nuovo vince come sempre (`righeDaMandare`). Negli ePub il punto e' un
// xpointer, e serve il file qui: il capitolo si apre con epub.js, senza
// disegnarlo. Un libro che non si traduce non si riprova a ogni avvio.
import { segnaPerKoreader, daMandare, paginaDa, xpointerDaCfi, improntaDelFile } from "./kosync.js";

export const CHIAVE = "bc_kosync_in_corso";
const FORMATI = new Set(["epub", "pdf", "cbz", "cbr"]);

export function giaFatti(st = globalThis.localStorage) {
  try {
    const v = JSON.parse(st.getItem(CHIAVE));
    return new Set(Array.isArray(v) ? v : []);
  } catch {
    return new Set();
  }
}
const segnaFatti = (fatti, st) => {
  try {
    st.setItem(CHIAVE, JSON.stringify([...fatti]));
  } catch {
    /* si rifa' la prossima volta */
  }
};

// i libri da mettere in fila: in lettura, col punto, non gia' in fila, non
// gia' fatti; un ePub solo col file qui
export function daPreparare(libri, { stato, cfi, qui, attesa = {}, fatti = new Set() }) {
  return (libri || []).filter((b) => b?.id && FORMATI.has(b.fileType) && stato(b.id) === "reading" && cfi(b.id) && !attesa[b.id] && !fatti.has(b.id) && (b.fileType !== "epub" || qui(b.id)));
}

// l'xpointer di un CFI sul file: il capitolo caricato, mai disegnato; e la
// forma sul file di prima, se questo e' ricucito (come il lettore)
export async function xpointerDelFile(blob, cfi) {
  const [{ default: ePub }, { cucitureDi }] = await Promise.all([import("epubjs"), import("./unisciEpub.js")]);
  const eb = ePub(await blob.arrayBuffer());
  try {
    await eb.ready;
    const sezione = eb.spine.get(cfi);
    if (!sezione) return null;
    await sezione.load(eb.load.bind(eb));
    const xp = xpointerDaCfi(eb, cfi, ePub.CFI);
    if (!xp) return null;
    const [impronta, mappa] = await Promise.all([improntaDelFile(blob), cucitureDi(blob).catch(() => null)]);
    const originale = mappa ? xpointerDaCfi(eb, cfi, ePub.CFI, mappa) : null;
    return { xp, originale, impronta };
  } finally {
    eb.destroy?.();
  }
}

// un giro: uno alla volta, `vivo()` per fermarsi. Ritorna quanti punti sono
// andati in fila. Un libro che non si traduce e' fatto lo stesso (il lettore
// lo rimanda alla prossima voltata); uno senza file qui resta da fare
export async function mandaIPuntiInCorso({ libri, stato, cfi, progresso, letturaAt, file, qui, xpDi = xpointerDelFile, st = globalThis.localStorage, vivo = () => true }) {
  const fatti = giaFatti(st);
  let messi = 0;
  for (const b of daPreparare(libri, { stato, cfi, qui, attesa: daMandare(st), fatti })) {
    if (!vivo()) break;
    const punto = cfi(b.id);
    const percentuale = progresso(b.id);
    const ora = letturaAt(b.id) || 0;
    try {
      if (b.fileType === "epub") {
        const blob = await file(b.id);
        if (!blob) continue;
        const t = await xpDi(blob, punto);
        if (t?.xp) {
          segnaPerKoreader(b.id, { progresso: t.xp, percentuale, originale: t.originale, impronta: t.impronta }, st, ora);
          messi++;
        }
      } else if (paginaDa(punto)) {
        segnaPerKoreader(b.id, { progresso: paginaDa(punto), percentuale }, st, ora);
        messi++;
      }
    } catch {
      /* di quel libro: il lettore lo manda alla prossima voltata */
    }
    fatti.add(b.id);
    segnaFatti(fatti, st);
  }
  return messi;
}
