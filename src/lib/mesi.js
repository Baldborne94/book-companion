import { PREFISSO_KINDLE } from "./tempoKindle.js";
import { giornoDi } from "./tempo.js";

// I tempi sono secondi per dispositivo. Una lettura conclusa senza data
// non viene assegnata arbitrariamente a un mese.
export function ultimiMesi(registro, annate, oggi = Date.now()) {
  const d = new Date(oggi);
  const fine = giornoDi(oggi);
  const mesi = new Map();
  for (let i = 11; i >= 0; i--) {
    const data = new Date(d.getFullYear(), d.getMonth() - i, 1);
    mesi.set(giornoDi(data).slice(0, 7), { data, app: 0, kindle: 0, letti: 0 });
  }
  for (const [dispositivo, giorni] of Object.entries(registro || {})) {
    const tipo = dispositivo.startsWith(PREFISSO_KINDLE) ? "kindle" : "app";
    for (const [g, secondi] of Object.entries(giorni || {})) {
      const m = mesi.get(g.slice(0, 7));
      if (m && g <= fine && Number(secondi) > 0) m[tipo] += Number(secondi);
    }
  }
  for (const { entries } of annate) for (const { finished } of entries) {
    const m = mesi.get(giornoDi(finished).slice(0, 7));
    if (m && finished <= oggi) m.letti++;
  }
  return [...mesi.values()].reverse();
}
