// EPUB.JS NON SI AGGANCIA A `unload` (la console del lettore: «[Violation]
// Permissions policy violation: unload is not allowed in this document»).
// I gestori di epub.js mettono un ascoltatore su `unload` per distruggersi
// alla chiusura della pagina; Chrome sta spegnendo `unload` (lo nega gia'
// in molte pagine), quindi l'ascoltatore non scatta mai e lascia solo la
// riga rossa a ogni libro aperto. Alla chiusura la pagina se ne va comunque
// con tutto quello che ha in memoria: si aggancia a un evento che non
// arriva mai, e la riga sparisce.
export const MAI = "bc-mai";
const UNLOAD = /window\.addEventListener\(\s*["']unload["']/g;

export function senzaUnload() {
  return {
    name: "bc-senza-unload",
    transform(codice, id) {
      if (!/[\\/]epubjs[\\/]/.test(id) || !UNLOAD.test(codice)) return null;
      UNLOAD.lastIndex = 0;
      return { code: codice.replace(UNLOAD, `window.addEventListener("${MAI}"`), map: null };
    },
  };
}
