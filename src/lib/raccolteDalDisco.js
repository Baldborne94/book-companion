import { nomeInBiblioteca } from "./sagaBooks.js";

// LE SCHEDE SENZA SAGA PRENDONO QUELLA DELLA LORO CARTELLA, quando il
// lettore lo conferma (`daRaccogliere` di `controllaDisco`: «0 (1)» dentro
// «Manga/BLAME!»). Si scrive solo cio' che manca: una serie o un numero gia'
// scritti a mano restano. La saga prende la grafia che la biblioteca usa gia'
// (`nomeInBiblioteca`), o «BLAME!» e «Blame!» sarebbero due ripiani.
export function raccogliDallaCartella(libri, voci) {
  const per = new Map((voci || []).map((v) => [v.libro.id, v]));
  return (libri || []).map((b) => {
    const v = per.get(b?.id);
    if (!v) return b;
    // la serie dentro un gruppo (`nelSuoGruppo`): il gruppo e' la serie, e la
    // serie di prima la parte
    if (v.gruppo) return { ...b, series: v.ciclo, parte: String(b.series || "").trim() };
    // la scheda che la raccolta ce l'ha gia' prende solo la parte della
    // terza cartella, e solo se non ne ha una
    if (String(b.saga || "").trim() || b.sagaTolta)
      return v.parte && !String(b.parte || "").trim() && String(b.saga || "").trim() ? { ...b, parte: v.parte } : b;
    return {
      ...b,
      saga: nomeInBiblioteca(v.saga, libri),
      ...(v.ciclo && !String(b.series || "").trim() ? { series: v.ciclo } : {}),
      ...(v.parte && v.ciclo && !String(b.series || "").trim() && !String(b.parte || "").trim() ? { parte: v.parte } : {}),
      ...(b.sagaOrder == null && v.sagaOrder != null ? { sagaOrder: v.sagaOrder } : {}),
    };
  });
}

// e dopo il tocco lo dice: la frase di prima restava, e sembrava che il
// tasto sparito non avesse fatto niente
export const fraseRaccogliere = (n, fatto = false) =>
  fatto
    ? `✓ ${n === 1 ? "Un volume messo" : `${n} volumi messi`} nella raccolta della ${n === 1 ? "sua" : "loro"} cartella:`
    : n === 1
    ? "Un volume sta in una cartella che la scheda non dice (la raccolta, o la parte dentro la serie): mettilo lì."
    : `${n} volumi stanno in una cartella che la scheda non dice (la raccolta, o la parte dentro la serie): mettili lì.`;
