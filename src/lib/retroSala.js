// IL RETRO DEL LIBRO PRESO IN MANO, nella sala (chiesto dal lettore:
// «quando prendo il libro mi dai anche la possibilità di girarlo e vedere
// la sinossi di quello che andrò a leggere, se presente?»). La quarta di
// copertina è quella della scheda (`BookSheet`): prima quella già scritta
// sul libro, poi il file (la descrizione dell'editore nell'ePub), poi il
// catalogo in rete; quel che si trova si salva sul libro come fa la scheda,
// e la fonte si dice sotto il testo. Senza quarta il retro lo dice.
import { recupera, senzaEtichetta } from "./sinossi.js";

// da dove viene, come nella scheda: «file» la quarta dell'editore, «rete»
// il catalogo, «oracolo» le prime pagine lette
export const fonteDelRetro = (book) => (book?.sinossiMia ? "oracolo" : book?.sinossiFonte || "file");
export const FIRMA_DEL_RETRO = { file: "", rete: "— dal catalogo in rete", oracolo: "— dalle prime pagine" };

// `salva(patch)` riceve quel che si scrive sul libro, come la scheda:
// `sinossi: ""` vuol dire «il file guardato non ce l'ha», e non si riapre
export async function retroDelLibro(book, { leggiByte, cercaRetro, salva } = {}) {
  if (!book) return null;
  if (typeof book.sinossi === "string" && book.sinossi) return { testo: senzaEtichetta(book.sinossi), fonte: fonteDelRetro(book) };
  if (book.sinossi === undefined) {
    const dalFile = await recupera(book, leggiByte);
    if (dalFile) {
      salva?.({ id: book.id, sinossi: dalFile });
      return { testo: dalFile, fonte: "file" };
    }
    if (dalFile === "") salva?.({ id: book.id, sinossi: "" });
  }
  const inRete = cercaRetro ? await Promise.resolve(cercaRetro({ title: book.title, author: book.author })).catch(() => null) : null;
  if (!inRete?.testo) return null;
  salva?.({ id: book.id, sinossi: inRete.testo, sinossiFonte: "rete" });
  return { testo: inRete.testo, fonte: "rete" };
}

// IL TESTO SUL RETRO: il corpo più grande, da `da` in giù, a cui tutte le
// righe stanno nell'altezza; al corpo più piccolo quel che non entra finisce
// coi puntini (`tagliato`). `misura(testo, corpo)` è la larghezza scritta.
export function impagina(testo, misura, { largo, alto, da = 30, a = 13, interlinea = 1.3 } = {}) {
  const parole = String(testo || "").split(/\s+/).filter(Boolean);
  const aCapo = (corpo) => {
    const righe = [];
    let riga = "";
    for (const p of parole) {
      const prova = riga ? `${riga} ${p}` : p;
      if (riga && misura(prova, corpo) > largo) {
        righe.push(riga);
        riga = p;
      } else riga = prova;
    }
    if (riga) righe.push(riga);
    return righe;
  };
  for (let corpo = da; corpo >= a; corpo -= 1) {
    const righe = aCapo(corpo);
    if (righe.length * corpo * interlinea <= alto) return { corpo, righe, tagliato: false };
  }
  const tutte = aCapo(a);
  const quante = Math.floor(alto / (a * interlinea));
  const righe = tutte.slice(0, quante);
  righe[quante - 1] = `${righe[quante - 1].replace(/[\s,.;:]+$/, "")}…`;
  return { corpo: a, righe, tagliato: true };
}
