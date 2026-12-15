import { useState, useRef, useEffect } from "react";
import { verificaLibro } from "../lib/integrita.js";

export default function Integrita({ books, disco }) {
  const lavoro = useRef(null);
  const [nas, usaNas] = useState(false);
  const [stato, aggiorna] = useState(null);
  useEffect(() => () => lavoro.current?.abort(), []);

  async function controlla() {
    const controller = new AbortController();
    lavoro.current = controller;
    let ok = 0;
    const avvisi = [];
    const mostra = testo => aggiorna({ testo, ok, avvisi: [...avvisi] });
    try {
      for (const b of books) {
        mostra("Controllo " + (ok + avvisi.length + 1) + "/" + books.length + " · " + b.title);
        const motivo = await verificaLibro(b, disco, nas, controller.signal);
        controller.signal.throwIfAborted();
        if (motivo) avvisi.push({ id: b.id, titolo: b.title, motivo });
        else ok++;
      }
      mostra("Controllo completato");
    } catch {
      mostra(controller.signal.aborted ? "Controllo interrotto" : "Controllo non riuscito");
    } finally { lavoro.current = null; }
  }

  return <details>
    <summary style={{ cursor: "pointer", padding: "12px 0" }}>Integrità della libreria</summary>
    <p>Verifica i capitoli EPUB e l’apertura delle pagine PDF senza modificare i libri.</p>
    <label><input type="checkbox" checked={nas} disabled={!!lavoro.current} onChange={e => usaNas(e.target.checked)} />
      Scarica per la verifica anche i libri disponibili solo sul NAS (può consumare molti dati)</label>
    <p><button type="button" onClick={() => lavoro.current ? lavoro.current.abort() : controlla()}>
      {lavoro.current ? "Interrompi" : "Verifica libreria"}
    </button></p>
    {stato && <>
      <p role="status">{stato.testo} · Verificati: {stato.ok} · Da controllare: {stato.avvisi.length}</p>
      <ul>{stato.avvisi.map(a => <li key={a.id}>{a.titolo} — {a.motivo}</li>)}</ul>
    </>}
  </details>;
}
