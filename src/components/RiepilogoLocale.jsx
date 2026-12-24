import { useState } from "react";
import { caricaIA, chiediOpus, statoOpus, sulServerLocale } from "../lib/iaLocale.js";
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
  return <>
    <Opus id={book.id} />
    <details onToggle={e => e.currentTarget.open ? aggiorna() : set(null)}>
    <summary style={{ cursor: "pointer", paddingBlock: 10 }}>Eventi principali · IA locale</summary>
    <div aria-live="polite">
      {typeof a === "string" ? a : a && <>
        <small>Qwen3.5 4B · fino alla {a.richiesta.tipo === "epub" ? "sezione" : "pagina"} {a.richiesta.prima - 1}. Il riepilogo può contenere errori.</small>
        {a.incompleto && <p>Alcuni eventi potrebbero mancare.</p>}
        {a.dove && <details><summary>Dove eravamo rimasti</summary><p>{a.dove}</p></details>}
        <div style={{whiteSpace:"pre-line"}}>{a.punti.join("\n\n")}</div>
        <details><summary>La saga finora · {a.volumi.length} volumi precedenti</summary>
          {a.sintesiSaga && <p>{a.sintesiSaga}</p>}
          {a.volumi.map(v => <details key={v.id}><summary>{v.titolo}</summary>
            <ul>{v.punti.map((p,i) => <li key={i}>{p}</li>)}</ul></details>)}
          {!a.pronto && <p>Elaborazione in corso sul PC.</p>}
        </details>
      </>}
    </div>
    <button type="button" onClick={aggiorna}>Aggiorna dal NAS</button>
  </details></>;
}

function Opus({ id }) {
  const [msg, set] = useState("");
  const [data, show] = useState(null);
  const [busy, lock] = useState(false);
  async function aggiorna() {
    show(null);
    set("Controllo il NAS…");
    const a = await caricaIA(id, getLetturaAt, getStatus, true).catch(() => null);
    show(a);
    set(await statoOpus(id).catch(() => null) || (a ? "" : "Sincronizza la posizione prima di chiedere il riepilogo."));
  }
  async function chiedi() {
    if (!window.confirm("Richiedere libro, ripresa e saga insieme? Opus userà le sezioni completate e alcuni estratti dei volumi già letti. Dovrai confermare sul PC l’invio del testo e poi il costo.")) return;
    lock(true);
    try {
      await chiediOpus(id, getLetturaAt);
      set("In coda. Conferma sul PC, poi aggiorna dal NAS.");
    } catch { set("Controlla la sincronizzazione e la connessione al NAS."); }
    finally { lock(false); }
  }
  return <details onToggle={e => { if (e.currentTarget.open) aggiorna(); else show(null); }}>
    <summary style={{cursor:"pointer",paddingBlock:10}}>Riassunti · Claude Opus 5.6</summary>
    {data && <div style={{whiteSpace:"pre-line"}}><small>Fino a {data.richiesta.tipo === "epub" ? "sezione" : "pagina"} {data.richiesta.prima - 1}{data.tris ? "" : " · solo libro"}</small>
      <details><summary>Riassunto del libro</summary>{data.punti.join("\n\n")}</details>
      {data.dove && <details><summary>Dove eravamo rimasti</summary>{data.dove}</details>}
      {data.sintesiSaga && <details><summary>La saga finora</summary>{data.sintesiSaga}</details>}
      {data.tris && !data.sintesiSaga && <p>Saga nascosta perché i volumi letti sono cambiati.</p>}</div>}
    <p role="status">{msg}</p>
    <button type="button" onClick={aggiorna}>Leggi dal NAS · gratis</button>
    <button type="button" disabled={busy} onClick={chiedi}>Richiedi i tre riassunti · a pagamento</button>
  </details>;
}
