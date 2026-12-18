import { useEffect, useRef } from "react";
import { chiaviAuxPrefisso, origineOffline, liberaCopia } from "./bookStore.js";
import { indirizzoNas, leggiLibriSulNas, urlNas } from "./nas.js";
import { getStatus } from "./library.js";
import { copiaVerificata, PULIZIA } from "./strumenti.js";

export function usePulizia(abilitata, books, locali, aggiorna, avvisa, giro) {
  const fine = useRef();
  fine.current = async n => {
    await aggiorna();
    avvisa("Copie offline liberate su questo dispositivo · " + n);
  };
  useEffect(() => {
    if (!abilitata || !locali?.size) return;
    const c = new AbortController();
    async function pulisci() {
      const base = indirizzoNas();
      if (!base) return;
      const marche = new Set(await chiaviAuxPrefisso("offline_"));
      if (!marche.size) return;
      const catalogo = leggiLibriSulNas().libri;
      let tolte = 0;
      for (const { id } of books) {
        if (c.signal.aborted) break;
        if (!marche.has("offline_" + id) || !locali.has(id) || !catalogo[id] || getStatus(id) !== "read") continue;
        try {
          const marca = await origineOffline(id);
          if (!marca) continue;
          const url = urlNas(base, catalogo[id].pezzi);
          if (marca.url !== url) continue;
          const r = await fetch(url, { method: "HEAD", cache: "no-store", signal: c.signal });
          if (!copiaVerificata(marca, url, r)) continue;
          if (await liberaCopia(id, marca, () => !c.signal.aborted &&
            localStorage.getItem(PULIZIA) === "1" && getStatus(id) === "read")) tolte++;
        } catch { /* Nel dubbio la copia rimane sul dispositivo. */ }
      }
      if (tolte) await fine.current(tolte);
    }
    const timer = setTimeout(() => pulisci().catch(() => avvisa("Pulizia offline incompleta")), 1200);
    return () => { clearTimeout(timer); c.abort(); };
  }, [abilitata, books, locali, giro]);
}
