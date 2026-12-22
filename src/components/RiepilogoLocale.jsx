import { useState } from "react";
import { caricaIA, sulServerLocale } from "../lib/iaLocale.js";
import { getLetturaAt, getStatus } from "../lib/library.js";

export default function RiepilogoLocale({ book }) {
  const [a, set] = useState(null);
  if (!sulServerLocale() || !["epub","pdf"].includes(book.fileType) || getStatus(book.id) !== "reading") return null;
  async function aggiorna() {
    set("Controllo il NAS…");
    try {
      const risultato = await caricaIA(book.id, getLetturaAt, getStatus);
      if (risultato) return set(risultato);
    } catch { /* Il PC potrebbe essere spento. */ }
    set("In attesa di un punto sincronizzato e del PC inattivo. Il PC sospende il lavoro mentre giochi.");
  }
  return <details onToggle={e => e.currentTarget.open ? aggiorna() : set(null)}>
    <summary style={{ cursor: "pointer", paddingBlock: 10 }}>Eventi principali · IA locale</summary>
    <div aria-live="polite">
      {typeof a === "string" ? a : a && <>
        <small>Qwen3.5 4B · fino alla {a.richiesta.tipo === "epub" ? "sezione" : "pagina"} {a.richiesta.prima - 1}. Il riepilogo può contenere errori.</small>
        {a.incompleto && <p>Alcuni eventi potrebbero mancare.</p>}
        <p>{a.dove}</p>
        <ul>{a.punti.map((p,i) => <li key={i}>{p}</li>)}</ul>
        <details><summary>La saga finora · {a.volumi.length} volumi precedenti</summary>
          {a.volumi.map(v => <details key={v.id}><summary>{v.titolo}</summary>
            <ul>{v.punti.map((p,i) => <li key={i}>{p}</li>)}</ul></details>)}
          {!a.pronto && <p>Elaborazione in corso sul PC.</p>}
        </details>
      </>}
    </div>
    <button type="button" onClick={aggiorna}>Aggiorna dal NAS</button>
  </details>;
}
