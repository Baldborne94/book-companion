import { useEffect, useRef, useState } from "react";
import { fmtGoogle } from "../lib/bytes.js";
import { indirizzoNas, urlNas, leggiLibriSulNas, provaNas, prendiDalNas } from "../lib/nas.js";
import { aggiungiOffline, spazioEsaurito } from "../lib/bookStore.js";
import { R } from "../data/constants.js";
import { getStatus } from "../lib/library.js";
import { perOffline } from "../lib/prepara.js";
import { statoBackup } from "../lib/backupNas.js";
import { erroriAnnotati, pulisci } from "../lib/registro.js";
import { utenteKindle } from "../lib/sync.js";

const data = t => t ? new Date(t).toLocaleString("it-IT") : "nessun dato";
const tasto = { padding: "8px 14px", border: "1px solid currentColor", borderRadius: R.piccolo, color: "inherit", minHeight: 44 };

export default function Preparazione({ books, localIds, aggiorna, sync, pesi, pulizia, cambiaPulizia }) {
  const [rapporto, mostra] = useState(null);
  const [attivo, imposta] = useState(false);
  const [esito, scrivi] = useState("");
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const base = indirizzoNas();
  const elenco = perOffline(books, getStatus);
  const mancanti = elenco.filter(b => !localIds?.has(b.id));
  const catalogo = base && mancanti.length ? leggiLibriSulNas().libri : {};
  const pronti = mancanti.filter(b => catalogo[b.id]);
  const backup = statoBackup();
  const errore = erroriAnnotati().at(-1);

  async function verifica() {
    mostra({ attesa: true });
    const [nas, kindle] = await Promise.all([
      provaNas(base), utenteKindle().catch(() => ({ senza: "Verifica non riuscita" })),
    ]);
    mostra({ nas: nas.ok ? "raggiungibile" : nas.frase, kindle });
  }

  async function scarica() {
    if (controller.current) return;
    const c = controller.current = new AbortController();
    imposta(true);
    let ok = 0;
    const problemi = [];
    try {
      for (const b of pronti) {
        if (c.signal.aborted) break;
        scrivi("Scarico " + b.title);
        try {
          let etag;
          const file = await prendiDalNas(base, catalogo[b.id], {
            segnale: c.signal,
            chiedi: async (url, opts) => {
              const risposta = await fetch(url, opts);
              if (!risposta.redirected) etag = risposta.headers.get("etag");
              return risposta;
            },
          });
          if (c.signal.aborted) break;
          if (!file.size) throw new Error("File vuoto");
          await aggiungiOffline(b.id, file, etag ? {
            etag, byte: file.size, url: urlNas(base, catalogo[b.id].pezzi),
          } : null);
          ok++;
        } catch (e) {
          if (c.signal.aborted) break;
          const quota = spazioEsaurito(e);
          problemi.push(b.title + (quota ? " (spazio esaurito)" : " (download fallito)"));
          if (quota) break;
        }
      }
    } finally {
      scrivi([c.signal.aborted ? "Interrotto" : "Terminato", "Scaricati: " + ok, ...problemi].join(" · "));
      controller.current = null;
      imposta(false);
      if (ok) await aggiorna();
    }
  }

  const k = rapporto?.kindle, g = k?.giro;
  return <div style={{ flexBasis: "100%", lineHeight: 1.6, overflowWrap: "anywhere" }}>
    <details>
      <summary style={{ cursor: "pointer", paddingBlock: 10 }}>Lettura offline</summary>
      <div>Ebook sul dispositivo · {pesi ? fmtGoogle([...pesi.values()].reduce((a,b) => a+b, 0)) : "calcolo…"}</div>
      <label style={{ display: "block", paddingBlock: 8 }}>
        <input type="checkbox" checked={pulizia} onChange={e => cambiaPulizia(e.target.checked)} />
        Libera automaticamente le copie offline dei libri letti
      </label>
      <p>Solo per i nuovi download da qui, dopo aver verificato la copia sul NAS. Schede, progressi e originali restano disponibili.</p>
      In lettura e prossimo volume per saga · su questo dispositivo: {localIds ? elenco.length - mancanti.length : "…"} di {elenco.length}
      <ul>{mancanti.map(b => <li key={b.id}>{b.title} · {catalogo[b.id] ? "dal NAS" : "assente dal catalogo NAS"}</li>)}</ul>
      <button style={tasto} disabled={!attivo && (!localIds || !pronti.length)}
        onClick={attivo ? () => controller.current?.abort() : scarica}>
        {attivo ? "Interrompi" : "Scarica per la lettura offline (" + pronti.length + ")"}
      </button>
      <div role="status">{esito}</div>
    </details>
    <details>
      <summary style={{ cursor: "pointer", paddingBlock: 10 }}>Diagnostica connessioni</summary>
      <div>Sincronizzazione · {sync?.busy ? "in corso" : sync?.signedIn ? data(sync.at) : "accesso non effettuato"} {sync?.message}</div>
      <div>Backup NAS · {data(backup.ora)} {backup.errore && pulisci(String(backup.errore))}</div>
      <div>Ultimo errore registrato · {errore ? data(errore.q) + " · " + errore.m : "nessuno"}</div>
      <button style={tasto} disabled={rapporto?.attesa} onClick={verifica}>Verifica NAS e Kindle</button>
      <div role="status">{rapporto?.attesa ? "Verifica in corso…" : k && <>
        <div>NAS · {rapporto.nas}</div>
        <div>Account Kindle · {k.senza || (k.utente ? "configurato" : "da configurare")}</div>
        {!!g?.errori?.length && <div>Sincronizzazione Kindle incompleta · {g.errori.length} errori</div>}
        {g && <div>Ultima verifica · {data(g.verifica)} · Ricezione · {data(g.ricezione)} · Invio · {data(g.invio)}</div>}
      </>}</div>
    </details>
  </div>;
}
