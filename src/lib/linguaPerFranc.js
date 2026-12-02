// TUTTE LE LINGUE per nome (il lettore: «riconoscimi tutte le lingue»):
// un modulo a parte perche' franc pesa, e si carica solo col controllo
import { franc } from "franc";
import { codiceLingua } from "./lingue.js";

// `franc` riconosce 187 lingue dalle sequenze di tre lettere del testo, in ogni
// alfabeto. Sotto `FRANC_MIN` caratteri non decide; e un italiano o un
// inglese di franc non scavalca le parole di casa, che li misurano meglio
export const FRANC_MIN = 300;
export function linguaPerFranc(testo) {
  const t = String(testo || "");
  const c = affina(franc(t, { minLength: FRANC_MIN }), t);
  return c === "und" ? "" : codiceLingua(c) || c;
}

// DOVE FRANC SI CONFONDE decidono le lettere che solo una lingua ha
// (misurato: un russo vero dato per bulgaro e per macedone, uno slovacco
// per sloveno). Nel cirillico: «ў» e' bielorusso, «ї є ґ» ucraino, «ѓ ќ ѕ»
// macedone, «ј љ њ ћ ђ» serbo, «ы э ё» russo, e senza nessuna di loro
// bulgaro. E uno «sloveno» con «ä ô ľ ĺ ŕ» e' slovacco (lo sloveno non le
// ha).
const CIRILLICO = [["bel", /ў/i], ["ukr", /[їєґ]/i], ["mkd", /[ѓќѕ]/i], ["srp", /[јљњћђ]/i], ["rus", /[ыэё]/i]];
function affina(codice, testo) {
  const lettere = testo.match(/\p{L}/gu) || [];
  const cirillo = (testo.match(/\p{Script=Cyrillic}/gu) || []).length;
  if (lettere.length && cirillo > lettere.length / 2) return (CIRILLICO.find(([, re]) => re.test(testo)) || ["bul"])[0];
  if (codice === "slv" && /[äôľĺŕ]/i.test(testo)) return "slk";
  return codice;
}
